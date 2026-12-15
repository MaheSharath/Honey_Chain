import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/serverDb";

export async function GET() {
  const { db, user } = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!user.verified) {
    return NextResponse.json({ error: "Account not verified" }, { status: 403 });
  }

  if (user.role === "farmer") {
    const myApiaries = db.apiaries.filter((a) => a.ownerId === user.id);
    const myBatches = db.batches.filter((b) => b.ownerId === user.id);
    const pendingHandovers = db.handoverTokens.filter(
      (t) =>
        t.issuedById === user.id &&
        t.status === "Pending" &&
        t.expiresAt > Date.now()
    );
    const verifiedBatches = myBatches.filter(
      (b) => b.verificationStatus === "Verified"
    );

    return NextResponse.json({
      stats: [
        { label: "Apiaries", value: myApiaries.length, tone: "neutral" },
        { label: "Batches Created", value: myBatches.length, tone: "neutral" },
        {
          label: "Pending Handovers",
          value: pendingHandovers.length,
          tone: "amber",
        },
        {
          label: "Verified Pure",
          value: verifiedBatches.length,
          tone: "emerald",
        },
      ],
    });
  }

  if (user.role === "aggregator") {
    const heldBatches = db.batches.filter(
      (b) => b.currentHolderId === user.id
    );
    const myTransfers = db.handoverTokens.filter(
      (t) => t.acceptedById === user.id || t.status === "Pending"
    );
    const acceptedTransfers = db.handoverTokens.filter(
      (t) => t.acceptedById === user.id && t.status === "Accepted"
    );
    const verifiedHeld = heldBatches.filter(
      (b) => b.verificationStatus === "Verified"
    );

    return NextResponse.json({
      stats: [
        { label: "Batches Held", value: heldBatches.length, tone: "neutral" },
        {
          label: "Accepted Transfers",
          value: acceptedTransfers.length,
          tone: "emerald",
        },
        {
          label: "Pending Network Tokens",
          value: myTransfers.filter((t) => t.status === "Pending").length,
          tone: "amber",
        },
        {
          label: "Lab Verified Held",
          value: verifiedHeld.length,
          tone: "emerald",
        },
      ],
    });
  }

  // Lab role
  const myTests = db.labTests.filter((lt) => lt.labUserId === user.id);
  const awaitingTests = db.batches.filter(
    (b) => b.verificationStatus === "Awaiting tests"
  );
  const pureTests = myTests.filter((lt) => lt.verdict === "Verified pure");
  const failedTests = myTests.filter((lt) => lt.verdict === "Failed");

  return NextResponse.json({
    stats: [
      { label: "Tests Submitted", value: myTests.length, tone: "neutral" },
      {
        label: "Awaiting Lab QC",
        value: awaitingTests.length,
        tone: "amber",
      },
      { label: "Verified Pure", value: pureTests.length, tone: "emerald" },
      { label: "Adulteration Failed", value: failedTests.length, tone: "red" },
    ],
  });
}
