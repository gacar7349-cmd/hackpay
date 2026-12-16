import { SaveStorage } from "@hotbunny/hackhub-content-sdk";
import type { StateStore } from "./state-store.js";

/** Per-save persistence adapter used only by the actual HackHub mod runtime. */
export class SaveStateStore implements StateStore {
  constructor(private readonly namespace = "hackpay.phase5") {}

  get<T>(key: string): T | undefined {
    return SaveStorage.get<T>(`${this.namespace}.${key}`);
  }

  set(key: string, value: unknown): void {
    SaveStorage.set(`${this.namespace}.${key}`, clone(value));
  }

  remove(key: string): void {
    SaveStorage.remove(`${this.namespace}.${key}`);
  }
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}
