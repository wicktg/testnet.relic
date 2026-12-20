# Relic ([userelic.xyz](https://userelic.xyz))

Offline peer-to-peer SOL payments settled on Solana Devnet via durable nonce vaults.

## Architecture
- `shared/relic.mjs` — Solana SLIP-0010 Ed25519 key derivation, offline Relic signing/verification, and Solana Durable Nonce transactions.
- `app/` & `components/` — Next.js App Router landing page (`https://userelic.xyz`) and mobile PWA wallet (`https://userelic.xyz/wallet`) with IndexedDB local persistence (`lib/local-db.ts`), Service Worker offline cache (`public/sw.js`), and Upstash Redis directory/relay (`lib/server-store.ts`).
- `cli/` — Terminal CLI tools (`node cli/relic.mjs`) for locking SOL, signing offline Relics, verifying, and settling on Solana Devnet.

## Deploy
- **Domain:** `https://userelic.xyz` (Vercel + `vercel.json`).
- **Offline PWA Testing:** Open `/wallet` once online so the Service Worker caches the app shell and IndexedDB initializes, then switch to Airplane Mode to test offline wallet unlock and Relic signing.
