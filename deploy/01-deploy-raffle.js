const { getNamedAccounts, deployments, network } = require("hardhat");
const { ethers } = require("hardhat/internal/lib/hardhat-lib");
const { networkConfig, developmentChains } = require("../helper-hardhat-config");
const verify = require("../utilis/verify");

const VRF_SUB_FUND_AMOUNT = ethers.utils.parseEther("0.1");

module.exports = async function ({ getNamedAccounts, deployments }) {
    const { deploy, log, get } = deployments;
    const { deployer } = await getNamedAccounts();
    const chainId = network.config.chainId;
    let vrfCoordinatorV2Address, subscriptionId;

    if (developmentChains.includes(network.name)) {
        const vrfCoordinatorV2Deployment = await deployments.get("VRFCoordinatorV2Mock");
        vrfCoordinatorV2Address = vrfCoordinatorV2Deployment.address;

        const vrfCoordinatorV2Mock = await ethers.getContractAt(
            "VRFCoordinatorV2Mock",
            vrfCoordinatorV2Address,
        );
        const transactionResponse = await vrfCoordinatorV2Mock.createSubscription();
        const transactionReceipt = await transactionResponse.wait(1);
        const events = transactionReceipt.events?.filter((e) => e.event === "SubscriptionCreated");

        if (!events || events.length === 0) {
            throw new Error("SubscriptionCreated event not found");
        }

        subscriptionId = events[0].args.subId;
        console.log(subscriptionId);
        // FUND THE SUBSCRIPTION
        // Usually you need the link token on a real network
        await vrfCoordinatorV2Mock.fundSubscription(subscriptionId, VRF_SUB_FUND_AMOUNT);
    } else {
        vrfCoordinatorV2Address = networkConfig[chainId]["vrfCoordinatorV2"];
        subscriptionId = networkConfig[chainId]["subscriptionId"];
    }

    const entranceFee = networkConfig[chainId]["entranceFee"];
    const gasLane = networkConfig[chainId]["gasLane"];
    const callbackGasLimit = networkConfig[chainId]["callbackGasLimit"];
    const Interval = networkConfig[chainId]["Interval"];

    args = [
        vrfCoordinatorV2Address,
        entranceFee,
        gasLane,
        subscriptionId,
        callbackGasLimit,
        Interval,
    ];
    console.log(args);

    const raffle = await deploy("Raffle", {
        from: deployer,
        args: args,
        log: true,
        waitConfirmations: network.config.blockConfirmations || 1,
    });
    if (!developmentChains.includes(network.name) && process.env.ETHERSCAN_API_KEY) {
        log("Verifying.....");
        await verify(raffle.address, args);
    }
    log("...........................................................................");
};

module.exports.tags = ["all", "raffle"];
