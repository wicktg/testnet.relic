# Relic PWA + QR Design Specification

**Date:** 2026-12-18  
**Product:** Relic (Webapp MVP)  
**Target Network:** Robinhood Chain Testnet (`46630`)  
**Deployed Vault:** `0xf6bc71f9bd2f01f638d236f7e643707628dd28f8` (`withdrawDelay = 120s`)

## 1. Purpose
Provide a mobile- and desktop-friendly **offline-capable Progressive Web App (PWA)** for Relic using QR codes, reusing the exact EIP-712 `Voucher` format and `RelicVault` contract verified in the CLI MVP.

## 2. Key Architectural Choices
- **Shared Core (`shared/voucher.mjs`):** Single browser-and-Node compatible module holding `CHAIN_ID`, `RPC_URL`, `EXPLORER_URL`, `DEFAULT_VAULT_ADDRESS`, `VOUCHER_TYPES`, `RELIC_VAULT_ABI`, `signVoucherOffline`, `verifyVoucherOffline`, and `voucherFingerprint`. Both `cli/lib.mjs` and `web/` import from it with zero duplicated EIP-712 logic.
- **Wallet Model:** Local burner wallet persisted in `localStorage` so EIP-712 signing works reliably in Airplane Mode (with key import/export and optional `window.ethereum` browser wallet connect for online deposits/claims).
- **Stack:** Minimal Vite + Vanilla JS (`viem`, `qrcode`, `jsqr`) + custom build-time precaching Service Worker (`sw.js`) + `manifest.webmanifest`.
- **Three Tabs:**
  1. **Vault (Online):** EOA & Vault balances, Deposit ETH, Timelocked Withdraw (`request`, `cancel`, `execute`).
  2. **Pay (Offline):** Enter/scan receiver address, amount, TTL → sign offline → display QR code + `RLC-XXXX-XXXX` + copyable JSON / QR download.
  3. **Receive & Claim (Offline verify → Online claim):** Camera QR scan, image upload QR decode, or JSON paste → verify EIP-712 + expiry + local `seenNonces` cache → save to Inbox → claim on-chain when online.
