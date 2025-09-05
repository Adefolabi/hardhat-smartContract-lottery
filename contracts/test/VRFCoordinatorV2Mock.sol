// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

import "./VRFConsumerBaseV2.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

/// @notice A mock VRFCoordinatorV2 for local testing
contract VRFCoordinatorV2Mock is Ownable {
    uint96 public immutable BASE_FEE;
    uint96 public immutable GAS_PRICE_LINK;

    error InvalidRequest();
    error InvalidSubscription();

    struct Subscription {
        uint96 balance;
        uint64 reqCount;
        address owner;
        address[] consumers;
    }

    mapping(uint64 => Subscription) private s_subscriptions;
    mapping(uint256 => uint64) private s_requestIdToSubId;

    uint64 private s_currentSubId;
    uint256 private s_nextRequestId = 1;

    event SubscriptionCreated(uint64 indexed subId, address owner);
    event SubscriptionFunded(uint64 indexed subId, uint96 oldBalance, uint96 newBalance);
    event ConsumerAdded(uint64 indexed subId, address consumer);
    event RandomWordsRequested(
        uint256 indexed requestId,
        uint64 indexed subId,
        uint32 callbackGasLimit,
        uint32 numWords,
        address sender
    );
    event RandomWordsFulfilled(uint256 indexed requestId, address consumer);

    constructor(uint96 _baseFee, uint96 _gasPriceLink) Ownable(msg.sender) {
        BASE_FEE = _baseFee;
        GAS_PRICE_LINK = _gasPriceLink;
    }

    // ---- Subscription management ----
    function createSubscription() external returns (uint64) {
        s_currentSubId++;
        Subscription storage sub = s_subscriptions[s_currentSubId];
        sub.owner = msg.sender;
        emit SubscriptionCreated(s_currentSubId, msg.sender);
        return s_currentSubId;
    }

    function fundSubscription(uint64 _subId, uint96 _amount) external {
        Subscription storage sub = s_subscriptions[_subId];
        if (sub.owner == address(0)) revert InvalidSubscription();
        uint96 oldBalance = sub.balance;
        sub.balance += _amount;
        emit SubscriptionFunded(_subId, oldBalance, sub.balance);
    }

    function addConsumer(uint64 _subId, address _consumer) external {
        Subscription storage sub = s_subscriptions[_subId];
        if (sub.owner != msg.sender) revert InvalidSubscription();
        sub.consumers.push(_consumer);
        emit ConsumerAdded(_subId, _consumer);
    }

    // ---- Randomness request/fulfillment ----
    function requestRandomWords(
        bytes32, // keyHash (ignored in mock)
        uint64 _subId,
        uint16, // requestConfirmations
        uint32 callbackGasLimit,
        uint32 numWords
    ) external returns (uint256 requestId) {
        Subscription storage sub = s_subscriptions[_subId];
        if (sub.owner == address(0)) revert InvalidSubscription();

        requestId = s_nextRequestId++;
        s_requestIdToSubId[requestId] = _subId;

        emit RandomWordsRequested(requestId, _subId, callbackGasLimit, numWords, msg.sender);
    }

function fulfillRandomWords(uint256 _requestId, address _consumer) external {
    uint64 subId = s_requestIdToSubId[_requestId];
    Subscription storage sub = s_subscriptions[subId];
    if (sub.owner == address(0)) revert InvalidRequest();

    // Create and initialize the array in one line
    uint256[] memory randomWords = new uint256[](1);
    randomWords[0] = uint256(
        keccak256(abi.encode(_requestId, blockhash(block.number - 1), _consumer))
    );

    // Call back the consumer contract (your Raffle)
    VRFConsumerBaseV2(_consumer).rawFulfillRandomWords(
        _requestId,
        randomWords
    );

    emit RandomWordsFulfilled(_requestId, _consumer);
}


}
