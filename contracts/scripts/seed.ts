import { ethers } from "hardhat";
import * as fs from "fs";
import * as path from "path";
import * as crypto from "crypto";

function sortKeysRecursively(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortKeysRecursively);
  }
  if (value !== null && typeof value === "object") {
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      sorted[key] = sortKeysRecursively((value as Record<string, unknown>)[key]);
    }
    return sorted;
  }
  return value;
}

function computeSha256Hash(payload: unknown): string {
  const canonical = JSON.stringify(sortKeysRecursively(payload));
  const digest = crypto.createHash("sha256").update(canonical).digest("hex");
  return `0x${digest}`;
}

function evaluateAnomalies(params: {
  temperatureC: number;
  humidityPct: number;
  weightKg: number;
  activityIndex: number;
  previousWeightKg?: number;
}) {
  const alerts: string[] = [];
  if (params.temperatureC < 32 || params.temperatureC > 36.5) {
    alerts.push(
      `Brood nest thermal stress (${params.temperatureC.toFixed(1)}°C outside 32.0–36.5°C optimal range)`
    );
  }
  if (params.humidityPct > 75) {
    alerts.push(
      `Elevated hive humidity (${params.humidityPct.toFixed(1)}% > 75% fermentation/fungal threshold)`
    );
  }
  if (params.activityIndex < 45) {
    alerts.push(
      `Low bee foraging activity (${params.activityIndex}/100 — inspect for colony stress or mites)`
    );
  }
  if (
    typeof params.previousWeightKg === "number" &&
    params.previousWeightKg - params.weightKg >= 4
  ) {
    alerts.push(
      `Sudden weight drop (-${(params.previousWeightKg - params.weightKg).toFixed(1)} kg — possible swarm or robbing)`
    );
  }
  return { anomalyDetected: alerts.length > 0, anomalyAlerts: alerts };
}

async function main() {
  const contractJsonPath = path.resolve(
    __dirname,
    "../../frontend/src/contracts/HoneyChain.json"
  );
  if (!fs.existsSync(contractJsonPath)) {
    throw new Error(
      "HoneyChain.json not found. Run deploy script first: npm run deploy:local"
    );
  }

  const contractExport = JSON.parse(fs.readFileSync(contractJsonPath, "utf-8"));
  const contractAddress: string = contractExport.address;

  const code = await ethers.provider.getCode(contractAddress);
  if (code === "0x" || code.length <= 2) {
    throw new Error(
      `No contract deployed at ${contractAddress}. Start Hardhat node and run deploy:local first.`
    );
  }

  const [, beekeeper, inspector, distributor] = await ethers.getSigners();
  const honeyChain = await ethers.getContractAt("HoneyChain", contractAddress);

  console.log(`Seeding HoneyChain at ${contractAddress}...`);

  const db: {
    telemetry: Record<string, unknown[]>;
    batchMetadata: Record<string, unknown>;
    labCertificates: Record<string, unknown>;
    supplyEvents: Record<string, unknown[]>;
  } = {
    telemetry: {},
    batchMetadata: {},
    labCertificates: {},
    supplyEvents: {},
  };

  // ---------------------------------------------------------------------------
  // 1. Seed 3 Realistic Apiaries & 5 Registered Hives + Multi-Point Telemetry
  // ---------------------------------------------------------------------------
  const hivesSeed = [
    {
      hiveId: "HIVE-WG-01",
      apiaryLocation: "Western Ghats Reserve Apiary, Coorg",
      queenStatus: "Healthy Laying Queen",
      healthNotes: "Dense capped brood comb, strong wildflower foraging",
      readings: [
        { temp: 34.1, hum: 59, wt: 38.4, act: 88, notes: "Morning nectar flow", offsetHours: 72 },
        { temp: 34.4, hum: 57, wt: 40.9, act: 91, notes: "Pollen baskets full", offsetHours: 48 },
        { temp: 34.6, hum: 56, wt: 43.2, act: 94, notes: "Peak wildflower supering", offsetHours: 24 },
      ],
    },
    {
      hiveId: "HIVE-WG-02",
      apiaryLocation: "Western Ghats Reserve Apiary, Coorg",
      queenStatus: "Healthy Laying Queen",
      healthNotes: "High humidity monsoon edge; monitor moisture capping",
      readings: [
        { temp: 33.8, hum: 72, wt: 36.2, act: 79, notes: "Overcast foraging", offsetHours: 48 },
        { temp: 33.2, hum: 79, wt: 39.5, act: 74, notes: "Post-rain elevated humidity", offsetHours: 18 },
      ],
    },
    {
      hiveId: "HIVE-NL-01",
      apiaryLocation: "Nilgiri Highland Apiary, Ooty",
      queenStatus: "Vigorous Brood",
      healthNotes: "Eucalyptus canopy bloom; zero mite drop",
      readings: [
        { temp: 34.3, hum: 54, wt: 41.0, act: 89, notes: "Strong eucalyptus intake", offsetHours: 48 },
        { temp: 34.7, hum: 55, wt: 44.1, act: 93, notes: "Super 88% capped", offsetHours: 12 },
      ],
    },
    {
      hiveId: "HIVE-NL-02",
      apiaryLocation: "Nilgiri Highland Apiary, Ooty",
      queenStatus: "New Mated Queen",
      healthNotes: "Colony expanding steadily",
      readings: [
        { temp: 34.0, hum: 58, wt: 31.8, act: 83, notes: "Steady brood expansion", offsetHours: 24 },
      ],
    },
    {
      hiveId: "HIVE-KF-01",
      apiaryLocation: "Kumaon Himalayan Foothills Apiary",
      queenStatus: "Healthy Laying Queen",
      healthNotes: "High-altitude acacia blossom season",
      readings: [
        { temp: 34.2, hum: 52, wt: 35.6, act: 87, notes: "Acacia nectar surge", offsetHours: 36 },
        { temp: 34.5, hum: 51, wt: 39.2, act: 91, notes: "Ready for cold extraction", offsetHours: 6 },
      ],
    },
  ];

  const existingHiveIds: string[] = await honeyChain.getAllHiveIds();

  for (const h of hivesSeed) {
    if (!existingHiveIds.includes(h.hiveId)) {
      await (
        await honeyChain
          .connect(beekeeper)
          .registerHive(h.hiveId, h.apiaryLocation, h.queenStatus, h.healthNotes)
      ).wait();
      console.log(`  Registered hive ${h.hiveId} (${h.apiaryLocation})`);
    }

    db.telemetry[h.hiveId] = [];
    let prevWeight: number | undefined;

    for (let i = 0; i < h.readings.length; i++) {
      const r = h.readings[i];
      const tsIso = new Date(Date.now() - r.offsetHours * 3600 * 1000).toISOString();
      const snapshotPayload = {
        hiveId: h.hiveId,
        temperatureC: Number(r.temp.toFixed(2)),
        humidityPct: Number(r.hum.toFixed(2)),
        weightKg: Number(r.wt.toFixed(2)),
        activityIndex: r.act,
        queenStatus: h.queenStatus,
        healthNotes: r.notes,
        timestamp: tsIso,
      };
      const snapshotHash = computeSha256Hash(snapshotPayload);
      const { anomalyDetected, anomalyAlerts } = evaluateAnomalies({
        temperatureC: r.temp,
        humidityPct: r.hum,
        weightKg: r.wt,
        activityIndex: r.act,
        previousWeightKg: prevWeight,
      });
      prevWeight = r.wt;

      const tx = await honeyChain
        .connect(beekeeper)
        .logHiveTelemetry(
          h.hiveId,
          h.queenStatus,
          `${r.notes} | snapshot:${snapshotHash}`,
          Math.round(r.temp * 100),
          Math.round(r.hum * 100),
          Math.round(r.wt * 100),
          r.act
        );
      const receipt = await tx.wait();

      db.telemetry[h.hiveId].push({
        id: `${h.hiveId}-${Date.now()}-${i}`,
        ...snapshotPayload,
        anomalyDetected,
        anomalyAlerts,
        snapshotHash,
        txHash: receipt?.hash,
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 2. Seed 4 Honey Batches Across Complete Lifecycle Stages
  // ---------------------------------------------------------------------------
  const batchesSeed = [
    {
      batchId: "HC-2026-101",
      hiveId: "HIVE-WG-01",
      apiaryLocation: "Western Ghats Reserve Apiary, Coorg",
      floralSource: "Wildflower",
      harvestDateIso: "2026-12-05",
      quantityKg: 65,
      beekeeperNotes: "Cold-extracted raw unpasteurized harvest, >90% capped comb",
      snapshot: {
        queenStatus: "Healthy Laying Queen",
        temperatureC: 34.6,
        humidityPct: 56,
        weightKg: 43.2,
        activityIndex: 94,
      },
      labReport: {
        moisturePct: 17.4,
        hmfMgKg: 12.8,
        pollenOriginMatch: true,
        antibioticFree: true,
        purityVerified: true,
        labName: "Apiculture Purity & Melissopalynology Lab",
        inspectorNotes:
          "NMR sugar profile clean; Coorg wildflower pollen spectrum verified.",
      },
      custodySteps: [
        {
          stage: 2,
          stageLabel: "Filtration & Bottling",
          location: "Mysuru Cold-Filtration Plant (12.2958° N, 76.6394° E)",
          tempC: 21.0,
          notes: "200-micron stainless steel coarse filtration; bottled in glass jars",
        },
        {
          stage: 3,
          stageLabel: "Packaging & Labeling",
          location: "Bengaluru Packaging & Sealing Hub (12.9716° N, 77.5946° E)",
          tempC: 20.0,
          notes: "Tamper-evident cap seals and QR provenance tags applied",
        },
        {
          stage: 4,
          stageLabel: "Cold-Chain / Warehouse Storage",
          location: "Bengaluru Climate Warehouse (12.9716° N, 77.5946° E)",
          tempC: 18.5,
          notes: "Stored in dark climate-controlled bay",
        },
        {
          stage: 5,
          stageLabel: "Retail Dispatch",
          location: "Koramangala Organic Retail Mart (12.9352° N, 77.6245° E)",
          tempC: 18.0,
          notes: "Delivered via refrigerated van; shelf-ready",
        },
      ],
    },
    {
      batchId: "HC-2026-102",
      hiveId: "HIVE-NL-01",
      apiaryLocation: "Nilgiri Highland Apiary, Ooty",
      floralSource: "Eucalyptus",
      harvestDateIso: "2026-12-08",
      quantityKg: 48,
      beekeeperNotes: "Single-origin highland eucalyptus comb harvest",
      snapshot: {
        queenStatus: "Vigorous Brood",
        temperatureC: 34.7,
        humidityPct: 55,
        weightKg: 44.1,
        activityIndex: 93,
      },
      labReport: {
        moisturePct: 18.1,
        hmfMgKg: 16.4,
        pollenOriginMatch: true,
        antibioticFree: true,
        purityVerified: true,
        labName: "Nilgiri Botanical Testing Center",
        inspectorNotes:
          "Eucalyptus globulus pollen confirmed >68%; moisture & HMF compliant.",
      },
      custodySteps: [
        {
          stage: 2,
          stageLabel: "Filtration & Bottling",
          location: "Coimbatore Micro-Filtration Facility (11.0168° N, 76.9558° E)",
          tempC: 22.0,
          notes: "Unheated gravity settling and coarse mesh strain",
        },
        {
          stage: 4,
          stageLabel: "Cold-Chain / Warehouse Storage",
          location: "Coimbatore Climate Warehouse (11.0168° N, 76.9558° E)",
          tempC: 19.0,
          notes: "Awaiting final retail dispatch manifest",
        },
      ],
    },
    {
      batchId: "HC-2026-103",
      hiveId: "HIVE-KF-01",
      apiaryLocation: "Kumaon Himalayan Foothills Apiary",
      floralSource: "Acacia",
      harvestDateIso: "2026-12-11",
      quantityKg: 38,
      beekeeperNotes: "Light floral acacia harvest awaiting laboratory clearance",
      snapshot: {
        queenStatus: "Healthy Laying Queen",
        temperatureC: 34.5,
        humidityPct: 51,
        weightKg: 39.2,
        activityIndex: 91,
      },
      labReport: null,
      custodySteps: [],
    },
    {
      batchId: "HC-2026-104",
      hiveId: "HIVE-WG-02",
      apiaryLocation: "Western Ghats Reserve Apiary, Coorg",
      floralSource: "Mustard Blossom",
      harvestDateIso: "2026-12-09",
      quantityKg: 52,
      beekeeperNotes: "Late monsoon extraction batch flagged during intake QC",
      snapshot: {
        queenStatus: "Healthy Laying Queen",
        temperatureC: 33.2,
        humidityPct: 79,
        weightKg: 39.5,
        activityIndex: 74,
      },
      labReport: {
        moisturePct: 22.6,
        hmfMgKg: 47.5,
        pollenOriginMatch: false,
        antibioticFree: true,
        purityVerified: false,
        labName: "Apiculture Purity & Melissopalynology Lab",
        inspectorNotes:
          "REJECTED: Moisture >20% and HMF >40 mg/kg with foreign C4 sugar markers.",
      },
      custodySteps: [],
    },
  ];

  const existingBatchIds: string[] = await honeyChain.getAllBatchIds();

  for (const b of batchesSeed) {
    const metadataPayload = {
      batchId: b.batchId,
      hiveId: b.hiveId,
      floralSource: b.floralSource,
      harvestDateIso: b.harvestDateIso,
      quantityKg: b.quantityKg,
      apiaryLocation: b.apiaryLocation,
      beekeeperNotes: b.beekeeperNotes,
      hiveHealthSnapshot: b.snapshot,
    };
    const dataHash = computeSha256Hash(metadataPayload);
    let mintTxHash: string | undefined;

    if (!existingBatchIds.includes(b.batchId)) {
      const harvestUnix = Math.floor(new Date(b.harvestDateIso).getTime() / 1000);
      const tx = await honeyChain
        .connect(beekeeper)
        .createHoneyBatch(
          b.batchId,
          b.hiveId,
          b.floralSource,
          harvestUnix,
          b.quantityKg,
          dataHash
        );
      const receipt = await tx.wait();
      mintTxHash = receipt?.hash;
      console.log(`  Minted batch ${b.batchId} (${b.floralSource}, ${b.quantityKg} kg)`);
    }

    db.batchMetadata[b.batchId] = {
      batchId: b.batchId,
      payload: metadataPayload,
      dataHash,
      createdAt: new Date().toISOString(),
      txHash: mintTxHash,
    };

    if (b.labReport) {
      const certPayload = {
        batchId: b.batchId,
        moisturePct: Number(b.labReport.moisturePct.toFixed(2)),
        hmfMgKg: Number(b.labReport.hmfMgKg.toFixed(2)),
        pollenOriginMatch: b.labReport.pollenOriginMatch,
        antibioticFree: b.labReport.antibioticFree,
        purityVerified: b.labReport.purityVerified,
        labName: b.labReport.labName,
        inspectorNotes: b.labReport.inspectorNotes,
      };
      const certHash = computeSha256Hash(certPayload);

      const [, , , hasReport] = await honeyChain.getBatchFullHistory(b.batchId);
      let labTxHash: string | undefined;

      if (!hasReport) {
        const tx = await honeyChain
          .connect(inspector)
          .submitQualityReport(
            b.batchId,
            Math.round(b.labReport.moisturePct * 100),
            Math.round(b.labReport.hmfMgKg * 100),
            b.labReport.purityVerified,
            certHash
          );
        const receipt = await tx.wait();
        labTxHash = receipt?.hash;
        console.log(
          `  Certified batch ${b.batchId} -> purityVerified=${b.labReport.purityVerified}`
        );
      }

      db.labCertificates[b.batchId] = {
        ...certPayload,
        certHash,
        createdAt: new Date().toISOString(),
        txHash: labTxHash,
      };
    }

    db.supplyEvents[b.batchId] = [];
    for (const step of b.custodySteps) {
      const [batchState] = await honeyChain.getBatchFullHistory(b.batchId);
      let stepTxHash: string | undefined;

      if (Number(batchState.currentStage) < step.stage) {
        const enrichedNotes = `${step.notes} | Transit/Storage Temp: ${step.tempC.toFixed(1)}°C`;
        const tx = await honeyChain
          .connect(distributor)
          .recordSupplyChainStep(
            b.batchId,
            step.stage,
            step.location,
            enrichedNotes
          );
        const receipt = await tx.wait();
        stepTxHash = receipt?.hash;
        console.log(`  Logged stage ${step.stageLabel} for ${b.batchId}`);
      }

      db.supplyEvents[b.batchId].push({
        id: `${b.batchId}-step-${step.stage}`,
        batchId: b.batchId,
        stage: step.stage,
        stageLabel: step.stageLabel,
        facilityLocation: step.location,
        transitTempC: step.tempC,
        notes: step.notes,
        txHash: stepTxHash,
        timestamp: new Date().toISOString(),
      });
    }
  }

  const dbPath = path.resolve(__dirname, "../../frontend/data/honeychain-db.json");
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  fs.writeFileSync(dbPath, JSON.stringify(db, null, 2), "utf-8");
  console.log(`Synchronized off-chain store at ${dbPath}`);
  console.log("Seed completed successfully!");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
