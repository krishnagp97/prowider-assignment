import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { allocateLeadInTransaction } from "@/lib/distribution";
import { emitDashboardEvent } from "@/lib/events";

export async function POST() {
  try {
    const pendingLeads = await prisma.lead.findMany({
      where: { status: "PENDING_ALLOCATION" },
      include: { service: true },
      orderBy: { createdAt: "asc" },
    });

    if (pendingLeads.length === 0) {
      return NextResponse.json({
        message: "No pending lead allocations found.",
        allocatedCount: 0,
        stillPendingCount: 0,
      });
    }

    let allocatedCount = 0;
    let stillPendingCount = 0;

    for (const lead of pendingLeads) {
      const result = await prisma.$transaction(async (tx) => {
        return allocateLeadInTransaction(tx, lead.id, lead.serviceId, lead.service.code);
      });

      if (result.status === "ALLOCATED") {
        allocatedCount++;
        for (const a of result.assignments) {
          await prisma.notificationLog.create({
            data: {
              leadAssignmentId: a.id,
              status: "SENT",
              attempts: 1,
            },
          });
        }
      } else {
        stillPendingCount++;
      }
    }

    if (allocatedCount > 0) {
      emitDashboardEvent({
        type: "LEAD_ALLOCATED",
        payload: { retriedPending: allocatedCount },
      });
    }

    return NextResponse.json({
      message: `Retried ${pendingLeads.length} pending lead(s): ${allocatedCount} allocated, ${stillPendingCount} still pending.`,
      allocatedCount,
      stillPendingCount,
    });
  } catch (err) {
    console.error("POST /api/leads/retry-pending error:", err);
    return NextResponse.json(
      { error: "Failed to retry pending allocations" },
      { status: 500 }
    );
  }
}
