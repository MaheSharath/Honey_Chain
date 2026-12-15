import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  computeEventHash,
  getAuthenticatedUser,
  writeDb,
} from "@/lib/serverDb";
import { CustodyEventRecord, PurityStatus } from "@/lib/types";

export async function GET(req: NextRequest) {
  const { db, user } = await getAuthenticatedUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!user.verified) return NextResponse.json({ error: "Not verified" }, { status: 403 });
  if (user.role !== "lab") {
    return NextResponse.json({ error: "Lab access required" }, { status: 403 });
  }

  const batchId = req.nextUrl.searchParams.get("batchId");
  const batches = db.batches
    .map((b) => ({
      id: b.id,
      code: b.code,
      honeyType: b.honeyType,
      floralSource: b.floralSource,
      quantityKg: b.quantityKg,
      productionDate: b.productionDate,
      verificationStatus: b.verificationStatus,
    }))
    .sort((a, b) => b.productionDate.localeCompare(a.productionDate));

  const tests = (
    batchId ? db.labTests.filter((lt) => lt.batchId === batchId) : db.labTests
  ).sort((a, b) => b.timestamp.localeCompare(a.timestamp));

  return NextResponse.json({
    batches,
    tests,
    verdictConfig: db.verdictConfig,
  });
}

export async function POST(req: NextRequest) {
  const { db, user } = await getAuthenticatedUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!user.verified) return NextResponse.json({ error: "Not verified" }, { status: 403 });
  if (user.role !== "lab") {
    return NextResponse.json({ error: "Lab access required" }, { status: 403 });
  }

  const body = (await req.json()) as {
    batchId?: string;
    moisturePct?: number;
    ph?: number;
    hmfMgKg?: number;
    diastaseNumber?: number;
    electricalConductivity?: number;
    sugarPct?: number;
    purityStatus?: PurityStatus;
    adulterationType?: string;
    notes?: string;
    certificatePhoto?: string;
  };

  const fieldErrors: Record<string, string> = {};
  const batch = db.batches.find((b) => b.id === body.batchId);
  if (!batch) fieldErrors.batchId = "Select a valid honey batch";

  const moisturePct = Number(body.moisturePct);
  const ph = Number(body.ph);
  const hmfMgKg = Number(body.hmfMgKg);
  const diastaseNumber = Number(body.diastaseNumber);
  const electricalConductivity = Number(body.electricalConductivity);
  const sugarPct = Number(body.sugarPct);

  if (!Number.isFinite(moisturePct) || moisturePct < 0 || moisturePct > 40) {
    fieldErrors.moisturePct = "Moisture must be 0 to 40%";
  }
  if (!Number.isFinite(ph) || ph < 0 || ph > 14) {
    fieldErrors.ph = "pH must be 0 to 14";
  }
  if (!Number.isFinite(hmfMgKg) || hmfMgKg < 0 || hmfMgKg > 500) {
    fieldErrors.hmfMgKg = "HMF must be 0 to 500 mg/kg";
  }
  if (!Number.isFinite(diastaseNumber) || diastaseNumber < 0) {
    fieldErrors.diastaseNumber = "Enter a valid diastase number (>= 0)";
  }
  if (!Number.isFinite(electricalConductivity) || electricalConductivity < 0) {
    fieldErrors.electricalConductivity = "Enter a valid conductivity (>= 0)";
  }
  if (!Number.isFinite(sugarPct) || sugarPct < 0 || sugarPct > 100) {
    fieldErrors.sugarPct = "Sugar % must be 0 to 100";
  }
  if (
    body.purityStatus !== "Pure" &&
    body.purityStatus !== "Adulterated" &&
    body.purityStatus !== "Inconclusive"
  ) {
    fieldErrors.purityStatus = "Select purity status";
  }

  if (Object.keys(fieldErrors).length > 0 || !batch) {
    return NextResponse.json(
      { error: "Please fix the highlighted fields", fieldErrors },
      { status: 400 }
    );
  }

  const cfg = db.verdictConfig;
  const failedThresholds: string[] = [];

  if (moisturePct > cfg.maxMoisturePct) {
    failedThresholds.push(`Moisture ${moisturePct}% > ${cfg.maxMoisturePct}%`);
  }
  if (hmfMgKg > cfg.maxHmfMgKg) {
    failedThresholds.push(`HMF ${hmfMgKg} mg/kg > ${cfg.maxHmfMgKg} mg/kg`);
  }
  if (diastaseNumber < cfg.minDiastaseNumber) {
    failedThresholds.push(
      `Diastase ${diastaseNumber} < ${cfg.minDiastaseNumber}`
    );
  }
  if (sugarPct > cfg.maxSugarPct) {
    failedThresholds.push(`Sugar ${sugarPct}% > ${cfg.maxSugarPct}%`);
  }

  const isNonPure =
    body.purityStatus === "Adulterated" ||
    body.purityStatus === "Inconclusive";
  const adulterationType = isNonPure
    ? body.adulterationType?.trim() || ""
    : "";
  const adulterantNamed =
    adulterationType.length > 0 && adulterationType.toLowerCase() !== "none";
  if (adulterantNamed) {
    failedThresholds.push(`Adulterant named: ${adulterationType}`);
  }

  let verdict: "Verified pure" | "Failed" | "Inconclusive";
  if (
    body.purityStatus === "Pure" &&
    failedThresholds.length === 0
  ) {
    verdict = "Verified pure";
  } else if (
    body.purityStatus === "Adulterated" ||
    failedThresholds.length >= 2
  ) {
    verdict = "Failed";
  } else {
    verdict = "Inconclusive";
  }

  const nowIso = new Date().toISOString();
  const labName = user.labName || user.fullName;

  const labTest = {
    id: `lab_${crypto.randomBytes(6).toString("hex")}`,
    batchId: batch.id,
    batchCode: batch.code,
    labUserId: user.id,
    labName,
    moisturePct,
    ph,
    hmfMgKg,
    diastaseNumber,
    electricalConductivity,
    sugarPct,
    purityStatus: body.purityStatus!,
    adulterationType: adulterantNamed ? adulterationType : undefined,
    notes: body.notes?.trim() || undefined,
    certificatePhoto: body.certificatePhoto || undefined,
    verdict,
    failedThresholds,
    timestamp: nowIso,
  };

  batch.verificationStatus =
    verdict === "Verified pure"
      ? "Verified"
      : verdict === "Failed"
        ? "Failed"
        : "Inconclusive";
  batch.updatedAt = nowIso;

  const batchEvents = db.custodyEvents.filter((e) => e.batchId === batch.id);
  const prevHash =
    batchEvents.length > 0
      ? batchEvents[batchEvents.length - 1].hash
      : "0".repeat(64);

  const eventBase = {
    id: `evt_${crypto.randomBytes(6).toString("hex")}`,
    batchId: batch.id,
    batchCode: batch.code,
    eventType: "Lab test" as const,
    actorId: user.id,
    actorName: labName,
    actorRole: "lab" as const,
    place: labName,
    details: `${verdict} (${body.purityStatus}${adulterantNamed ? `: ${adulterationType}` : ""}) — Moisture ${moisturePct}%, HMF ${hmfMgKg} mg/kg, Diastase ${diastaseNumber}, Sugar ${sugarPct}%`,
    timestamp: nowIso,
  };

  const custodyEvent: CustodyEventRecord = {
    ...eventBase,
    prev_hash: prevHash,
    hash: computeEventHash(prevHash, eventBase),
  };

  db.labTests.push(labTest);
  db.custodyEvents.push(custodyEvent);
  writeDb(db);

  return NextResponse.json(
    { labTest, verdict, failedThresholds },
    { status: 201 }
  );
}
