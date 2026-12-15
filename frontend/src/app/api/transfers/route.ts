import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  computeEventHash,
  getAuthenticatedUser,
  writeDb,
} from "@/lib/serverDb";
import { CustodyEventRecord } from "@/lib/types";

function extractToken(raw: string): string {
  const match = raw.trim().match(/[a-f0-9]{32}/i);
  return match ? match[0].toLowerCase() : "";
}

export async function GET() {
  const { db, user } = await getAuthenticatedUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!user.verified) return NextResponse.json({ error: "Not verified" }, { status: 403 });
  if (user.role !== "aggregator") {
    return NextResponse.json(
      { error: "Aggregator access required" },
      { status: 403 }
    );
  }

  const now = Date.now();
  const transfers = db.handoverTokens
    .filter(
      (t) =>
        t.status === "Pending" ||
        (t.status === "Accepted" && t.acceptedById === user.id)
    )
    .map((t) => {
      const batch = db.batches.find((b) => b.id === t.batchId);
      const isExpired = t.status === "Pending" && now > t.expiresAt;
      return {
        token: t.token,
        batchId: t.batchId,
        batchCode: t.batchCode,
        honeyType: batch?.honeyType ?? "Wild",
        quantityKg: batch?.quantityKg ?? 0,
        fromName: t.issuedByName,
        status: isExpired ? "Expired" : t.status,
        acceptedAt: t.acceptedAt ?? null,
        expiresAt: t.expiresAt,
        createdAt: t.createdAt,
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return NextResponse.json({ transfers });
}

export async function POST(req: NextRequest) {
  const { db, user } = await getAuthenticatedUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!user.verified) return NextResponse.json({ error: "Not verified" }, { status: 403 });
  if (user.role !== "aggregator") {
    return NextResponse.json(
      { error: "Aggregator access required" },
      { status: 403 }
    );
  }

  const body = (await req.json()) as { token?: string };
  const tokenStr = extractToken(body.token || "");

  if (!tokenStr) {
    return NextResponse.json(
      { error: "Enter or scan a handover token" },
      { status: 400 }
    );
  }

  const tokenRecord = db.handoverTokens.find((t) => t.token === tokenStr);
  if (!tokenRecord) {
    return NextResponse.json(
      { error: "Invalid transfer token: token not found" },
      { status: 404 }
    );
  }

  if (tokenRecord.issuedById === user.id) {
    return NextResponse.json(
      { error: "Rejected: cannot accept your own batch" },
      { status: 400 }
    );
  }

  if (tokenRecord.status === "Accepted" || tokenRecord.status === "Invalidated") {
    return NextResponse.json(
      { error: "Rejected: this transfer token has already been used" },
      { status: 409 }
    );
  }

  if (Date.now() > tokenRecord.expiresAt) {
    return NextResponse.json(
      { error: "Rejected: this transfer token has expired" },
      { status: 410 }
    );
  }

  const batch = db.batches.find((b) => b.id === tokenRecord.batchId);
  if (!batch) {
    return NextResponse.json({ error: "Batch not found" }, { status: 404 });
  }

  const nowIso = new Date().toISOString();
  tokenRecord.status = "Accepted";
  tokenRecord.acceptedById = user.id;
  tokenRecord.acceptedByName = user.fullName;
  tokenRecord.acceptedAt = nowIso;

  batch.currentHolderId = user.id;
  batch.currentHolderName = user.fullName;
  batch.currentHolderRole = "aggregator";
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
    eventType: "Accepted" as const,
    actorId: user.id,
    actorName: user.fullName,
    actorRole: "aggregator" as const,
    place: "Aggregator Collection Center",
    details: `Batch custody accepted by aggregator ${user.fullName}`,
    timestamp: nowIso,
  };

  const custodyEvent: CustodyEventRecord = {
    ...eventBase,
    prev_hash: prevHash,
    hash: computeEventHash(prevHash, eventBase),
  };

  db.custodyEvents.push(custodyEvent);
  writeDb(db);

  return NextResponse.json({
    batch,
    tokenRecord,
    custodyEvent,
  });
}
