const { network, getNamedAccounts, deployments, ethers } = require("hardhat");
const { developmentChains, networkConfig } = require("../../../helper-hardhat-config");
const { assert, expect } = require("chai");

developmentChains.includes(network.name)
    ? describe.skip
    : describe("Raffle Unit Test", function () {
          let raffle, entranceFee;

          beforeEach(async function () {
              deployer = (await getNamedAccounts()).deployer;
              const raffleDeployment = await deployments.get("Raffle");
              const signer = await ethers.getSigner(deployer);
              raffle = await ethers.getContractAt("Raffle", raffleDeployment.address, signer);
              entranceFee = await raffle.getEntranceFee();
          });
          describe("fulfillRandomWords", function () {
              it("works with live chainlink keepers and chainlink VRF, we get a random winner", async () => {
                  // enter the raffle
                  const startingTimeStamp = await raffle.getLatestTimestamp();
                  console.log("test started");
                  await new Promise(async (resolve, reject) => {
                      raffle.once("WinnerPicked", async () => {
                          console.log("Winner picked event fired ");
                          try {
                              const raffleState = await raffle.getRaffleState();
                              const recentWinner = await raffle.getRecentWinner();
                              const endingTimeStamp = await raffle.getLatestTimestamp();
                              const winnerEndingBalance = await signer.getBalance();

                              await expect(raffle.getPlayer()).to.be.reverted;
                              assert.equal(recentWinner.toString(), deployer);
                              assert.equal(raffleState, 0);
                              assert.equal(
                                  winnerEndingBalance.toString(),
                                  winnerStartingBalance.add(entranceFee).toString(),
                              );
                              assert(endingTimeStamp > startingTimeStamp);
                              resolve();
                          } catch (error) {
                              console.log(error);
                              reject(e);
                          }
                      });
                  });
                  //entering the raffle
                  console.log("about to enter raffle");
                  await raffle.enterRaffle({ value: entranceFee });
                  console.log("raffle entered");
                  const winnerStartingBalance = await signer.getBalance();
              });
          });
      });
