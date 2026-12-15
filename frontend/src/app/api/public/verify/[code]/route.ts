import { NextRequest, NextResponse } from "next/server";
import { computeEventHash, readDb } from "@/lib/serverDb";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const normalizedCode = decodeURIComponent(code).trim().toUpperCase();
  const db = readDb();

  const batch = db.batches.find(
    (b) => b.code.toUpperCase() === normalizedCode
  );
  if (!batch) {
    return NextResponse.json(
      { error: "Batch not found", code: normalizedCode },
      { status: 404 }
    );
  }

  const producer = db.users.find((u) => u.id === batch.ownerId);
  const apiary = db.apiaries.find((a) => a.id === batch.apiaryId);

  const events = db.custodyEvents
    .filter((e) => e.batchId === batch.id)
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp));

  // Verify the entire hash chain on every public read
  let expectedPrevHash = "0".repeat(64);
  let chainIntact = events.length > 0;

  const publicTimeline = events.map((ev) => {
    const recomputed = computeEventHash(ev.prev_hash, {
      id: ev.id,
      batchId: ev.batchId,
      batchCode: ev.batchCode,
      eventType: ev.eventType,
      actorId: ev.actorId,
      actorName: ev.actorName,
      actorRole: ev.actorRole,
      place: ev.place,
      details: ev.details,
      timestamp: ev.timestamp,
    });
    const linkOk = ev.prev_hash === expectedPrevHash;
    const hashOk = ev.hash === recomputed;
    const eventIntact = linkOk && hashOk;
    if (!eventIntact) {
      chainIntact = false;
    }
    expectedPrevHash = ev.hash;

    return {
      id: ev.id,
      eventType: ev.eventType,
      actorRole: ev.actorRole,
      place: ev.place,
      details: ev.details,
      timestamp: ev.timestamp,
      truncatedHash: `${ev.hash.slice(0, 12)}...`,
      hash: ev.hash,
      intact: eventIntact,
    };
  });

  const batchTests = db.labTests
    .filter((lt) => lt.batchId === batch.id)
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  const latestTest = batchTests[0] ?? null;

  // Strict public projection: NO phone, email, username, or lab contact
  return NextResponse.json({
    chainIntact,
    latestHash:
      events.length > 0 ? events[events.length - 1].hash : "0".repeat(64),
    batch: {
      code: batch.code,
      honeyType: batch.honeyType,
      floralSource: batch.floralSource,
      quantityKg: batch.quantityKg,
      productionDate: batch.productionDate,
      apiaryCode: batch.apiaryCode,
      verificationStatus: batch.verificationStatus,
      updatedAt: batch.updatedAt,
    },
    producer: {
      displayName: producer?.fullName ?? "Registered Beekeeper",
    },
    origin: apiary
      ? {
          name: apiary.name,
          code: apiary.code,
          village: apiary.village,
          district: apiary.district,
          state: apiary.state,
          pincode: apiary.pincode,
          numHives: apiary.numHives,
          floralSource: apiary.floralSource,
        }
      : null,
    timeline: publicTimeline,
    labResult: latestTest
      ? {
          labName: latestTest.labName,
          verdict: latestTest.verdict,
          moisturePct: latestTest.moisturePct,
          ph: latestTest.ph,
          hmfMgKg: latestTest.hmfMgKg,
          diastaseNumber: latestTest.diastaseNumber,
          electricalConductivity: latestTest.electricalConductivity,
          sugarPct: latestTest.sugarPct,
          purityStatus: latestTest.purityStatus,
          adulterationType: latestTest.adulterationType,
          failedThresholds: latestTest.failedThresholds,
          timestamp: latestTest.timestamp,
        }
      : null,
    verdictConfig: db.verdictConfig,
  });
}
