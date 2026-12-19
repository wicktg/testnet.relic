# testnet.relic

Offline ETH voucher payments backed by escrowed collateral on Robinhood Chain Testnet (Chain ID `46630`).

## Architecture
- `src/RelicVault.sol` — Escrowed ETH vault with EIP-712 voucher redemption and a 120-second safety exit timelock (`test/RelicVault.t.sol`, verified with Foundry).
- `app/` & `components/` — Next.js App Router landing page (`/`) and mobile PWA wallet (`/wallet`) with IndexedDB local persistence (`lib/local-db.ts`), Service Worker offline cache (`public/sw.js`), and offline voucher signing (`shared/voucher.mjs`).
- `cli/` — Terminal CLI tools for signing, inspecting, and settling offline ETH vouchers.

## Deploy
- **Vercel:** Ready out of the box (`npm run build` / Next.js + `vercel.json`).
- **Offline PWA Testing:** Open `/wallet` once online so the Service Worker caches the app shell and IndexedDB initializes, then switch to Airplane Mode to test offline wallet unlock and signed payments.
