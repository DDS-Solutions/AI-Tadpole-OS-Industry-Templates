# Swarm Architect Web Builder

Static React 19 + TypeScript + Vite 8 + Tailwind CSS v4 web application for designing, inspecting, importing, and exporting contract-validated multi-agent swarms for **AI-TadPole-OS**.

## Architecture

- **State & Assets**: [src/context/swarmBuilderStore.ts](src/context/swarmBuilderStore.ts), [src/context/SwarmBuilderContext.tsx](src/context/SwarmBuilderContext.tsx), and [src/context/useCatalogAssets.ts](src/context/useCatalogAssets.ts).
- **Archive & Template Pipeline**:
  - [src/utils/archiveShared.ts](src/utils/archiveShared.ts) — shared payload types, path-safety guards, agent/workflow/OKF hydrators.
  - [src/utils/archiveDigest.ts](src/utils/archiveDigest.ts) — canonical byte normalization and Web Crypto `content_sha256` hashing.
  - [src/utils/archiveExport.ts](src/utils/archiveExport.ts) — deterministic `.zip` builder (`buildSwarmZip`), pre-export preview (`previewSwarmArchive`), and download (`exportSwarmZip`).
  - [src/utils/archiveImport.ts](src/utils/archiveImport.ts) — `.zip`/`.tadpole`/`.json` round-trip importer with SHA-256 verification, zip-slip protection, and custom MCP reconciliation.
  - [src/utils/templateLoader.ts](src/utils/templateLoader.ts) — local-first `./templates-cache/` loader with `raw.githubusercontent.com` fallback (zero `jszip` dependency).
  - [src/utils/fileHelpers.ts](src/utils/fileHelpers.ts) — backwards-compatible barrel re-export.
- **Lazy-Loaded Views & Native Modals**: `GuidedWizard`, `TemplateLibrary`, `Step1`–`Step5`, `ArchiveInspector`, `ExportHandoffCard`, `HelpTip` (native Popover API + CSS Anchor Positioning), and native `<dialog>` modals (`CatalogDrawer`, `AgentEditor`, `McpEditor`, `ConfirmDialog`).

## Scripts

Use Node.js 24 to match CI. Run `npm ci` in `web-builder/` to install the locked packages.

```bash
npm run sync-catalog   # Copies registry/MCPs, builds slim ai-tadpole-catalog.min.json & per-template templates-cache/
npm run dev            # Syncs catalog assets and starts Vite dev server
npm run typecheck      # Strict TypeScript build check (tsc -b)
npm run lint           # ESLint across src/, e2e/, and scripts/
npm test               # Vitest unit & archive contract suite (src/)
npm run build          # sync-catalog && tsc -b && vite build
npm run test:e2e       # Playwright real-browser E2E smoke tests against vite preview
```
