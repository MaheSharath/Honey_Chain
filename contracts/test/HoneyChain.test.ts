import { expect } from "chai";
import { ethers } from "hardhat";
import { HoneyChain } from "../typechain-types";

describe("HoneyChain", function () {
  async function deployHoneyChainFixture() {
    const [admin, beekeeper, inspector, distributor, outsider, secondBeekeeper] =
      await ethers.getSigners();

    const HoneyChainFactory = await ethers.getContractFactory("HoneyChain");
    const honeyChain = (await HoneyChainFactory.deploy(admin.address)) as HoneyChain;
    await honeyChain.waitForDeployment();

    const BEEKEEPER_ROLE = await honeyChain.BEEKEEPER_ROLE();
    const INSPECTOR_ROLE = await honeyChain.INSPECTOR_ROLE();
    const DISTRIBUTOR_ROLE = await honeyChain.DISTRIBUTOR_ROLE();
    const DEFAULT_ADMIN_ROLE = await honeyChain.DEFAULT_ADMIN_ROLE();

    await honeyChain.assignRole(BEEKEEPER_ROLE, beekeeper.address);
    await honeyChain.assignRole(INSPECTOR_ROLE, inspector.address);
    await honeyChain.assignRole(DISTRIBUTOR_ROLE, distributor.address);

    return {
      honeyChain,
      admin,
      beekeeper,
      inspector,
      distributor,
      outsider,
      secondBeekeeper,
      BEEKEEPER_ROLE,
      INSPECTOR_ROLE,
      DISTRIBUTOR_ROLE,
      DEFAULT_ADMIN_ROLE,
    };
  }

  describe("Role-Based Access Control (RBAC)", function () {
    it("grants DEFAULT_ADMIN_ROLE to deployer and assigns operational roles", async function () {
      const {
        honeyChain,
        admin,
        beekeeper,
        inspector,
        distributor,
        BEEKEEPER_ROLE,
        INSPECTOR_ROLE,
        DISTRIBUTOR_ROLE,
        DEFAULT_ADMIN_ROLE,
      } = await deployHoneyChainFixture();

      expect(await honeyChain.hasRole(DEFAULT_ADMIN_ROLE, admin.address)).to.equal(true);
      expect(await honeyChain.hasRole(BEEKEEPER_ROLE, beekeeper.address)).to.equal(true);
      expect(await honeyChain.hasRole(INSPECTOR_ROLE, inspector.address)).to.equal(true);
      expect(await honeyChain.hasRole(DISTRIBUTOR_ROLE, distributor.address)).to.equal(true);
    });

    it("rejects role assignment from non-admin accounts and rejects invalid roles", async function () {
      const { honeyChain, outsider, BEEKEEPER_ROLE } = await deployHoneyChainFixture();

      await expect(
        honeyChain.connect(outsider).assignRole(BEEKEEPER_ROLE, outsider.address)
      ).to.be.revertedWithCustomError(honeyChain, "AccessControlUnauthorizedAccount");

      const fakeRole = ethers.keccak256(ethers.toUtf8Bytes("FAKE_ROLE"));
      await expect(
        honeyChain.assignRole(fakeRole, outsider.address)
      ).to.be.revertedWithCustomError(honeyChain, "InvalidRole");
    });

    it("blocks unauthorized accounts from calling role-gated functions", async function () {
      const { honeyChain, beekeeper, inspector, distributor, outsider } =
        await deployHoneyChainFixture();

      await expect(
        honeyChain.connect(outsider).registerHive("HIVE-01", "Coorg Valley", "Active", "Healthy")
      ).to.be.revertedWithCustomError(honeyChain, "AccessControlUnauthorizedAccount");

      await expect(
        honeyChain.connect(inspector).registerHive("HIVE-01", "Coorg Valley", "Active", "Healthy")
      ).to.be.revertedWithCustomError(honeyChain, "AccessControlUnauthorizedAccount");

      await honeyChain
        .connect(beekeeper)
        .registerHive("HIVE-01", "Coorg Valley", "Healthy Queen", "Strong brood");

      await honeyChain
        .connect(beekeeper)
        .createHoneyBatch("BATCH-001", "HIVE-01", "Wildflower", 1733961600, 45, "sha256:abc123");

      await expect(
        honeyChain.connect(beekeeper).submitQualityReport("BATCH-001", 1720, 1400, true, "cert:1")
      ).to.be.revertedWithCustomError(honeyChain, "AccessControlUnauthorizedAccount");

      await expect(
        honeyChain.connect(distributor).submitQualityReport("BATCH-001", 1720, 1400, true, "cert:1")
      ).to.be.revertedWithCustomError(honeyChain, "AccessControlUnauthorizedAccount");

      await expect(
        honeyChain
          .connect(beekeeper)
          .recordSupplyChainStep("BATCH-001", 2, "Bottling Plant", "Filtered")
      ).to.be.revertedWithCustomError(honeyChain, "AccessControlUnauthorizedAccount");
    });
  });

  describe("Hive Registration & Telemetry", function () {
    it("registers a hive, prevents duplicates, and records telemetry updates", async function () {
      const { honeyChain, beekeeper } = await deployHoneyChainFixture();

      await expect(
        honeyChain
          .connect(beekeeper)
          .registerHive("HIVE-ALPHA", "Nilgiri Hills Apiary", "Laying Queen", "Optimal brood pattern")
      ).to.emit(honeyChain, "HiveRegistered");

      await expect(
        honeyChain
          .connect(beekeeper)
          .registerHive("HIVE-ALPHA", "Nilgiri Hills Apiary", "Laying Queen", "Duplicate")
      ).to.be.revertedWithCustomError(honeyChain, "HiveAlreadyExists");

      await expect(
        honeyChain
          .connect(beekeeper)
          .logHiveTelemetry("HIVE-ALPHA", "Laying Queen", "Peak foraging", 3450, 5800, 4280, 92)
      ).to.emit(honeyChain, "HiveTelemetryLogged");

      const hive = await honeyChain.getHive("HIVE-ALPHA");
      expect(hive.apiaryLocation).to.equal("Nilgiri Hills Apiary");
      expect(hive.healthNotes).to.equal("Peak foraging");

      const history = await honeyChain.getHiveTelemetryHistory("HIVE-ALPHA");
      expect(history.length).to.equal(1);
      expect(history[0].temperatureC_x100).to.equal(3450);
      expect(history[0].weightKg_x100).to.equal(4280);
      expect(history[0].activityIndex).to.equal(92);
    });

    it("prevents a different beekeeper from modifying another beekeeper's hive", async function () {
      const { honeyChain, beekeeper, secondBeekeeper, BEEKEEPER_ROLE } =
        await deployHoneyChainFixture();

      await honeyChain.assignRole(BEEKEEPER_ROLE, secondBeekeeper.address);
      await honeyChain
        .connect(beekeeper)
        .registerHive("HIVE-01", "Coorg", "Active", "Healthy");

      await expect(
        honeyChain
          .connect(secondBeekeeper)
          .logHiveTelemetry("HIVE-01", "Active", "Tamper", 3400, 6000, 3000, 80)
      ).to.be.revertedWithCustomError(honeyChain, "UnauthorizedHiveOperator");
    });
  });

  describe("Honey Batch Lifecycle & Tamper Resistance", function () {
    it("executes full farm-to-retail lifecycle and returns complete provenance via getBatchFullHistory", async function () {
      const { honeyChain, beekeeper, inspector, distributor } =
        await deployHoneyChainFixture();

      await honeyChain
        .connect(beekeeper)
        .registerHive("HIVE-01", "Western Ghats Apiary", "Vigorous Queen", "No mites detected");

      await expect(
        honeyChain
          .connect(beekeeper)
          .createHoneyBatch(
            "HC-2026-001",
            "HIVE-01",
            "Eucalyptus",
            1733961600,
            65,
            "0x9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08"
          )
      ).to.emit(honeyChain, "HoneyBatchCreated");

      // Cannot advance to processing before lab testing
      await expect(
        honeyChain
          .connect(distributor)
          .recordSupplyChainStep("HC-2026-001", 2, "Facility A", "Skipping lab")
      ).to.be.revertedWithCustomError(honeyChain, "BatchNotLabTested");

      // Lab certification passes (17.80% moisture, 12.40 mg/kg HMF)
      await expect(
        honeyChain
          .connect(inspector)
          .submitQualityReport(
            "HC-2026-001",
            1780,
            1240,
            true,
            "sha256:cert-clean-001"
          )
      ).to.emit(honeyChain, "QualityReportSubmitted");

      // Cannot overwrite quality report once submitted
      await expect(
        honeyChain
          .connect(inspector)
          .submitQualityReport("HC-2026-001", 1800, 1500, true, "sha256:overwrite")
      ).to.be.revertedWithCustomError(honeyChain, "QualityReportAlreadySubmitted");

      // Distributor progresses stages sequentially
      await expect(
        honeyChain
          .connect(distributor)
          .recordSupplyChainStep(
            "HC-2026-001",
            2, // FiltrationAndBottling
            "Mysuru Micro-Filtration Facility",
            "Cold filtered at 35C, bottled in 500g glass jars"
          )
      ).to.emit(honeyChain, "SupplyChainStepRecorded");

      // Cannot move backwards or repeat same stage
      await expect(
        honeyChain
          .connect(distributor)
          .recordSupplyChainStep("HC-2026-001", 2, "Facility", "Repeat stage")
      ).to.be.revertedWithCustomError(honeyChain, "InvalidStageTransition");

      await honeyChain
        .connect(distributor)
        .recordSupplyChainStep(
          "HC-2026-001",
          3, // Packaged
          "Mysuru Packaging Hub",
          "Tamper-evident QR seals applied"
        );

      await honeyChain
        .connect(distributor)
        .recordSupplyChainStep(
          "HC-2026-001",
          5, // RetailDispatched
          "Bengaluru Organic Mart",
          "Refrigerated van 18C transit"
        );

      const [batch, hive, report, hasReport, events] =
        await honeyChain.getBatchFullHistory("HC-2026-001");

      expect(batch.batchId).to.equal("HC-2026-001");
      expect(batch.floralSource).to.equal("Eucalyptus");
      expect(batch.quantityKg).to.equal(65);
      expect(batch.currentStage).to.equal(5); // RetailDispatched
      expect(batch.isAdulterationFlagged).to.equal(false);

      expect(hive.hiveId).to.equal("HIVE-01");
      expect(hive.apiaryLocation).to.equal("Western Ghats Apiary");

      expect(hasReport).to.equal(true);
      expect(report.moistureContent).to.equal(1780);
      expect(report.hmfLevel).to.equal(1240);
      expect(report.purityVerified).to.equal(true);

      expect(events.length).to.equal(5);
      expect(events[0].role).to.equal("BEEKEEPER");
      expect(events[1].role).to.equal("QUALITY_INSPECTOR");
      expect(events[4].role).to.equal("PROCESSOR_DISTRIBUTOR");
      expect(events[4].location).to.equal("Bengaluru Organic Mart");
    });

    it("auto-flags adulteration if moisture > 20% or HMF > 40 mg/kg and blocks distribution", async function () {
      const { honeyChain, beekeeper, inspector, distributor } =
        await deployHoneyChainFixture();

      await honeyChain
        .connect(beekeeper)
        .registerHive("HIVE-02", "Sundarbans Reserve", "Active", "Normal");

      await honeyChain
        .connect(beekeeper)
        .createHoneyBatch("HC-BAD-01", "HIVE-02", "Mangrove", 1733961600, 30, "sha256:bad01");

      // Even if inspector passes purityVerified=true, on-chain rule catches moisture 22.50% (2250)
      await expect(
        honeyChain
          .connect(inspector)
          .submitQualityReport("HC-BAD-01", 2250, 1500, true, "sha256:cert-bad01")
      ).to.emit(honeyChain, "BatchFlaggedForAdulteration");

      const [batch, , report] = await honeyChain.getBatchFullHistory("HC-BAD-01");
      expect(batch.isAdulterationFlagged).to.equal(true);
      expect(report.purityVerified).to.equal(false);

      await expect(
        honeyChain
          .connect(distributor)
          .recordSupplyChainStep("HC-BAD-01", 2, "Warehouse", "Attempted bypass")
      ).to.be.revertedWithCustomError(honeyChain, "BatchIsFlagged");

      // Test HMF > 40 mg/kg (4500 = 45.00 mg/kg)
      await honeyChain
        .connect(beekeeper)
        .createHoneyBatch("HC-BAD-02", "HIVE-02", "Wildflower", 1733961600, 20, "sha256:bad02");

      await expect(
        honeyChain
          .connect(inspector)
          .submitQualityReport("HC-BAD-02", 1800, 4500, true, "sha256:cert-bad02")
      ).to.emit(honeyChain, "BatchFlaggedForAdulteration");

      const [batch2] = await honeyChain.getBatchFullHistory("HC-BAD-02");
      expect(batch2.isAdulterationFlagged).to.equal(true);
    });

    it("rejects duplicate batchIds, zero quantities, and queries for missing batches", async function () {
      const { honeyChain, beekeeper } = await deployHoneyChainFixture();

      await honeyChain
        .connect(beekeeper)
        .registerHive("HIVE-03", "Himalayan Foothills", "Active", "Healthy");

      await expect(
        honeyChain
          .connect(beekeeper)
          .createHoneyBatch("HC-ZERO", "HIVE-03", "Acacia", 1733961600, 0, "sha256:zero")
      ).to.be.revertedWithCustomError(honeyChain, "InvalidQuantity");

      await honeyChain
        .connect(beekeeper)
        .createHoneyBatch("HC-UNIQ", "HIVE-03", "Acacia", 1733961600, 50, "sha256:uniq");

      await expect(
        honeyChain
          .connect(beekeeper)
          .createHoneyBatch("HC-UNIQ", "HIVE-03", "Acacia", 1733961600, 50, "sha256:uniq2")
      ).to.be.revertedWithCustomError(honeyChain, "BatchAlreadyExists");

      await expect(
        honeyChain.getBatchFullHistory("NON-EXISTENT")
      ).to.be.revertedWithCustomError(honeyChain, "BatchNotFound");
    });
  });
});
