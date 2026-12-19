# Relic MVP Design Specification

**Date:** 2026-12-18  
**Product:** Relic  
**Core Artifact:** Voucher (EIP-712 offline-signed ETH payment promise)  
**Target Network:** Robinhood Chain Testnet (`chainId: 46630`)  
**RPC URL:** `https://rpc.testnet.chain.robinhood.com`  
**Block Explorer:** `https://explorer.testnet.chain.robinhood.com`  
**Faucet:** `https://faucet.testnet.chain.robinhood.com`  

---

## 1. Intent & Why

Relic enables peer-to-peer offline ETH payments inspired by Bitchat. Because peers exchanging payments offline have no live RPC connection to verify EOA balances or prevent concurrent online spending, senders pre-lock ETH in an on-chain vault (`RelicVault`) and issue offline EIP-712 signed `Voucher` payloads. Receivers verify authenticity and local constraints completely offline; either party (or any relayer) later redeems the voucher on-chain.

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- Minimal, auditable `RelicVault.sol` holding per-sender ETH balances.
- Offline EIP-712 `Voucher` signing and offline local verification (zero RPC calls).
- Permissionless on-chain redemption paying strictly `voucher.receiver`.
- Replay/double-spend protection via `(sender, nonce)` tracking and EIP-712 domain separation.
- Mandatory voucher `expiry` enforced both locally offline and on-chain.
- Timelocked two-step sender withdrawal (`withdrawDelay`) preventing instant exit rugs.
- Full Foundry unit + fuzz test coverage and Node.js (`viem`) CLI scripts verified live on Robinhood Chain Testnet (`46630`).

### Non-Goals (MVP)
- No web UI, mobile app, or BLE mesh transport (CLI + JSON voucher files only).
- No ERC-20 / stock tokens (native ETH only).
- No payment channels, partial fills, or relayer fee splitting.

### Anti-Goals
- Allowing instant un-delayed sender withdrawals (breaks offline receiver security).
- Accepting non-expiring vouchers (allows stale vouchers to drain future deposits).

## 3. Architecture & Chosen Approach

- **Selected Approach:** Independent EIP-712 Vouchers + Timelocked Vault (Approach A) rather than per-pair unidirectional payment channels (Approach B), so one deposit supports spontaneous any-to-any P2P payments.
- **EIP-712 Domain:** `name: "Relic"`, `version: "1"`, `chainId: 46630` (dynamic `block.chainid` in Solidity), `verifyingContract: address(RelicVault)`.
- **Voucher Struct:**
  ```solidity
  struct Voucher {
      address sender;
      address receiver;
      uint256 amount;
      uint256 nonce;
      uint256 expiry;
  }
  ```
- **Safety Fingerprint (Off-chain UX):** `RLC-XXXX-XXXX` derived from the first 4 bytes of the EIP-712 digest (`keccak256("\x19\x01" || domainSeparator || structHash)`), costing zero gas on-chain.
- **Withdrawal Delay:** `uint256 public immutable withdrawDelay` set via constructor (`120` seconds for live testnet MVP demo; `1 hours` in Foundry test suite).

## 4. Contract Interface (`src/RelicVault.sol`)

- `deposit() external payable` — credits `balances[msg.sender] += msg.value`.
- `requestWithdraw(uint256 amount) external` — starts a pending withdrawal (`unlockTime = block.timestamp + withdrawDelay`) when `amount > 0`, `amount <= balances[msg.sender]`, and no withdrawal is already pending.
- `cancelWithdraw() external` — clears active pending withdrawal.
- `executeWithdraw() external` — after `block.timestamp >= unlockTime`, transfers `min(pending.amount, balances[msg.sender])` to `msg.sender` and clears pending state.
- `redeem(Voucher calldata voucher, bytes calldata signature) external` — verifies `voucher.amount > 0`, `voucher.receiver != address(0)`, `voucher.sender != address(0)`, `block.timestamp <= voucher.expiry`, `!usedNonces[voucher.sender][voucher.nonce]`, `balances[voucher.sender] >= voucher.amount`, and `ECDSA.recover(digest, signature) == voucher.sender`; marks nonce used, deducts balance, and transfers ETH to `voucher.receiver`.
- Views: `balances(address)`, `usedNonces(address, uint256)`, `pendingWithdrawals(address)`, `withdrawDelay()`, `domainSeparator()`.

## 5. CLI Interface (`cli/relic.mjs`)

- `wallet create [--name sender|receiver]` / `wallet balance` / `wallet fund`
- `deploy [--delay 120]`
- `deposit --amount <eth>`
- `forge --to <addr> --amount <eth> [--nonce <n>] [--ttl <sec>] [--out <file>]` *(strictly offline)*
- `inspect <file> [--receiver <addr>] [--min-ttl <sec>]` *(strictly offline + local seen-nonce check)*
- `claim <file> [--as sender|receiver]`
- `withdraw request --amount <eth>` / `withdraw cancel` / `withdraw execute`
- `status [--addr <addr>]`
