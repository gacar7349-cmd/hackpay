import { Random } from "../core/random.js";
import type { SecurityZone } from "../core/scenario-engine.js";

export type VirtualAssetType =
  | "test_identity"
  | "test_service"
  | "test_payment"
  | "configuration"
  | "permission_state"
  | "session"
  | "integrity_state"
  | "network_event"
  | "company_document"
  | "software_component";
export type VirtualAssetLifecycle =
  "active" | "degraded" | "quarantined" | "restored" | "retired";

export interface VirtualAsset {
  resourceId: string;
  type: VirtualAssetType;
  version: string;
  ownerIdentityId: string;
  policy: string[];
  zone: SecurityZone;
  dependencies: string[];
  lifecycle: VirtualAssetLifecycle;
  state: Record<string, string | number | boolean>;
  interactions: string[];
  updatedAt: number;
}

export class VirtualAssetRegistry {
  private readonly assets = new Map<string, VirtualAsset>();
  private readonly maxAssets = 500;

  constructor(private readonly now: () => number = () => Date.now()) {}

  create(
    input: Omit<VirtualAsset, "resourceId" | "updatedAt" | "lifecycle"> & {
      resourceId?: string;
    },
  ): VirtualAsset {
    const asset: VirtualAsset = {
      ...input,
      resourceId: input.resourceId ?? `vres_${Random.id(12)}`,
      lifecycle: "active",
      policy: [...new Set(input.policy)],
      dependencies: [...new Set(input.dependencies)],
      interactions: [...new Set(input.interactions)],
      state: { ...input.state },
      updatedAt: this.now(),
    };
    this.assets.set(asset.resourceId, asset);
    while (this.assets.size > this.maxAssets)
      this.assets.delete(this.assets.keys().next().value as string);
    return cloneAsset(asset);
  }

  update(
    resourceId: string,
    patch: Partial<
      Pick<
        VirtualAsset,
        "version" | "lifecycle" | "state" | "dependencies" | "interactions"
      >
    >,
  ): VirtualAsset {
    const asset = this.require(resourceId);
    Object.assign(asset, patch, { updatedAt: this.now() });
    return cloneAsset(asset);
  }

  canInteract(resourceId: string, interaction: string): boolean {
    const asset = this.require(resourceId);
    return (
      asset.lifecycle !== "retired" && asset.interactions.includes(interaction)
    );
  }

  get(resourceId: string): VirtualAsset | undefined {
    const asset = this.assets.get(resourceId);
    return asset ? cloneAsset(asset) : undefined;
  }

  list(): VirtualAsset[] {
    return [...this.assets.values()].map(cloneAsset);
  }

  exportState(): VirtualAsset[] {
    return this.list();
  }

  restore(assets: VirtualAsset[]): void {
    this.assets.clear();
    for (const asset of assets.slice(-this.maxAssets)) {
      if (asset.resourceId && asset.ownerIdentityId && asset.zone)
        this.assets.set(asset.resourceId, cloneAsset(asset));
    }
  }

  private require(resourceId: string): VirtualAsset {
    const asset = this.assets.get(resourceId);
    if (!asset) throw new Error(`Unknown virtual resource: ${resourceId}`);
    return asset;
  }
}

export function dependencyClosure(
  registry: VirtualAssetRegistry,
  resourceId: string,
): string[] {
  const found = new Set<string>();
  const visit = (id: string) => {
    if (found.has(id)) return;
    const asset = registry.get(id);
    if (!asset) return;
    found.add(id);
    for (const dependency of asset.dependencies) visit(dependency);
  };
  visit(resourceId);
  return [...found];
}

function cloneAsset(asset: VirtualAsset): VirtualAsset {
  return {
    ...asset,
    policy: [...asset.policy],
    dependencies: [...asset.dependencies],
    interactions: [...asset.interactions],
    state: { ...asset.state },
  };
}
