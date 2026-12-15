import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { readDb, writeDb } from "@/lib/serverDb";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      batchCode?: string;
      reason?: string;
      details?: string;
    };

    const batchCode = body.batchCode?.trim() || "";
    const reason = body.reason?.trim() || "";
    const details = body.details?.trim() || "";

    if (!batchCode || !reason) {
      return NextResponse.json(
        { error: "Batch code and reason are required" },
        { status: 400 }
      );
    }

    const db = readDb();
    const report = {
      id: `rpt_${crypto.randomBytes(6).toString("hex")}`,
      batchCode,
      reason,
      details,
      createdAt: new Date().toISOString(),
    };

    db.problemReports.push(report);
    writeDb(db);

    return NextResponse.json({ report }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save report" },
      { status: 500 }
    );
  }
}
