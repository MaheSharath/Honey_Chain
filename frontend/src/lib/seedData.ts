import {
  CustodyEventRecord,
  HoneyChainDb,
} from "./types";

export function buildSeedData(helpers: {
  hashPassword: (p: string) => string;
  computeEventHash: (
    prevHash: string,
    ev: Omit<CustodyEventRecord, "prev_hash" | "hash">
  ) => string;
}): HoneyChainDb {
  const { hashPassword, computeEventHash } = helpers;
  const now = Date.now();
  const pw = hashPassword("Password123!");

  const farmerId = "usr_ramesh_farmer";
  const aggId = "usr_suresh_agg";
  const labId = "usr_puri_lab";

  const apiaryId = "apr_hive06";
  const batch1Id = "bat_65c119bf";
  const batch2Id = "bat_cbaaf5d8";
  const batch3Id = "bat_99a1b2c3";
  const batch4Id = "bat_00dead11";

  const genesis = "0".repeat(64);
  const events: CustodyEventRecord[] = [];

  const appendEvent = (
    batchId: string,
    batchCode: string,
    id: string,
    eventType: CustodyEventRecord["eventType"],
    actorId: string,
    actorName: string,
    actorRole: CustodyEventRecord["actorRole"],
    place: string,
    details: string,
    timestamp: string
  ) => {
    const prev = events.filter((e) => e.batchId === batchId);
    const prev_hash = prev.length > 0 ? prev[prev.length - 1].hash : genesis;
    const base = {
      id,
      batchId,
      batchCode,
      eventType,
      actorId,
      actorName,
      actorRole,
      place,
      details,
      timestamp,
    };
    events.push({
      ...base,
      prev_hash,
      hash: computeEventHash(prev_hash, base),
    });
  };

  // Batch 1: HC-2026-65C119BF (Passing)
  appendEvent(
    batch1Id,
    "HC-2026-65C119BF",
    "evt_seed_1a",
    "Created",
    farmerId,
    "Ramesh",
    "farmer",
    "Paderu, Alluri Sitharama Raju, Andhra Pradesh",
    "Harvested 12 kg of Wild (Mustard) honey at Hive06",
    "2026-09-14T08:30:00.000Z"
  );
  appendEvent(
    batch1Id,
    "HC-2026-65C119BF",
    "evt_seed_1b",
    "Handed over",
    farmerId,
    "Ramesh",
    "farmer",
    "Paderu, Alluri Sitharama Raju, Andhra Pradesh",
    "Generated single-use handover token (aa11bb22...) for custody transfer",
    "2026-09-15T09:15:00.000Z"
  );
  appendEvent(
    batch1Id,
    "HC-2026-65C119BF",
    "evt_seed_1c",
    "Accepted",
    aggId,
    "Suresh",
    "aggregator",
    "Visakhapatnam Collection Hub",
    "Batch custody accepted by aggregator Suresh",
    "2026-09-15T14:20:00.000Z"
  );
  appendEvent(
    batch1Id,
    "HC-2026-65C119BF",
    "evt_seed_1d",
    "Lab test",
    labId,
    "Puri Lab",
    "lab",
    "Puri Lab",
    "Verified pure — Moisture 17.2%, HMF 18 mg/kg, Diastase 14, Sugar 2.1%",
    "2026-09-16T11:00:00.000Z"
  );

  // Batch 2: HC-2026-CBAAF5D8 (Failing)
  appendEvent(
    batch2Id,
    "HC-2026-CBAAF5D8",
    "evt_seed_2a",
    "Created",
    farmerId,
    "Ramesh",
    "farmer",
    "Paderu, Alluri Sitharama Raju, Andhra Pradesh",
    "Harvested 18 kg of Multiflora (Wild floral source) honey at Hive06",
    "2026-09-18T07:45:00.000Z"
  );
  appendEvent(
    batch2Id,
    "HC-2026-CBAAF5D8",
    "evt_seed_2b",
    "Handed over",
    farmerId,
    "Ramesh",
    "farmer",
    "Paderu, Alluri Sitharama Raju, Andhra Pradesh",
    "Generated single-use handover token (cc33dd44...) for custody transfer",
    "2026-09-18T11:10:00.000Z"
  );
  appendEvent(
    batch2Id,
    "HC-2026-CBAAF5D8",
    "evt_seed_2c",
    "Accepted",
    aggId,
    "Suresh",
    "aggregator",
    "Visakhapatnam Collection Hub",
    "Batch custody accepted by aggregator Suresh",
    "2026-09-18T16:40:00.000Z"
  );
  appendEvent(
    batch2Id,
    "HC-2026-CBAAF5D8",
    "evt_seed_2d",
    "Lab test",
    labId,
    "Puri Lab",
    "lab",
    "Puri Lab",
    "Failed — Moisture 22.8%, HMF 95 mg/kg, Diastase 6, Sugar 12.5%",
    "2026-09-19T10:30:00.000Z"
  );

  // Batch 3: Pending handover
  appendEvent(
    batch3Id,
    "HC-2026-99A1B2C3",
    "evt_seed_3a",
    "Created",
    farmerId,
    "Ramesh",
    "farmer",
    "Paderu, Alluri Sitharama Raju, Andhra Pradesh",
    "Harvested 9.5 kg of Acacia (Wild floral source) honey at Hive06",
    "2026-12-11T08:00:00.000Z"
  );
  appendEvent(
    batch3Id,
    "HC-2026-99A1B2C3",
    "evt_seed_3b",
    "Handed over",
    farmerId,
    "Ramesh",
    "farmer",
    "Paderu, Alluri Sitharama Raju, Andhra Pradesh",
    "Generated single-use handover token (ee55ff66...) for custody transfer",
    "2026-12-12T08:00:00.000Z"
  );

  // Batch 4: Expired handover
  appendEvent(
    batch4Id,
    "HC-2026-00DEAD11",
    "evt_seed_4a",
    "Created",
    farmerId,
    "Ramesh",
    "farmer",
    "Paderu, Alluri Sitharama Raju, Andhra Pradesh",
    "Harvested 14 kg of Jamun (Wild floral source) honey at Hive06",
    "2026-12-01T09:00:00.000Z"
  );

  return {
    seeded: true,
    verdictConfig: {
      maxMoisturePct: 20,
      maxHmfMgKg: 80,
      minDiastaseNumber: 8,
      maxSugarPct: 5,
    },
    users: [
      {
        id: farmerId,
        role: "farmer",
        fullName: "Ramesh",
        username: "ramesh",
        phone: "+919876543210",
        passwordHash: pw,
        verified: true,
        language: "en",
        createdAt: "2026-09-01T00:00:00.000Z",
      },
      {
        id: aggId,
        role: "aggregator",
        fullName: "Suresh",
        username: "suresh",
        phone: "+919876543211",
        passwordHash: pw,
        verified: true,
        language: "en",
        createdAt: "2026-09-01T00:00:00.000Z",
      },
      {
        id: labId,
        role: "lab",
        fullName: "Dr. Ananya Puri",
        labName: "Puri Lab",
        email: "lab@purilab.in",
        passwordHash: pw,
        verified: true,
        language: "en",
        createdAt: "2026-09-01T00:00:00.000Z",
      },
    ],
    sessions: [],
    otps: [],
    apiaries: [
      {
        id: apiaryId,
        ownerId: farmerId,
        code: "AP-OR2E4B3",
        name: "Hive06",
        state: "Andhra Pradesh",
        district: "Alluri Sitharama Raju",
        village: "Paderu",
        pincode: "531024",
        floralSource: "Wild",
        numHives: 8,
        createdAt: "2026-09-05T08:00:00.000Z",
        updatedAt: "2026-09-05T08:00:00.000Z",
      },
    ],
    batches: [
      {
        id: batch1Id,
        code: "HC-2026-65C119BF",
        ownerId: farmerId,
        currentHolderId: aggId,
        currentHolderName: "Suresh",
        currentHolderRole: "aggregator",
        apiaryId,
        apiaryCode: "AP-OR2E4B3",
        honeyType: "Wild",
        floralSource: "Mustard",
        quantityKg: 12,
        productionDate: "2026-09-14",
        notes: "Raw cold-extracted forest harvest",
        verificationStatus: "Verified",
        createdAt: "2026-09-14T08:30:00.000Z",
        updatedAt: "2026-09-16T11:00:00.000Z",
      },
      {
        id: batch2Id,
        code: "HC-2026-CBAAF5D8",
        ownerId: farmerId,
        currentHolderId: aggId,
        currentHolderName: "Suresh",
        currentHolderRole: "aggregator",
        apiaryId,
        apiaryCode: "AP-OR2E4B3",
        honeyType: "Multiflora",
        floralSource: "Wild",
        quantityKg: 18,
        productionDate: "2026-09-18",
        notes: "Monsoon harvest sample",
        verificationStatus: "Failed",
        createdAt: "2026-09-18T07:45:00.000Z",
        updatedAt: "2026-09-19T10:30:00.000Z",
      },
      {
        id: batch3Id,
        code: "HC-2026-99A1B2C3",
        ownerId: farmerId,
        currentHolderId: farmerId,
        currentHolderName: "Ramesh",
        currentHolderRole: "farmer",
        apiaryId,
        apiaryCode: "AP-OR2E4B3",
        honeyType: "Acacia",
        floralSource: "Wild",
        quantityKg: 9.5,
        productionDate: "2026-12-11",
        notes: "Awaiting aggregator pickup",
        verificationStatus: "Awaiting tests",
        createdAt: "2026-12-11T08:00:00.000Z",
        updatedAt: "2026-12-11T08:00:00.000Z",
      },
      {
        id: batch4Id,
        code: "HC-2026-00DEAD11",
        ownerId: farmerId,
        currentHolderId: farmerId,
        currentHolderName: "Ramesh",
        currentHolderRole: "farmer",
        apiaryId,
        apiaryCode: "AP-OR2E4B3",
        honeyType: "Jamun",
        floralSource: "Wild",
        quantityKg: 14,
        productionDate: "2026-12-01",
        notes: "Expired handover token demo",
        verificationStatus: "Awaiting tests",
        createdAt: "2026-12-01T09:00:00.000Z",
        updatedAt: "2026-12-01T09:00:00.000Z",
      },
    ],
    handoverTokens: [
      {
        token: "aa11bb22cc33dd44ee55ff6677889900",
        batchId: batch1Id,
        batchCode: "HC-2026-65C119BF",
        issuedById: farmerId,
        issuedByName: "Ramesh",
        status: "Accepted",
        acceptedById: aggId,
        acceptedByName: "Suresh",
        acceptedAt: "2026-09-15T14:20:00.000Z",
        expiresAt: now + 86400000,
        createdAt: "2026-09-15T09:15:00.000Z",
      },
      {
        token: "cc33dd44ee55ff667788990011223344",
        batchId: batch2Id,
        batchCode: "HC-2026-CBAAF5D8",
        issuedById: farmerId,
        issuedByName: "Ramesh",
        status: "Accepted",
        acceptedById: aggId,
        acceptedByName: "Suresh",
        acceptedAt: "2026-09-18T16:40:00.000Z",
        expiresAt: now + 86400000,
        createdAt: "2026-09-18T11:10:00.000Z",
      },
      {
        token: "ee55ff66778899001122334455667788",
        batchId: batch3Id,
        batchCode: "HC-2026-99A1B2C3",
        issuedById: farmerId,
        issuedByName: "Ramesh",
        status: "Pending",
        expiresAt: now + 24 * 3600 * 1000,
        createdAt: "2026-12-12T08:00:00.000Z",
      },
      {
        token: "00dead112233445566778899aabbccdd",
        batchId: batch4Id,
        batchCode: "HC-2026-00DEAD11",
        issuedById: farmerId,
        issuedByName: "Ramesh",
        status: "Pending",
        expiresAt: now - 2 * 3600 * 1000,
        createdAt: "2026-12-01T10:00:00.000Z",
      },
    ],
    custodyEvents: events,
    labTests: [
      {
        id: "lab_seed_pass",
        batchId: batch1Id,
        batchCode: "HC-2026-65C119BF",
        labUserId: labId,
        labName: "Puri Lab",
        moisturePct: 17.2,
        ph: 3.9,
        hmfMgKg: 18,
        diastaseNumber: 14,
        electricalConductivity: 0.42,
        sugarPct: 2.1,
        purityStatus: "Pure",
        notes: "NMR & enzymatic activity within Codex Alimentarius standards.",
        verdict: "Verified pure",
        failedThresholds: [],
        timestamp: "2026-09-16T11:00:00.000Z",
      },
      {
        id: "lab_seed_fail",
        batchId: batch2Id,
        batchCode: "HC-2026-CBAAF5D8",
        labUserId: labId,
        labName: "Puri Lab",
        moisturePct: 22.8,
        ph: 4.1,
        hmfMgKg: 95,
        diastaseNumber: 6,
        electricalConductivity: 0.55,
        sugarPct: 12.5,
        purityStatus: "Adulterated",
        adulterationType: "sugar syrup",
        notes: "High HMF, elevated moisture, and C4 sugar syrup adulteration.",
        verdict: "Failed",
        failedThresholds: [
          "Moisture 22.8% > 20%",
          "HMF 95 mg/kg > 80 mg/kg",
          "Diastase 6 < 8",
          "Sugar 12.5% > 5%",
          "Adulterant named: sugar syrup",
        ],
        timestamp: "2026-09-19T10:30:00.000Z",
      },
    ],
    problemReports: [],
  };
}
