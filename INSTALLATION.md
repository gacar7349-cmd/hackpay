# Installation

## Local development

```powershell
npm install
npm test
npm run typecheck
npm run build
```

The build is written to `dist/mod.js`. HackHub loads the bundled entry point
as `dist/mod.js` inside the mod folder. Use the verified deployment script
after every build:

```powershell
npm run build
npm run deploy:local
```

The script copies `dist\*` into the mod folder's `dist` directory and compares
the SHA-256 hash of the source and installed `dist\mod.js`.

```powershell
$target = 'C:\Program Files (x86)\Steam\steamapps\common\Hackhub\mods\hackpay'
New-Item -ItemType Directory -Force -Path $target | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $target 'dist') | Out-Null
Copy-Item -Path 'dist\*' -Destination (Join-Path $target 'dist') -Recurse -Force
```

Set `HACKHUB_MOD_DIR` to deploy to another local installation path.

Keep the source repository and the installed build separate. No files outside
the target mod directory are removed by this procedure. Restart HackHub or
use the documented mod reload command after copying.

## Operating modes

- `OFFLINE_LOCAL`: the normal local mod with `OfflineBackend` and per-save
  `SaveStorage` state.
- `INTEGRATION_TEST`: deterministic local mocks and failure injection.
- `CREATOR_AUTHORITATIVE`: disabled until an official creator transport is
  supplied and capability negotiation succeeds.

The current release is local/offline. It is not a multiplayer payment server.
