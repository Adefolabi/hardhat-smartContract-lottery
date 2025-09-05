const { network } = require("hardhat");
const { developmentChains } = require("../helper-hardhat-config");
const { ethers } = require("hardhat");

const BASE_FEE = ethers.utils.parseEther("20"); // it cost 20 eth to request randomness
const GAS_PRICE_LINK = 1e9; // link per gas.. a calculated value based on the gas price ot the chain

module.exports = async function ({ getNamedAccounts, deployments }) {
    const { deploy, log } = deployments;
    const { deployer } = await getNamedAccounts();
    const args = [BASE_FEE, GAS_PRICE_LINK];
    console.log(deployer)
    if (developmentChains.includes(network.name)) {
        log("local network detected!...Deploying mocks....");
        // Deploy a mock coordinator
        await deploy("VRFCoordinatorV2Mock", {
            from: deployer,
            log: true,
            args: args,
        });
        log("Mocks deployed!");
        log("---------------------------------------------------------------------------");
    }
};

module.exports.tags = ["all","mocks"];
