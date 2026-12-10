// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {ERC20Capped} from "@openzeppelin/contracts/token/ERC20/extensions/ERC20Capped.sol";
import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";

/// @title TRUc, the Covenant Coin
/// @notice An open BEP-20 token on BNB Smart Chain: any wallet can hold, send and trade it.
///         Fixed maximum supply of 21,000,000 TRUc. 12 decimals, so one on-chain unit is one TRUcys.
///         Only the issuer role can issue new TRUc; it belongs to a multi-signature wallet of stewards,
///         so more than one steward approves every issue.
contract TRUc is ERC20Capped, AccessControl {
    bytes32 public constant ISSUER_ROLE = keccak256("ISSUER_ROLE");

    constructor(address stewardsMultisig)
        ERC20("TRUc Covenant Coin", "TRUc")
        ERC20Capped(21_000_000 * 10 ** 12)
    {
        require(stewardsMultisig != address(0), "stewards required");
        _grantRole(DEFAULT_ADMIN_ROLE, stewardsMultisig);
        _grantRole(ISSUER_ROLE, stewardsMultisig);
    }

    function decimals() public pure override returns (uint8) {
        return 12;
    }

    /// @notice Issue new TRUc, never past the cap
    function issue(address to, uint256 amount) external onlyRole(ISSUER_ROLE) {
        _mint(to, amount);
    }
}
