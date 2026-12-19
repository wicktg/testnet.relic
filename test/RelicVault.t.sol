// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {RelicVault} from "../src/RelicVault.sol";

contract MaliciousRedeemReceiver {
    RelicVault public immutable vault;
    RelicVault.Voucher public storedVoucher;
    bytes public storedSig;
    bool public attemptedReentry;

    constructor(RelicVault _vault) {
        vault = _vault;
    }

    function setAttackPayload(RelicVault.Voucher calldata voucher, bytes calldata sig) external {
        storedVoucher = voucher;
        storedSig = sig;
    }

    receive() external payable {
        if (!attemptedReentry) {
            attemptedReentry = true;
            vault.redeem(storedVoucher, storedSig);
        }
    }
}

contract MaliciousWithdrawSender {
    RelicVault public immutable vault;
    bool public attemptedReentry;

    constructor(RelicVault _vault) {
        vault = _vault;
    }

    function depositAndRequest() external payable {
        vault.deposit{value: msg.value}();
        vault.requestWithdraw(msg.value);
    }

    function execute() external {
        vault.executeWithdraw();
    }

    receive() external payable {
        if (!attemptedReentry) {
            attemptedReentry = true;
            vault.executeWithdraw();
        }
    }
}

contract RelicVaultTest is Test {
    RelicVault internal vault;

    uint256 internal constant WITHDRAW_DELAY = 1 hours;

    uint256 internal alicePk = 0xA11CE;
    address internal alice;
    uint256 internal bobPk = 0xB0B;
    address internal bob;
    address internal relayer = makeAddr("relayer");

    bytes32 internal constant VOUCHER_TYPEHASH =
        keccak256("Voucher(address sender,address receiver,uint256 amount,uint256 nonce,uint256 expiry)");

    function setUp() public {
        alice = vm.addr(alicePk);
        bob = vm.addr(bobPk);
        vm.deal(alice, 10 ether);
        vm.deal(bob, 1 ether);
        vm.deal(relayer, 1 ether);

        vault = new RelicVault(WITHDRAW_DELAY);
    }

    function _signVoucher(
        uint256 signerPk,
        RelicVault.Voucher memory voucher,
        bytes32 domainSeparator
    ) internal pure returns (bytes memory) {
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
        bytes32 digest = keccak256(abi.encodePacked("\x19\x01", domainSeparator, structHash));
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(signerPk, digest);
        return abi.encodePacked(r, s, v);
    }

    function test_DepositIncreasesBalance() public {
        vm.prank(alice);
        vault.deposit{value: 1 ether}();

        assertEq(vault.balances(alice), 1 ether);
        assertEq(address(vault).balance, 1 ether);
    }

    function test_RevertWhen_DepositZero() public {
        vm.prank(alice);
        vm.expectRevert(RelicVault.ZeroAmount.selector);
        vault.deposit{value: 0}();
    }

    function test_RedeemByReceiverTransfersEthAndMarksNonce() public {
        vm.prank(alice);
        vault.deposit{value: 1 ether}();

        RelicVault.Voucher memory v = RelicVault.Voucher({
            sender: alice,
            receiver: bob,
            amount: 0.4 ether,
            nonce: 1,
            expiry: block.timestamp + 10 minutes
        });
        bytes memory sig = _signVoucher(alicePk, v, vault.domainSeparator());

        uint256 bobBefore = bob.balance;
        vm.prank(bob);
        vault.redeem(v, sig);

        assertEq(bob.balance, bobBefore + 0.4 ether);
        assertEq(vault.balances(alice), 0.6 ether);
        assertTrue(vault.usedNonces(alice, 1));
    }

    function test_RedeemBySenderOrRelayerStillPaysReceiver() public {
        vm.prank(alice);
        vault.deposit{value: 1 ether}();

        RelicVault.Voucher memory v = RelicVault.Voucher({
            sender: alice,
            receiver: bob,
            amount: 0.25 ether,
            nonce: 7,
            expiry: block.timestamp + 10 minutes
        });
        bytes memory sig = _signVoucher(alicePk, v, vault.domainSeparator());

        uint256 bobBefore = bob.balance;
        vm.prank(relayer);
        vault.redeem(v, sig);

        assertEq(bob.balance, bobBefore + 0.25 ether);
        assertEq(vault.balances(alice), 0.75 ether);
    }

    function test_RevertWhen_DoubleSpendSameNonce() public {
        vm.prank(alice);
        vault.deposit{value: 1 ether}();

        RelicVault.Voucher memory v = RelicVault.Voucher({
            sender: alice,
            receiver: bob,
            amount: 0.3 ether,
            nonce: 42,
            expiry: block.timestamp + 10 minutes
        });
        bytes memory sig = _signVoucher(alicePk, v, vault.domainSeparator());

        vm.prank(bob);
        vault.redeem(v, sig);

        vm.prank(bob);
        vm.expectRevert(RelicVault.NonceAlreadyUsed.selector);
        vault.redeem(v, sig);
    }

    function test_RevertWhen_VoucherExpired() public {
        vm.prank(alice);
        vault.deposit{value: 1 ether}();

        uint256 expiry = block.timestamp + 5 minutes;
        RelicVault.Voucher memory v = RelicVault.Voucher({
            sender: alice,
            receiver: bob,
            amount: 0.2 ether,
            nonce: 2,
            expiry: expiry
        });
        bytes memory sig = _signVoucher(alicePk, v, vault.domainSeparator());

        vm.warp(expiry + 1);
        vm.prank(bob);
        vm.expectRevert(RelicVault.VoucherExpired.selector);
        vault.redeem(v, sig);
    }

    function test_RevertWhen_WrongSignerOrTamperedField() public {
        vm.prank(alice);
        vault.deposit{value: 1 ether}();

        RelicVault.Voucher memory v = RelicVault.Voucher({
            sender: alice,
            receiver: bob,
            amount: 0.2 ether,
            nonce: 3,
            expiry: block.timestamp + 10 minutes
        });
        bytes memory sig = _signVoucher(alicePk, v, vault.domainSeparator());

        // Tamper amount
        v.amount = 0.5 ether;
        vm.prank(bob);
        vm.expectRevert(RelicVault.InvalidSignature.selector);
        vault.redeem(v, sig);

        // Signed by Bob claiming Alice is sender
        v.amount = 0.2 ether;
        bytes memory wrongSig = _signVoucher(bobPk, v, vault.domainSeparator());
        vm.prank(bob);
        vm.expectRevert(RelicVault.InvalidSignature.selector);
        vault.redeem(v, wrongSig);
    }

    function test_RevertWhen_WrongChainIdOrVerifyingContract() public {
        vm.prank(alice);
        vault.deposit{value: 1 ether}();

        RelicVault otherVault = new RelicVault(WITHDRAW_DELAY);
        RelicVault.Voucher memory v = RelicVault.Voucher({
            sender: alice,
            receiver: bob,
            amount: 0.2 ether,
            nonce: 4,
            expiry: block.timestamp + 10 minutes
        });
        bytes memory wrongVaultSig = _signVoucher(alicePk, v, otherVault.domainSeparator());

        vm.prank(bob);
        vm.expectRevert(RelicVault.InvalidSignature.selector);
        vault.redeem(v, wrongVaultSig);

        bytes32 originalDomain = vault.domainSeparator();
        vm.chainId(46630);
        bytes memory wrongChainSig = _signVoucher(alicePk, v, originalDomain);
        vm.prank(bob);
        vm.expectRevert(RelicVault.InvalidSignature.selector);
        vault.redeem(v, wrongChainSig);
    }

    function test_RevertWhen_InvalidVoucherFieldsOrInsufficientBalance() public {
        vm.prank(alice);
        vault.deposit{value: 0.1 ether}();

        RelicVault.Voucher memory zeroAmt = RelicVault.Voucher({
            sender: alice,
            receiver: bob,
            amount: 0,
            nonce: 10,
            expiry: block.timestamp + 10 minutes
        });
        bytes memory sig0 = _signVoucher(alicePk, zeroAmt, vault.domainSeparator());
        vm.expectRevert(RelicVault.ZeroAmount.selector);
        vault.redeem(zeroAmt, sig0);

        RelicVault.Voucher memory zeroRecv = RelicVault.Voucher({
            sender: alice,
            receiver: address(0),
            amount: 0.05 ether,
            nonce: 11,
            expiry: block.timestamp + 10 minutes
        });
        bytes memory sig1 = _signVoucher(alicePk, zeroRecv, vault.domainSeparator());
        vm.expectRevert(RelicVault.ZeroAddress.selector);
        vault.redeem(zeroRecv, sig1);

        RelicVault.Voucher memory tooMuch = RelicVault.Voucher({
            sender: alice,
            receiver: bob,
            amount: 0.5 ether,
            nonce: 12,
            expiry: block.timestamp + 10 minutes
        });
        bytes memory sig2 = _signVoucher(alicePk, tooMuch, vault.domainSeparator());
        vm.expectRevert(RelicVault.InsufficientBalance.selector);
        vault.redeem(tooMuch, sig2);
    }

    function test_RevertWhen_ReentrancyOnRedeem() public {
        vm.prank(alice);
        vault.deposit{value: 2 ether}();

        MaliciousRedeemReceiver attacker = new MaliciousRedeemReceiver(vault);
        RelicVault.Voucher memory v = RelicVault.Voucher({
            sender: alice,
            receiver: address(attacker),
            amount: 0.5 ether,
            nonce: 99,
            expiry: block.timestamp + 10 minutes
        });
        bytes memory sig = _signVoucher(alicePk, v, vault.domainSeparator());
        attacker.setAttackPayload(v, sig);

        vm.expectRevert(RelicVault.EthTransferFailed.selector);
        vault.redeem(v, sig);
    }

    function test_RequestAndExecuteWithdrawAfterDelay() public {
        vm.prank(alice);
        vault.deposit{value: 1 ether}();

        vm.prank(alice);
        vault.requestWithdraw(0.6 ether);

        (uint256 reqAmount, uint256 unlockTime) = vault.pendingWithdrawals(alice);
        assertEq(reqAmount, 0.6 ether);
        assertEq(unlockTime, block.timestamp + WITHDRAW_DELAY);

        vm.warp(unlockTime);
        uint256 aliceBefore = alice.balance;
        vm.prank(alice);
        vault.executeWithdraw();

        assertEq(alice.balance, aliceBefore + 0.6 ether);
        assertEq(vault.balances(alice), 0.4 ether);
        (uint256 afterAmt, uint256 afterUnlock) = vault.pendingWithdrawals(alice);
        assertEq(afterAmt, 0);
        assertEq(afterUnlock, 0);
    }

    function test_RevertWhen_ExecuteWithdrawBeforeDelay() public {
        vm.prank(alice);
        vault.deposit{value: 1 ether}();

        vm.prank(alice);
        vault.requestWithdraw(1 ether);

        vm.warp(block.timestamp + WITHDRAW_DELAY - 1);
        vm.prank(alice);
        vm.expectRevert(RelicVault.WithdrawalLocked.selector);
        vault.executeWithdraw();
    }

    function test_RevertWhen_ExecuteWithdrawWhenNonePending() public {
        vm.prank(alice);
        vm.expectRevert(RelicVault.NoPendingWithdrawal.selector);
        vault.executeWithdraw();
    }

    function test_RevertWhen_RequestWithdrawWhilePending() public {
        vm.prank(alice);
        vault.deposit{value: 1 ether}();

        vm.prank(alice);
        vault.requestWithdraw(0.5 ether);

        vm.prank(alice);
        vm.expectRevert(RelicVault.WithdrawalAlreadyPending.selector);
        vault.requestWithdraw(0.2 ether);
    }

    function test_RevertWhen_RequestWithdrawZeroOrExceedsBalance() public {
        vm.prank(alice);
        vault.deposit{value: 0.5 ether}();

        vm.prank(alice);
        vm.expectRevert(RelicVault.ZeroAmount.selector);
        vault.requestWithdraw(0);

        vm.prank(alice);
        vm.expectRevert(RelicVault.InsufficientBalance.selector);
        vault.requestWithdraw(0.6 ether);
    }

    function test_CancelWithdrawAllowsNewRequest() public {
        vm.prank(alice);
        vault.deposit{value: 1 ether}();

        vm.prank(alice);
        vault.requestWithdraw(0.5 ether);

        vm.prank(alice);
        vault.cancelWithdraw();

        (uint256 clearedAmt,) = vault.pendingWithdrawals(alice);
        assertEq(clearedAmt, 0);

        vm.prank(alice);
        vault.requestWithdraw(0.8 ether);
        (uint256 newAmt,) = vault.pendingWithdrawals(alice);
        assertEq(newAmt, 0.8 ether);
    }

    function test_RedeemDuringPendingDelayClampsExecuteWithdraw() public {
        vm.prank(alice);
        vault.deposit{value: 1 ether}();

        vm.prank(alice);
        vault.requestWithdraw(1 ether);

        // Receiver redeems 0.4 ether while Alice's withdrawal delay is active
        RelicVault.Voucher memory v = RelicVault.Voucher({
            sender: alice,
            receiver: bob,
            amount: 0.4 ether,
            nonce: 55,
            expiry: block.timestamp + WITHDRAW_DELAY
        });
        bytes memory sig = _signVoucher(alicePk, v, vault.domainSeparator());
        vm.prank(bob);
        vault.redeem(v, sig);

        vm.warp(block.timestamp + WITHDRAW_DELAY);
        uint256 aliceBefore = alice.balance;
        vm.prank(alice);
        vault.executeWithdraw();

        // Clamped to remaining 0.6 ether instead of reverting
        assertEq(alice.balance, aliceBefore + 0.6 ether);
        assertEq(vault.balances(alice), 0);
    }

    function test_RevertWhen_ReentrancyOnExecuteWithdraw() public {
        MaliciousWithdrawSender attacker = new MaliciousWithdrawSender(vault);
        attacker.depositAndRequest{value: 1 ether}();

        vm.warp(block.timestamp + WITHDRAW_DELAY);
        vm.expectRevert(RelicVault.EthTransferFailed.selector);
        attacker.execute();
    }

    function testFuzz_DepositRedeemAndWithdraw(uint96 depositAmt, uint96 voucherAmt, uint256 nonce) public {
        vm.assume(depositAmt > 0);
        vm.assume(voucherAmt > 0 && voucherAmt <= depositAmt);

        vm.deal(alice, uint256(depositAmt) + 1 ether);
        vm.prank(alice);
        vault.deposit{value: depositAmt}();

        RelicVault.Voucher memory v = RelicVault.Voucher({
            sender: alice,
            receiver: bob,
            amount: voucherAmt,
            nonce: nonce,
            expiry: block.timestamp + 10 minutes
        });
        bytes memory sig = _signVoucher(alicePk, v, vault.domainSeparator());

        uint256 bobBefore = bob.balance;
        vm.prank(bob);
        vault.redeem(v, sig);

        assertEq(bob.balance, bobBefore + voucherAmt);
        uint256 remaining = uint256(depositAmt) - uint256(voucherAmt);
        assertEq(vault.balances(alice), remaining);

        if (remaining > 0) {
            vm.prank(alice);
            vault.requestWithdraw(remaining);
            vm.warp(block.timestamp + WITHDRAW_DELAY);
            uint256 aliceBefore = alice.balance;
            vm.prank(alice);
            vault.executeWithdraw();
            assertEq(alice.balance, aliceBefore + remaining);
            assertEq(vault.balances(alice), 0);
        }
    }
}
