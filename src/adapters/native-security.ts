import { Network } from "@hotbunny/hackhub-content-sdk";
import type {
  NativeFirewallAdapter,
  NativeFirewallRule,
} from "../security/firewall.js";

/** Adapter over the official native firewall API. No fallback is fabricated. */
export function createHackHubNativeFirewallAdapter(): NativeFirewallAdapter {
  return {
    inspect(ip: string) {
      try {
        const firewall = Network.getFirewall(ip);
        return firewall
          ? {
              available: true,
              rules: firewall.rules.map((rule) => ({ ...rule })),
            }
          : { available: false, rules: [], error: "no_native_firewall_for_ip" };
      } catch (error) {
        return {
          available: false,
          rules: [],
          error: error instanceof Error ? error.message : String(error),
        };
      }
    },
    addRule(ip: string, rule: NativeFirewallRule): void {
      Network.addFirewallRule(ip, rule);
    },
    removeRule(ip: string, port: number): void {
      Network.removeFirewallRule(ip, port);
    },
    isBlocked(ip: string, port: number): boolean {
      return Network.isRequestBlocked(ip, port);
    },
  };
}
