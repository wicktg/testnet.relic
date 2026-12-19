# Relic PWA + QR Implementation Plan

**Goal:** Build and test an offline-capable Relic PWA with QR code generation/scanning backed by the shared EIP-712 voucher engine and deployed `RelicVault` on Robinhood Chain Testnet (`46630`).

**Spec:** [2026-12-18-relic-pwa-qr-design.md](file:///c:/Users/hamma/noname/docs/superpowers/specs/2026-12-18-relic-pwa-qr-design.md)

## Tasks
1. **Dependencies & Config:** Install `vite`, `qrcode`, `jsqr`, `pngjs`; configure `vite.config.js` with `root: 'web'`, `outDir: '../dist'`, and a `closeBundle` plugin generating precache manifest into `dist/sw.js`.
2. **Shared Voucher Module:** Extract browser-safe `shared/voucher.mjs` and refactor `cli/lib.mjs` to re-export/use it; verify existing `cli/test-offline.mjs` stays 4/4 green.
3. **PWA UI & Service Worker:** Build `web/index.html`, `web/manifest.webmanifest`, `web/public/sw.js`, `web/src/styles.css`, `web/src/storage.js`, `web/src/qr.js`, and `web/src/main.js` (Vault, Pay/Forge QR, Receive/Scan/Claim tabs, burner wallet + optional `window.ethereum`).
4. **Automated Tests:** Add `web/test-qr.mjs` testing real QR PNG encode (`qrcode`) → decode (`jsqr`) → offline `verifyVoucherOffline` → duplicate replay rejection, plus `dist/` PWA build + precache check.
5. **Build & Verify:** Run `npm run build`, `node --test cli/test-offline.mjs`, `node --test web/test-qr.mjs`, `.\.bin\forge.exe test -vvv`, and verify served `dist/` endpoints via `vite preview` + `curl`.
