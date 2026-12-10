// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @notice A stand-in for a Chainlink price feed (AggregatorV3Interface), for local tests only.
///         Anyone can set its price, so it must never be deployed to a live chain.
contract MockPriceFeed {
    uint8 public immutable decimals;
    int256 private answer;
    uint256 private updatedAt;
    uint80 private round;

    constructor(uint8 decimals_, int256 answer_) {
        decimals = decimals_;
        setAnswer(answer_);
    }

    function setAnswer(int256 answer_) public {
        answer = answer_;
        updatedAt = block.timestamp;
        round++;
    }

    function setUpdatedAt(uint256 updatedAt_) external {
        updatedAt = updatedAt_;
    }

    function latestRoundData() external view returns (uint80, int256, uint256, uint256, uint80) {
        return (round, answer, updatedAt, updatedAt, round);
    }
}
