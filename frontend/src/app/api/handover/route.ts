import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  computeEventHash,
  getAuthenticatedUser,
  writeDb,
} from "@/lib/serverDb";
import { CustodyEventRecord } from "@/lib/types";

export async function GET() {
  const { db, user } = await getAuthenticatedUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!user.verified) return NextResponse.json({ error: "Not verified" }, { status: 403 });
  if (user.role !== "farmer") {
    return NextResponse.json({ error: "Farmer access required" }, { status: 403 });
  }

  const heldBatches = db.batches.filter(
    (b) => b.currentHolderId === user.id
  );
  const tokens = db.handoverTokens
    .filter((t) => t.issuedById === user.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return NextResponse.json({ heldBatches, tokens });
}

export async function POST(req: NextRequest) {
  const { db, user } = await getAuthenticatedUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!user.verified) return NextResponse.json({ error: "Not verified" }, { status: 403 });
  if (user.role !== "farmer") {
    return NextResponse.json({ error: "Farmer access required" }, { status: 403 });
  }

  const body = (await req.json()) as { batchId?: string };
  const batch = db.batches.find((b) => b.id === body.batchId);

  if (!batch) {
    return NextResponse.json({ error: "Batch not found" }, { status: 404 });
  }
  if (batch.currentHolderId !== user.id) {
    return NextResponse.json(
      { error: "You do not currently hold this batch" },
      { status: 403 }
    );
  }

  // Invalidate any previous pending token for this batch
  for (const t of db.handoverTokens) {
    if (t.batchId === batch.id && t.status === "Pending") {
      t.status = "Invalidated";
    }
  }

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const token = crypto.randomBytes(16).toString("hex"); // 32 lowercase hex chars

  const tokenRecord = {
    token,
    batchId: batch.id,
    batchCode: batch.code,
    issuedById: user.id,
    issuedByName: user.fullName,
    status: "Pending" as const,
    expiresAt: nowMs + 24 * 60 * 60 * 1000,
    createdAt: nowIso,
  };

  // Append Handed over custody event to the hash chain
  const batchEvents = db.custodyEvents.filter((e) => e.batchId === batch.id);
  const prevHash =
    batchEvents.length > 0
      ? batchEvents[batchEvents.length - 1].hash
      : "0".repeat(64);

  const apiary = db.apiaries.find((a) => a.id === batch.apiaryId);
  const place = apiary
    ? `${apiary.village}, ${apiary.district}, ${apiary.state}`
    : "Apiary origin";

  const eventBase = {
    id: `evt_${crypto.randomBytes(6).toString("hex")}`,
    batchId: batch.id,
    batchCode: batch.code,
    eventType: "Handed over" as const,
    actorId: user.id,
    actorName: user.fullName,
    actorRole: "farmer" as const,
    place,
    details: `Generated single-use handover token (${token.slice(0, 8)}...) for custody transfer`,
    timestamp: nowIso,
  };

  const custodyEvent: CustodyEventRecord = {
    ...eventBase,
    prev_hash: prevHash,
    hash: computeEventHash(prevHash, eventBase),
  };

  db.handoverTokens.push(tokenRecord);
  db.custodyEvents.push(custodyEvent);
  writeDb(db);

  return NextResponse.json({ tokenRecord }, { status: 201 });
}
