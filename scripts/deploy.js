const { ethers, network } = require("hardhat");
const fs = require("fs");

async function main() {
  console.log("START:", network.name);

  const [deployer, artist, treasury] = await ethers.getSigners();
  console.log("Deployer:", deployer.address);
  console.log("Artist  :", artist.address);
  console.log("Treasury:", treasury.address);

  // 1) mUSDC
  const USDC = await ethers.getContractFactory("MockUSDC");
  console.log("Deploying MockUSDC…");
  const usdc = await USDC.deploy();
  await usdc.waitForDeployment();
  console.log("MockUSDC:", await usdc.getAddress());

  // 2) Artist token
  const Token = await ethers.getContractFactory("ArtistToken");
  console.log("Deploying ArtistToken…");
  const token = await Token.deploy("Weasel Demo Artist", "WEAZ");
  await token.waitForDeployment();
  console.log("ArtistToken:", await token.getAddress());

  // 3) Vesting vault
  const now = Math.floor(Date.now()/1000);
  const cliff = 60*60*24*30;
  const duration = 60*60*24*180;
  const Vault = await ethers.getContractFactory("VestingVault");
  console.log("Deploying VestingVault…");
  const vault = await Vault.deploy(await token.getAddress(), artist.address, now + cliff, duration);
  await vault.waitForDeployment();
  console.log("VestingVault:", await vault.getAddress());

  console.log("Transferring 400k to vault…");
  await (await token.transfer(await vault.getAddress(), ethers.parseEther("400000"))).wait();
  console.log("Vault funded.");

  // 4) IPO manager
  const priceMicroUSDC = 50_000; // $0.05
  const IPO = await ethers.getContractFactory("IPOManager");
  console.log("Deploying IPOManager…");
  const ipo = await IPO.deploy(await token.getAddress(), await usdc.getAddress(), treasury.address, priceMicroUSDC);
  await ipo.waitForDeployment();
  console.log("IPOManager:", await ipo.getAddress());

  console.log("Transferring 600k to IPO…");
  await (await token.transfer(await ipo.getAddress(), ethers.parseEther("600000"))).wait();
  console.log("IPO funded.");

  // 5) Fake secondary market
  const Secondary = await ethers.getContractFactory("FakeSecondary");
  console.log("Deploying FakeSecondary…");
  const sec = await Secondary.deploy(await token.getAddress(), await usdc.getAddress(), 120_000);
  await sec.waitForDeployment();
  console.log("FakeSecondary:", await sec.getAddress());

  console.log("Minting demo USDC + seeding liquidity…");
  await (await usdc.faucet(1_000_000n * 1_000_000n)).wait(); // 1,000,000 mUSDC
  await (await token.approve(await sec.getAddress(), ethers.parseEther("50000"))).wait();
  await (await usdc.approve(await sec.getAddress(), 5_000_000n * 1_000_000n)).wait();
  await (await sec.depositLiquidity(ethers.parseEther("50000"), 5_000_000n * 1_000_000n)).wait();
  console.log("Liquidity seeded.");

  const addrs = {
    token: await token.getAddress(),
    usdc: await usdc.getAddress(),
    ipo: await ipo.getAddress(),
    vestingVault: await vault.getAddress(),
    fakeSecondary: await sec.getAddress(),
    artist: artist.address,
    treasury: treasury.address
  };
  fs.writeFileSync("addresses.json", JSON.stringify(addrs, null, 2));
  console.log("WROTE addresses.json");
  console.log("DONE.");
}

main().catch((e) => { console.error("DEPLOY ERROR:", e); process.exit(1); });
