import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createAndDistributeLead } from "@/lib/distribution";
import { signWebhookPayload, verifyTestToolsAuth } from "@/lib/webhook";
import { emitDashboardEvent } from "@/lib/events";

export async function GET(request: Request) {
  if (!verifyTestToolsAuth(request)) {
    return NextResponse.json(
      { error: "Unauthorized: Invalid or missing x-test-tools-secret header." },
      { status: 401 }
    );
  }

  const [providers, pendingLeads, failedNotifications, recentPayments] = await Promise.all([
    prisma.provider.findMany({ orderBy: { id: "asc" } }),
    prisma.lead.findMany({
      where: { status: "PENDING_ALLOCATION" },
      include: { service: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.notificationLog.findMany({
      where: { status: "FAILED" },
      include: {
        leadAssignment: {
          include: { provider: true, lead: true },
        },
      },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.payment.findMany({
      orderBy: { createdAt: "desc" },
      take: 10,
      include: { provider: true, events: true },
    }),
  ]);

  return NextResponse.json({
    providers,
    pendingLeads,
    failedNotifications,
    recentPayments,
  });
}

export async function POST(request: Request) {
  if (!verifyTestToolsAuth(request)) {
    return NextResponse.json(
      { error: "Unauthorized: Invalid or missing x-test-tools-secret header." },
      { status: 401 }
    );
  }

  try {
    const body = await request.json();
    const { action } = body as { action: string };

    if (action === "GENERATE_LEADS") {
      const count = Math.min(20, Math.max(1, Number(body.count || 1)));
      const serviceCode = body.serviceCode as string | undefined;
      const simulateNotificationFailure = Boolean(body.simulateNotificationFailure);
      const services = ["SERVICE_1", "SERVICE_2", "SERVICE_3"];
      const baseTime = Date.now();

      const tasks = Array.from({ length: count }, (_, i) => {
        const chosenService = serviceCode || services[i % services.length];
        const mobile = `9${String(baseTime + i).slice(-9)}`;
        return createAndDistributeLead({
          customerName: `Test Customer ${i + 1}`,
          mobileNumber: mobile,
          city: ["Mumbai", "Delhi", "Bengaluru", "Pune"][i % 4],
          serviceCode: chosenService,
          description: `Automated test enquiry #${i + 1} (${chosenService})`,
          simulateNotificationFailure: simulateNotificationFailure && i === 0,
        }).catch((err: unknown) => ({
          error: err instanceof Error ? err.message : "Failed",
        }));
      });

      const results = await Promise.all(tasks);
      const allocated = results.filter((r) => "status" in r && r.status === "ALLOCATED").length;
      const pending = results.filter((r) => "status" in r && r.status === "PENDING_ALLOCATION").length;
      const errors = results.filter((r) => "error" in r).length;

      return NextResponse.json({
        message: `Executed ${count} lead request(s): ${allocated} allocated, ${pending} pending, ${errors} error(s).`,
        results,
      });
    }

    if (action === "TOGGLE_PROVIDER_ACTIVE") {
      const providerCode = String(body.providerCode || "");
      const provider = await prisma.provider.findUnique({ where: { code: providerCode } });
      if (!provider) {
        return NextResponse.json({ error: "Provider not found" }, { status: 404 });
      }
      const updated = await prisma.provider.update({
        where: { id: provider.id },
        data: { isActive: !provider.isActive },
      });
      emitDashboardEvent({ type: "PROVIDER_UPDATED", payload: { providerCode: updated.code } });
      return NextResponse.json({
        message: `${updated.name} is now ${updated.isActive ? "ACTIVE" : "INACTIVE"}.`,
        provider: updated,
      });
    }

    if (action === "SIMULATE_WEBHOOK") {
      const providerCode = String(body.providerCode || "PROVIDER_1");
      const mode = String(body.mode || "SUCCESS"); // SUCCESS | FAILED | DUPLICATE | INVALID_SIGNATURE
      const provider = await prisma.provider.findUnique({ where: { code: providerCode } });
      if (!provider) {
        return NextResponse.json({ error: "Provider not found" }, { status: 404 });
      }

      // 1. Create a pending payment record
      const payment = await prisma.payment.create({
        data: { providerId: provider.id, amount: 999, status: "PENDING" },
      });

      const eventId = `evt_${payment.id}_${Date.now()}`;
      const eventType = mode === "FAILED" ? "payment.failed" : "payment.succeeded";
      const payloadStr = JSON.stringify({ eventId, paymentId: payment.id, eventType });
      const signature =
        mode === "INVALID_SIGNATURE" ? "invalid_tampered_signature" : signWebhookPayload(payloadStr);

      const origin = new URL(request.url).origin;
      const firstRes = await fetch(`${origin}/api/webhook/payment-success`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-webhook-signature": signature,
        },
        body: payloadStr,
      });
      const firstJson = await firstRes.json();

      if (mode === "DUPLICATE") {
        // Send the exact same eventId a second time
        const secondRes = await fetch(`${origin}/api/webhook/payment-success`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-webhook-signature": signature,
          },
          body: payloadStr,
        });
        const secondJson = await secondRes.json();
        return NextResponse.json({
          message: `Duplicate webhook test: 1st=${firstRes.status} (${firstJson.status}), 2nd=${secondRes.status} (${secondJson.message})`,
          firstCall: firstJson,
          secondCall: secondJson,
        });
      }

      return NextResponse.json({
        message: `Webhook simulation (${mode}) returned HTTP ${firstRes.status}: ${firstJson.message || firstJson.error}`,
        statusCode: firstRes.status,
        response: firstJson,
      });
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (err) {
    console.error("POST /api/test-tools error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
