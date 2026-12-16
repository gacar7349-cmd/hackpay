export type AuthoritativeIdentityKind =
  "player" | "merchant" | "service" | "employee" | "administrator";
export interface AuthoritativeIdentity {
  identityId: string;
  kind: AuthoritativeIdentityKind;
  roles: string[];
  capabilities: string[];
  accountIds: string[];
  sessionId: string;
  expiresAt: number;
  version: number;
}
export interface IdentityProvider {
  resolve(sessionId: string): Promise<AuthoritativeIdentity | undefined>;
  authorize(
    identityId: string,
    capability: string,
    resourceId: string,
  ): Promise<boolean>;
}

/** Local integration adapter: IDs are explicitly registered test fixtures, not client authentication. */
export class LocalIdentityProvider implements IdentityProvider {
  private readonly identities = new Map<string, AuthoritativeIdentity>();
  register(identity: AuthoritativeIdentity): void {
    this.identities.set(identity.sessionId, {
      ...identity,
      roles: [...identity.roles],
      capabilities: [...identity.capabilities],
      accountIds: [...identity.accountIds],
    });
  }
  async resolve(sessionId: string): Promise<AuthoritativeIdentity | undefined> {
    const identity = this.identities.get(sessionId);
    if (!identity || identity.expiresAt <= Date.now()) return undefined;
    return {
      ...identity,
      roles: [...identity.roles],
      capabilities: [...identity.capabilities],
      accountIds: [...identity.accountIds],
    };
  }
  async authorize(
    identityId: string,
    capability: string,
    _resourceId: string,
  ): Promise<boolean> {
    return [...this.identities.values()].some(
      (identity) =>
        identity.identityId === identityId &&
        identity.expiresAt > Date.now() &&
        (identity.capabilities.includes(capability) ||
          identity.capabilities.includes("*")),
    );
  }
}
