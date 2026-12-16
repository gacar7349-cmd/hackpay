import { Random } from "../core/random.js";
import type { SecurityZone } from "../core/scenario-engine.js";

export type IdentityKind =
  "player" | "merchant" | "service" | "employee" | "administrator";

export interface IdentityRecord {
  identityId: string;
  kind: IdentityKind;
  displayName: string;
  roles: string[];
  directPermissions: string[];
  zone: SecurityZone;
  active: boolean;
  keyVersion: number;
  createdAt: number;
  expiresAt?: number;
}

export interface IdentityRegistration {
  identityId: string;
  kind: IdentityKind;
  displayName: string;
  roles?: string[];
  permissions?: string[];
  zone: SecurityZone;
  expiresAt?: number;
}

export interface IdentitySession {
  sessionId: string;
  identityId: string;
  issuedAt: number;
  expiresAt: number;
  keyVersion: number;
  revokedAt?: number;
}

export interface AuthorizationResult {
  allowed: boolean;
  reason:
    | "allowed"
    | "unknown_identity"
    | "unknown_session"
    | "session_expired"
    | "session_revoked"
    | "identity_inactive"
    | "identity_expired"
    | "key_rotated"
    | "permission_denied"
    | "zone_denied";
  identityId?: string;
  sessionId?: string;
}

export interface RoleDefinition {
  roleId: string;
  permissions: string[];
}

/**
 * Mod-owned IAM. It deliberately stores no raw API keys or passwords. A
 * session is valid only while the identity, its key version and its expiry
 * all remain valid.
 */
export class IdentityService {
  private readonly identities = new Map<string, IdentityRecord>();
  private readonly sessions = new Map<string, IdentitySession>();
  private readonly roles = new Map<string, RoleDefinition>();

  constructor(private readonly now: () => number = () => Date.now()) {
    this.registerRole("gateway", ["payment:create", "payment:read"]);
    this.registerRole("risk", ["risk:assess", "security:observe"]);
    this.registerRole("ledger", ["ledger:post", "ledger:read"]);
    this.registerRole("settlement", ["settlement:execute"]);
    this.registerRole("security-analyst", ["security:read", "forensics:read"]);
    this.registerRole("security-admin", ["security:*", "incident:*"]);
  }

  registerRole(roleId: string, permissions: string[]): void {
    if (!roleId.trim()) throw new Error("Role id is required");
    this.roles.set(roleId, {
      roleId,
      permissions: [...new Set(permissions)],
    });
  }

  register(input: IdentityRegistration): IdentityRecord {
    if (this.identities.has(input.identityId)) {
      throw new Error(`Identity already exists: ${input.identityId}`);
    }
    if (input.expiresAt !== undefined && input.expiresAt <= this.now()) {
      throw new Error("Identity expiry must be in the future");
    }
    const identity: IdentityRecord = {
      identityId: input.identityId,
      kind: input.kind,
      displayName: input.displayName,
      roles: [...new Set(input.roles ?? [])],
      directPermissions: [...new Set(input.permissions ?? [])],
      zone: input.zone,
      active: true,
      keyVersion: 1,
      createdAt: this.now(),
      expiresAt: input.expiresAt,
    };
    this.identities.set(identity.identityId, identity);
    return cloneIdentity(identity);
  }

  get(identityId: string): IdentityRecord | undefined {
    const identity = this.identities.get(identityId);
    return identity ? cloneIdentity(identity) : undefined;
  }

  list(): IdentityRecord[] {
    return [...this.identities.values()].map(cloneIdentity);
  }

  createSession(identityId: string, ttlMs: number): IdentitySession {
    const identity = this.requireIdentity(identityId);
    const current = this.now();
    if (!this.isIdentityActive(identity, current)) {
      throw new Error(`Identity is not active: ${identityId}`);
    }
    if (!Number.isSafeInteger(ttlMs) || ttlMs <= 0) {
      throw new Error("Session TTL must be a positive safe integer");
    }
    const session: IdentitySession = {
      sessionId: `sess_${Random.id(16)}`,
      identityId,
      issuedAt: current,
      expiresAt: current + ttlMs,
      keyVersion: identity.keyVersion,
    };
    this.sessions.set(session.sessionId, session);
    return { ...session };
  }

  authorize(
    sessionId: string,
    permission: string,
    resource?: string,
    zone?: SecurityZone,
  ): AuthorizationResult {
    const session = this.sessions.get(sessionId);
    if (!session)
      return { allowed: false, reason: "unknown_session", sessionId };
    const identity = this.identities.get(session.identityId);
    if (!identity) {
      return {
        allowed: false,
        reason: "unknown_identity",
        identityId: session.identityId,
        sessionId,
      };
    }
    const current = this.now();
    if (session.revokedAt !== undefined) {
      return {
        allowed: false,
        reason: "session_revoked",
        identityId: identity.identityId,
        sessionId,
      };
    }
    if (session.expiresAt <= current) {
      return {
        allowed: false,
        reason: "session_expired",
        identityId: identity.identityId,
        sessionId,
      };
    }
    if (session.keyVersion !== identity.keyVersion) {
      return {
        allowed: false,
        reason: "key_rotated",
        identityId: identity.identityId,
        sessionId,
      };
    }
    if (!this.isIdentityActive(identity, current)) {
      return {
        allowed: false,
        reason:
          identity.expiresAt !== undefined && identity.expiresAt <= current
            ? "identity_expired"
            : "identity_inactive",
        identityId: identity.identityId,
        sessionId,
      };
    }
    if (zone && identity.zone !== zone) {
      return {
        allowed: false,
        reason: "zone_denied",
        identityId: identity.identityId,
        sessionId,
      };
    }
    if (!this.hasPermission(identity, permission, resource)) {
      return {
        allowed: false,
        reason: "permission_denied",
        identityId: identity.identityId,
        sessionId,
      };
    }
    return {
      allowed: true,
      reason: "allowed",
      identityId: identity.identityId,
      sessionId,
    };
  }

  revokeSession(sessionId: string): void {
    const session = this.sessions.get(sessionId);
    if (session && session.revokedAt === undefined)
      session.revokedAt = this.now();
  }

  revokeIdentity(identityId: string): void {
    const identity = this.requireIdentity(identityId);
    identity.active = false;
    for (const session of this.sessions.values()) {
      if (session.identityId === identityId)
        this.revokeSession(session.sessionId);
    }
  }

  rotateKey(identityId: string): number {
    const identity = this.requireIdentity(identityId);
    identity.keyVersion += 1;
    return identity.keyVersion;
  }

  listSessions(): IdentitySession[] {
    return [...this.sessions.values()].map((session) => ({ ...session }));
  }

  getActiveSessionCount(): number {
    const current = this.now();
    return [...this.sessions.values()].filter(
      (session) =>
        session.revokedAt === undefined && session.expiresAt > current,
    ).length;
  }

  purgeExpired(): number {
    const current = this.now();
    let removed = 0;
    for (const [sessionId, session] of this.sessions) {
      if (session.expiresAt <= current || session.revokedAt !== undefined) {
        this.sessions.delete(sessionId);
        removed += 1;
      }
    }
    return removed;
  }

  private requireIdentity(identityId: string): IdentityRecord {
    const identity = this.identities.get(identityId);
    if (!identity) throw new Error(`Unknown identity: ${identityId}`);
    return identity;
  }

  private isIdentityActive(identity: IdentityRecord, now: number): boolean {
    return (
      identity.active &&
      (identity.expiresAt === undefined || identity.expiresAt > now)
    );
  }

  private hasPermission(
    identity: IdentityRecord,
    permission: string,
    resource?: string,
  ): boolean {
    const requested = resource ? `${permission}:${resource}` : permission;
    const permissions = [
      ...identity.directPermissions,
      ...identity.roles.flatMap(
        (role) => this.roles.get(role)?.permissions ?? [],
      ),
    ];
    return permissions.some((granted) => matchesPermission(granted, requested));
  }
}

function matchesPermission(granted: string, requested: string): boolean {
  if (granted === "*") return true;
  if (granted === requested) return true;
  return granted.endsWith(":*") && requested.startsWith(granted.slice(0, -1));
}

function cloneIdentity(identity: IdentityRecord): IdentityRecord {
  return {
    ...identity,
    roles: [...identity.roles],
    directPermissions: [...identity.directPermissions],
  };
}
