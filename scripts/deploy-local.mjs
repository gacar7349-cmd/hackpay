import { createHash } from "node:crypto";
import { cp, mkdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const source = path.join(projectRoot, "dist");
const target =
  process.env.HACKHUB_MOD_DIR ??
  "C:\\Program Files (x86)\\Steam\\steamapps\\common\\Hackhub\\mods\\hackpay";
const sourceMod = path.join(source, "mod.js");
const targetDist = path.join(target, "dist");
const targetMod = path.join(targetDist, "mod.js");

await stat(sourceMod);
await mkdir(targetDist, { recursive: true });
await cp(source, targetDist, { recursive: true, force: true });

const sha256 = async (file) =>
  createHash("sha256")
    .update(await readFile(file))
    .digest("hex")
    .toUpperCase();

const sourceHash = await sha256(sourceMod);
const targetHash = await sha256(targetMod);

if (sourceHash !== targetHash) {
  throw new Error(
    `Local mod deployment verification failed: ${sourceHash} != ${targetHash}`,
  );
}

console.log(`[HackHub] Deployed ${targetMod}`);
console.log(`[HackHub] mod.js SHA-256 ${targetHash}`);
