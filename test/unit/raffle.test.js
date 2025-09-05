const { network, getNamedAccounts, deployments, ethers } = require("hardhat");
const { developmentChains, networkConfig } = require("../../helper-hardhat-config");
const { assert, expect } = require("chai");

!developmentChains.includes(network.name)
    ? describe.skip
    : describe("Raffle Unit Test", function () {
          let raffle, vrfCoordinatorV2Mock, entranceFee, interval;
          const chainId = network.config.chainId;

          beforeEach(async function () {
              deployer = (await getNamedAccounts()).deployer;
              await deployments.fixture(["all"]);

              const raffleDeployment = await deployments.get("Raffle");
              const vrfCoordinatorV2MockDeployment = await deployments.get("VRFCoordinatorV2Mock");
              const signer = await ethers.getSigner(deployer);
              raffle = await ethers.getContractAt("Raffle", raffleDeployment.address, signer);
              vrfCoordinatorV2Mock = await ethers.getContractAt(
                  "VRFCoordinatorV2Mock",
                  vrfCoordinatorV2MockDeployment.address,
                  signer,
              );
              entranceFee = await raffle.getEntranceFee();
              interval = await raffle.getInterval();
          });
          describe("constructor", function () {
              it("initializes the raffle correctly", async function () {
                  const raffleState = await raffle.getRaffleState();
                  const callbackGasLimit = await raffle.getCallbackGasLimit();
                  //   timestamp
                  const blockNum = await ethers.provider.getBlockNumber();
                  const block = await ethers.provider.getBlock(blockNum);
                  const currentTimestamp = block.timestamp;

                  const contractTimestamp = await raffle.getLatestTimestamp();
                  const gasLane = await raffle.getGasLane();
                  const entranceFee = await raffle.getEntranceFee();
                  //   const subscriptionId = await raffle.getSubscriptionId();

                  assert.equal(raffleState.toString(), "0");
                  assert.equal(interval.toString(), networkConfig[chainId]["Interval"]);
                  assert.equal(entranceFee.toString(), networkConfig[chainId]["entranceFee"]);
                  //   compare timestamp
                  assert.equal(contractTimestamp.toString(), currentTimestamp.toString());

                  assert.equal(gasLane.toString(), networkConfig[chainId]["gasLane"]);
                  assert.equal(
                      callbackGasLimit.toString(),
                      networkConfig[chainId]["callbackGasLimit"],
                  );
              });
          });
          describe("enter Raffle", function () {
              it("doesnt allow enterance when raffle is calculating ", async function () {
                  await raffle.enterRaffle({ value: entranceFee });
                  await network.provider.send("evm_increaseTime", [interval.toNumber() + 1]);
                  await network.provider.send("evm_mine", []);
                  await raffle.performUpkeep([]);
                  await expect(raffle.enterRaffle({ value: entranceFee })).to.be.revertedWith(
                      "Raffle_NotOpen",
                  );
              });
              it("reverts if not enough ETH is sent ", async function () {
                  await expect(raffle.enterRaffle()).to.be.revertedWith(
                      "Raffle__NotEnoughETHEntered",
                  );
              });
              it("add players if enough ETH is sent ", async function () {
                  await raffle.enterRaffle({ value: entranceFee });
                  const player = await raffle.getPlayer(0);
                  assert.equal(player, deployer);
              });
              it("emites event on enter", async function () {
                  await expect(raffle.enterRaffle({ value: entranceFee }))
                      .to.emit(raffle, "RaffleEnter")
                      .withArgs(deployer);
              });
          });
          describe("checkUpKeeper", function () {
              it("it returns false if balance is low", async function () {
                  await network.provider.send("evm_increaseTime", [interval.toNumber() + 1]);
                  await network.provider.send("evm_mine", []);
                  const [upKeepNeeded] = await raffle.callStatic.checkUpkeep([]);
                  assert(!upKeepNeeded);
              });
              it("return false if raffle is not open", async function () {
                  await raffle.enterRaffle({ value: entranceFee });
                  await network.provider.send("evm_increaseTime", [interval.toNumber() + 1]);
                  await network.provider.send("evm_mine", []);
                  await raffle.performUpkeep([]);
                  const raffleState = await raffle.getRaffleState();
                  const [upKeepNeeded] = await raffle.callStatic.checkUpkeep([]);
                  assert.equal(upKeepNeeded, false);
                  assert.equal(raffleState, "1");
              });
              it("return false if time has not passed ", async function () {
                  await raffle.enterRaffle({ value: entranceFee });
                  await network.provider.send("evm_increaseTime", [interval.toNumber() - 1]);
                  await network.provider.send("evm_mine", []);
                  await raffle.performUpkeep([]);
                  const [upKeepNeeded] = await raffle.callStatic.checkUpkeep([]);
                  assert(!upKeepNeeded);
              });
              it("return true if time has passed , has player,eth and is open", async function () {
                  await raffle.enterRaffle({ value: entranceFee });
                  await network.provider.send("evm_increaseTime", [interval.toNumber() + 1]);
                  await network.provider.send("evm_mine", []);
                  const [upKeepNeeded] = await raffle.callStatic.checkUpkeep([]);
                  assert(upKeepNeeded);
              });
          });
          describe("performUpKeep", function () {
              it("should only run if upkeepNeeded is true", async function () {
                  await raffle.enterRaffle({ value: entranceFee });
                  await network.provider.send("evm_increaseTime", [interval.toNumber() + 1]);
                  await network.provider.send("evm_mine", []);
                  const tx = await raffle.performUpkeep([]);
                  assert(tx);
              });
              it("revert if upkeepNeeded is false", async function () {
                  await expect(raffle.performUpkeep([])).to.be.revertedWith(
                      "Raffle__UpKeepNotNeeded",
                  );
              });
              it("raffle state get change, emits an event and calls the vrfCoordinator", async function () {
                  await raffle.enterRaffle({ value: entranceFee });
                  await network.provider.send("evm_increaseTime", [interval.toNumber() + 1]);
                  await network.provider.send("evm_mine", []);
                  const tx = await raffle.performUpkeep([]);
                  const txReceipt = await tx.wait(1);
                  const requestId = await txReceipt.events[1].args.requestId;
                  console.log(requestId);
                  const raffleState = await raffle.getRaffleState();
                  assert(requestId.toNumber() > 0);
                  assert(raffleState.toString() == "1");
              });
          });

          describe("fulfillRandomWords", function () {
              beforeEach(async () => {
                  await raffle.enterRaffle({ value: entranceFee });
                  await network.provider.send("evm_increaseTime", [interval.toNumber() + 1]);
                  await network.provider.send("evm_mine", []);
              });
              it("can only be called after performUpKeep", async function () {
                  await expect(
                      vrfCoordinatorV2Mock.fulfillRandomWords(0, raffle.address),
                  ).to.be.revertedWith("InvalidRequest");
              });
              it("picks a winner, resets the lottery, and sends money", async function () {
                  const additionalEntrance = 3;
                  const startingAccountIndex = 1;
                  const accounts = await ethers.getSigners();

                  // add extra players
                  for (
                      let i = startingAccountIndex;
                      i < startingAccountIndex + additionalEntrance;
                      i++
                  ) {
                      const accountConnectedRaffle = raffle.connect(accounts[i]);
                      await accountConnectedRaffle.enterRaffle({ value: entranceFee });
                  }

                  const startingTimeStamp = await raffle.getLatestTimestamp();

                  await new Promise(async (resolve, reject) => {
                      raffle.once("WinnerPicked", async () => {
                          console.log(" WinnerPicked event found");
                          try {
                              const raffleState = await raffle.getRaffleState();
                              const recentWinner = await raffle.getRecentWinner();
                              const endingTimeStamp = await raffle.getLatestTimestamp();
                              const numPlayers = await raffle.getNumPlayers();
                              const winnerEndingBalance = await accounts[1].getBalance();

                              //   console.log("Recent Winner:", recentWinner);
                              //   console.log(
                              //       "Expected Candidates:",
                              //       accounts.slice(0, 4).map((a) => a.address),
                              //   );

                              assert.equal(numPlayers.toString(), "0");
                              assert.equal(raffleState.toString(), "0");
                              assert(endingTimeStamp > startingTimeStamp);
                              assert.equal(
                                  winnerEndingBalance.toString(),
                                  winnerStartingBalance
                                      .add(entranceFee.mul(additionalEntrance).add(entranceFee))
                                      .toString(),
                              );
                          } catch (error) {
                              reject(error);
                          }
                          resolve();
                      });

                      // Perform upkeep (emits RequestedRaffleWinner)
                      const tx = await raffle.performUpkeep("0x");
                      const txReceipt = await tx.wait(1);
                      console.log(txReceipt.events.map((e, i) => [i, e.event]));

                      const requestedEvent = txReceipt.events.find(
                          (e) => e.event === "RequestedRaffleWinner",
                      );
                      if (!requestedEvent)
                          return reject(new Error("RequestedRaffleWinner not found"));

                      const requestId = requestedEvent.args.requestId;
                      const winnerStartingBalance = await accounts[1].getBalance();

                      // 3️⃣ Fulfill randomness → triggers WinnerPicked
                      await vrfCoordinatorV2Mock.fulfillRandomWords(requestId, raffle.address);
                  });
              });
          });
      });
