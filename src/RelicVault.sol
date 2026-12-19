// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @title RelicVault
/// @notice Escrow vault for Relic offline peer-to-peer EIP-712 ETH payment vouchers.
contract RelicVault is EIP712, ReentrancyGuard {
    struct Voucher {
        address sender;
        address receiver;
        uint256 amount;
        uint256 nonce;
        uint256 expiry;
    }

    struct PendingWithdrawal {
        uint256 amount;
        uint256 unlockTime;
    }

    bytes32 public constant VOUCHER_TYPEHASH =
        keccak256("Voucher(address sender,address receiver,uint256 amount,uint256 nonce,uint256 expiry)");

    uint256 public immutable withdrawDelay;

    mapping(address => uint256) public balances;
    mapping(address => mapping(uint256 => bool)) public usedNonces;
    mapping(address => PendingWithdrawal) public pendingWithdrawals;

    error ZeroAmount();
    error ZeroAddress();
    error VoucherExpired();
    error NonceAlreadyUsed();
    error InsufficientBalance();
    error InvalidSignature();
    error EthTransferFailed();
    error WithdrawalAlreadyPending();
    error NoPendingWithdrawal();
    error WithdrawalLocked();

    event Deposited(address indexed sender, uint256 amount, uint256 newBalance);
    event Redeemed(address indexed sender, address indexed receiver, uint256 amount, uint256 indexed nonce);
    event WithdrawRequested(address indexed sender, uint256 amount, uint256 unlockTime);
    event WithdrawCancelled(address indexed sender);
    event WithdrawExecuted(address indexed sender, uint256 amount);

    constructor(uint256 _withdrawDelay) EIP712("Relic", "1") {
        withdrawDelay = _withdrawDelay;
    }

    /// @notice Lock ETH into the sender's vault balance to back offline vouchers.
    function deposit() external payable {
        if (msg.value == 0) revert ZeroAmount();
        uint256 newBalance = balances[msg.sender] + msg.value;
        balances[msg.sender] = newBalance;
        emit Deposited(msg.sender, msg.value, newBalance);
    }

    /// @notice Redeem an offline-signed EIP-712 voucher on-chain. Anyone may submit; ETH always goes to voucher.receiver.
    function redeem(Voucher calldata voucher, bytes calldata signature) external nonReentrant {
        if (voucher.amount == 0) revert ZeroAmount();
        if (voucher.sender == address(0) || voucher.receiver == address(0)) revert ZeroAddress();
        if (block.timestamp > voucher.expiry) revert VoucherExpired();
        if (usedNonces[voucher.sender][voucher.nonce]) revert NonceAlreadyUsed();

        uint256 senderBalance = balances[voucher.sender];
        if (senderBalance < voucher.amount) revert InsufficientBalance();

        bytes32 structHash = keccak256(
            abi.encode(
                VOUCHER_TYPEHASH,
                voucher.sender,
                voucher.receiver,
                voucher.amount,
                voucher.nonce,
                voucher.expiry
            )
        );
        bytes32 digest = _hashTypedDataV4(structHash);
        if (ECDSA.recover(digest, signature) != voucher.sender) revert InvalidSignature();

        usedNonces[voucher.sender][voucher.nonce] = true;
        balances[voucher.sender] = senderBalance - voucher.amount;

        emit Redeemed(voucher.sender, voucher.receiver, voucher.amount, voucher.nonce);

        (bool ok,) = payable(voucher.receiver).call{value: voucher.amount}("");
        if (!ok) revert EthTransferFailed();
    }

    /// @notice Start a timelocked withdrawal. Vouchers remain redeemable during the delay window.
    function requestWithdraw(uint256 amount) external {
        if (amount == 0) revert ZeroAmount();
        if (pendingWithdrawals[msg.sender].amount != 0) revert WithdrawalAlreadyPending();
        if (balances[msg.sender] < amount) revert InsufficientBalance();

        uint256 unlockTime = block.timestamp + withdrawDelay;
        pendingWithdrawals[msg.sender] = PendingWithdrawal({amount: amount, unlockTime: unlockTime});
        emit WithdrawRequested(msg.sender, amount, unlockTime);
    }

    /// @notice Cancel an active pending withdrawal request.
    function cancelWithdraw() external {
        if (pendingWithdrawals[msg.sender].amount == 0) revert NoPendingWithdrawal();
        delete pendingWithdrawals[msg.sender];
        emit WithdrawCancelled(msg.sender);
    }

    /// @notice Execute a matured withdrawal, clamping to remaining balance if vouchers settled during the delay.
    function executeWithdraw() external nonReentrant {
        PendingWithdrawal memory pending = pendingWithdrawals[msg.sender];
        if (pending.amount == 0) revert NoPendingWithdrawal();
        if (block.timestamp < pending.unlockTime) revert WithdrawalLocked();

        delete pendingWithdrawals[msg.sender];

        uint256 currentBalance = balances[msg.sender];
        uint256 payout = pending.amount > currentBalance ? currentBalance : pending.amount;
        if (payout > 0) {
            balances[msg.sender] = currentBalance - payout;
            emit WithdrawExecuted(msg.sender, payout);
            (bool ok,) = payable(msg.sender).call{value: payout}("");
            if (!ok) revert EthTransferFailed();
        } else {
            emit WithdrawExecuted(msg.sender, 0);
        }
    }

    /// @notice Exposes the active EIP-712 domain separator (bound to chainId and this contract).
    function domainSeparator() external view returns (bytes32) {
        return _domainSeparatorV4();
    }
}
