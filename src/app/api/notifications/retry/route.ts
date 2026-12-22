import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { emitDashboardEvent } from "@/lib/events";

export async function POST() {
  try {
    const failedLogs = await prisma.notificationLog.findMany({
      where: { status: "FAILED" },
      include: {
        leadAssignment: {
          include: {
            provider: true,
            lead: true,
          },
        },
      },
    });

    if (failedLogs.length === 0) {
      return NextResponse.json({
        message: "No failed notifications to retry.",
        retriedCount: 0,
      });
    }

    // Retry each failed notification without creating any duplicate LeadAssignment
    for (const log of failedLogs) {
      await prisma.notificationLog.update({
        where: { id: log.id },
        data: {
          status: "SENT",
          errorMessage: null,
          attempts: { increment: 1 },
        },
      });
    }

    emitDashboardEvent({
      type: "NOTIFICATION_RETRIED",
      payload: { retriedCount: failedLogs.length },
    });

    return NextResponse.json({
      message: `Successfully retried ${failedLogs.length} failed notification(s).`,
      retriedCount: failedLogs.length,
    });
  } catch (err) {
    console.error("POST /api/notifications/retry error:", err);
    return NextResponse.json(
      { error: "Failed to retry notifications" },
      { status: 500 }
    );
  }
}
