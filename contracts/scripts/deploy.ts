import { ethers, artifacts, network } from "hardhat";
import * as fs from "fs";
import * as path from "path";

async function main() {
  const [admin, beekeeper, inspector, distributor] = await ethers.getSigners();

  console.log(`Deploying HoneyChain on network: ${network.name}`);
  console.log(`Admin / Deployer: ${admin.address}`);

  const HoneyChainFactory = await ethers.getContractFactory("HoneyChain");
  const honeyChain = await HoneyChainFactory.deploy(admin.address);
  await honeyChain.waitForDeployment();

  const contractAddress = await honeyChain.getAddress();
  console.log(`HoneyChain deployed to: ${contractAddress}`);

  // Assign default operational roles to deterministic Hardhat test accounts
  const BEEKEEPER_ROLE = await honeyChain.BEEKEEPER_ROLE();
  const INSPECTOR_ROLE = await honeyChain.INSPECTOR_ROLE();
  const DISTRIBUTOR_ROLE = await honeyChain.DISTRIBUTOR_ROLE();

  await (await honeyChain.assignRole(BEEKEEPER_ROLE, beekeeper.address)).wait();
  await (await honeyChain.assignRole(INSPECTOR_ROLE, inspector.address)).wait();
  await (await honeyChain.assignRole(DISTRIBUTOR_ROLE, distributor.address)).wait();

  console.log("Assigned roles:");
  console.log(`  BEEKEEPER_ROLE   -> ${beekeeper.address}`);
  console.log(`  INSPECTOR_ROLE   -> ${inspector.address}`);
  console.log(`  DISTRIBUTOR_ROLE -> ${distributor.address}`);

  // Export ABI and contract deployment configuration directly to /frontend/src/contracts/
  const frontendContractsDir = path.resolve(__dirname, "../../frontend/src/contracts");
  fs.mkdirSync(frontendContractsDir, { recursive: true });

  const artifact = await artifacts.readArtifact("HoneyChain");

  const contractExport = {
    contractName: "HoneyChain",
    address: contractAddress,
    chainId: Number((await ethers.provider.getNetwork()).chainId),
    network: network.name,
    deployedAt: new Date().toISOString(),
    roles: {
      ADMIN: admin.address,
      BEEKEEPER: beekeeper.address,
      INSPECTOR: inspector.address,
      DISTRIBUTOR: distributor.address,
    },
    abi: artifact.abi,
  };

  fs.writeFileSync(
    path.join(frontendContractsDir, "HoneyChain.json"),
    JSON.stringify(contractExport, null, 2)
  );

  const addressConfig = {
    HoneyChain: contractAddress,
    chainId: contractExport.chainId,
    network: network.name,
    roles: contractExport.roles,
  };

  fs.writeFileSync(
    path.join(frontendContractsDir, "contract-config.json"),
    JSON.stringify(addressConfig, null, 2)
  );

  console.log(`Exported ABI & address to ${frontendContractsDir}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
