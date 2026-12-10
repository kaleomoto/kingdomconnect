// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";

/// @title Ledger fingerprints for Kingdom Connect
/// @notice The server posts the hash of its newest ledger transaction. Each hash covers every
///         transaction before it, so anyone can check the app's ledger hasn't been changed.
contract LedgerAnchor is AccessControl {
    bytes32 public constant ANCHOR_ROLE = keccak256("ANCHOR_ROLE");

    uint256 public lastSeq;
    bytes32 public lastHash;

    event Anchored(uint256 indexed seq, bytes32 ledgerHash, uint256 at);

    constructor(address admin, address anchorer) {
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(ANCHOR_ROLE, anchorer);
    }

    function anchor(uint256 seq, bytes32 ledgerHash) external onlyRole(ANCHOR_ROLE) {
        require(seq > lastSeq, "already anchored");
        lastSeq = seq;
        lastHash = ledgerHash;
        emit Anchored(seq, ledgerHash, block.timestamp);
    }
}
