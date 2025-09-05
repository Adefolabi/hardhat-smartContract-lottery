// Raffle contract
// Enter the lottery(paying some amount)
// Pick a random winner (verifiably random)
// winner to be slected every x minutes -> completely automated
// Chainlink Oracle -> Randomness ,Automated Execution(Chainlink Keepers)

// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;
import "@chainlink/contracts/src/v0.8/vrf/VRFConsumerBaseV2.sol";
import "@chainlink/contracts/src/v0.8/vrf/interfaces/VRFCoordinatorV2Interface.sol";
import {AutomationCompatibleInterface} from "@chainlink/contracts/src/v0.8/automation/AutomationCompatible.sol";

error Raffle__NotEnoughETHEntered();
error Raffle__TransferFailed();
error Raffle_NotOpen();
error Raffle__UpKeepNotNeeded(uint256 currentBalance , uint256 numberOfPlayers, uint256 raffleState);


/**
 * @title a sample raffle contract 
 * @author hardhat fola
 * @notice This contract is for creating an untamperable decentralized smart contract 
 * @dev this implement chainlink VRF V2 and chainlink keepers
 */

contract Raffle is VRFConsumerBaseV2,  AutomationCompatibleInterface{
    /* TYPE declarations*/
    enum RaffleState{
        OPEN,
        CALCULATING
    }
  
    /* STATE VARIABLES  */
    uint256 private immutable i_entranceFee;
    address payable[] private s_players;
    VRFCoordinatorV2Interface private immutable i_vrfCoordinator;
    bytes32 private immutable i_gasLane;
    uint64 private immutable i_subscriptionId;
    uint32 private immutable i_callbackGasLimit;
    uint16 private constant REQUEST_CONFIRMATIONS = 3;
    uint16 private constant NUM_WORDS = 1;
        // Lottery varaible
        address private s_recentWinner;
        uint256 public s_lastTimeStamp;
        RaffleState private s_raffleState;
        uint256 public immutable i_interval;



    /*EVENT */
    event RaffleEnter(address indexed player);
    event RequestedRaffleWinner(uint256 indexed requestId);
    event WinnerPicked(address indexed recentWinner);


    constructor(
        address vrfCoordinatorV2,
        uint256 entranceFee,
        bytes32 gasLane,
        uint64 subscriptionId,
        uint32 callbackGasLimit,
        uint256 Interval
    ) VRFConsumerBaseV2(vrfCoordinatorV2) {
        i_entranceFee = entranceFee;
        i_vrfCoordinator = VRFCoordinatorV2Interface(vrfCoordinatorV2);
        i_gasLane = gasLane;
        i_subscriptionId = subscriptionId;
        i_callbackGasLimit = callbackGasLimit;
        s_raffleState=RaffleState.OPEN;
        s_lastTimeStamp = block.timestamp;      
        i_interval = Interval;


    }

    function enterRaffle() public payable {
        if(s_raffleState != RaffleState.OPEN){
            revert Raffle_NotOpen();
        }
        if (msg.value < i_entranceFee) {
            revert Raffle__NotEnoughETHEntered();
        }
        s_players.push(payable(msg.sender));
        // Emit an event when we update a dynamic array or mapping
        // Named events with the function name in reverse
        emit RaffleEnter(msg.sender);
    }

    /**
     * @dev thiis is the function that the chainlink keeper node call 
     * they look for the `upkeepNeeded` to return true
     * the following should be true to return true
     * 0. contract is open
     * 1. Our time interval shoul have passed 
     * 2. the lottery shold have atleast 1 player , and have some ETH
     * 3. our subscription is funded wiht link
     * 4. lottery should be in an open state
     */
    function checkUpkeep(bytes memory /* checkData */)  public override
        returns (bool upkeepNeeded, bytes memory /* performData */)
    {
        bool isOpen = RaffleState.OPEN == s_raffleState;
        bool timePassed = ((block.timestamp -s_lastTimeStamp)>i_interval);
        bool hasPlayers = (s_players.length > 0);
        bool hasBalance = address(this).balance >0;
        upkeepNeeded= (isOpen && timePassed && hasPlayers && hasBalance);
    }
    function performUpkeep(bytes calldata /* performData */) external override {
        (bool upkeepNeeded, ) = checkUpkeep(""); 
        if(!upkeepNeeded){

            revert Raffle__UpKeepNotNeeded(address(this).balance, s_players.length, uint256(s_raffleState));
         }
        // Request the random number
        // Once we get it , do something with it
        // 2 transaction process
        s_raffleState=RaffleState.CALCULATING;
        uint256 requestId = i_vrfCoordinator.requestRandomWords(
            i_gasLane,
            i_subscriptionId,
            REQUEST_CONFIRMATIONS,
            i_callbackGasLimit,
            NUM_WORDS
        );
        emit RequestedRaffleWinner(requestId);
    } 

    function fulfillRandomWords(
        uint256 /*requestId*/,
        uint256[] memory randomWords
    ) internal override {
        // because random number could be any size so we use the module function 
        uint256 indexOfWinner = randomWords[0] % s_players.length;
        address payable recentWinner= s_players[indexOfWinner];
        s_recentWinner=recentWinner;
        s_raffleState=RaffleState.OPEN;
        s_players= new address payable[](0);
        // reset timestamp
        s_lastTimeStamp=block.timestamp;
        (bool success, )=recentWinner.call{value: address(this).balance}("");
        if(!success){
            revert Raffle__TransferFailed();
        }
        emit WinnerPicked(recentWinner);

    }

    /*veiw and pure function */
    function getEntranceFee() public view returns (uint256) {
        return i_entranceFee;
    }

    function getPlayer(uint256 index) public view returns (address) {
        return s_players[index];
    }
    function getNumPlayers() public view returns (uint256) {
        return s_players.length;
    }

    function getRecentWinner() public view returns (address){
        return s_recentWinner;
    }
    function getRaffleState() public view returns (RaffleState){
        return s_raffleState;
    }
    function getNumWords() public pure returns (uint256){
        return NUM_WORDS;
    }
    function getRequestConfirmations() public pure returns (uint256){
        return REQUEST_CONFIRMATIONS;
    }
    function getNumberOfPlayers() public view returns (uint256){
        return s_players.length;
    }
    function getLatestTimestamp() public view returns (uint256){
        return s_lastTimeStamp;
    }
    function getInterval() public view returns (uint256){
        return i_interval;
    }
    function getCallbackGasLimit() public view returns (uint256){
        return i_callbackGasLimit;
    }
    function getGasLane() public view returns (bytes32){
        return i_gasLane;
    }

}

