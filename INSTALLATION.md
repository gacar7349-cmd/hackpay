# Installation

## Local development

```powershell
npm install
npm test
npm run typecheck
npm run build
```

The build is written to `dist/mod.js`. HackHub mods are installed by copying
the contents of `dist` into the mod folder, not by copying the TypeScript
source tree.

```powershell
$target = 'C:\Program Files (x86)\Steam\steamapps\common\Hackhub\mods\hackpay'
New-Item -ItemType Directory -Force -Path $target | Out-Null
Copy-Item -Path 'dist\*' -Destination $target -Recurse -Force
```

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
