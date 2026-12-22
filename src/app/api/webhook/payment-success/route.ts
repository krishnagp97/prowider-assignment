import { NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { verifyWebhookSignature } from "@/lib/webhook";
import { emitDashboardEvent } from "@/lib/events";

const webhookSchema = z.object({
  eventId: z.string().min(1, "eventId is required"),
  paymentId: z.number().int().positive(),
  eventType: z.enum(["payment.succeeded", "payment.failed"]),
});

export async function POST(request: Request) {
  const rawBody = await request.text();
  const signature = request.headers.get("x-webhook-signature");

  // 1. Verify HMAC-SHA256 signature
  const signatureValid = verifyWebhookSignature(rawBody, signature);
  if (!signatureValid) {
    // Log invalid signature attempt if payload is parseable
    try {
      const parsedJson = JSON.parse(rawBody);
      if (parsedJson?.eventId) {
        await prisma.paymentEvent.create({
          data: {
            eventId: `invalid_${parsedJson.eventId}_${Date.now()}`,
            paymentId: typeof parsedJson.paymentId === "number" ? parsedJson.paymentId : null,
            eventType: String(parsedJson.eventType || "unknown"),
            signatureValid: false,
            payload: parsedJson,
          },
        });
      }
    } catch {
      // Ignore unparseable body
    }

    return NextResponse.json(
      { error: "Invalid webhook signature" },
      { status: 401 }
    );
  }

  let parsedBody: z.infer<typeof webhookSchema>;
  try {
    const json = JSON.parse(rawBody);
    const result = webhookSchema.safeParse(json);
    if (!result.success) {
      return NextResponse.json(
        { error: "Invalid webhook payload", details: result.error.flatten().fieldErrors },
        { status: 400 }
      );
    }
    parsedBody = result.data;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      // 2. Idempotency check: PaymentEvent.eventId is @unique
      const existingEvent = await tx.paymentEvent.findUnique({
        where: { eventId: parsedBody.eventId },
      });

      if (existingEvent) {
        return { duplicate: true, status: "DUPLICATE_IGNORED" as const };
      }

      const payment = await tx.payment.findUnique({
        where: { id: parsedBody.paymentId },
      });

      if (!payment) {
        throw new Error("PAYMENT_NOT_FOUND");
      }

      await tx.paymentEvent.create({
        data: {
          eventId: parsedBody.eventId,
          paymentId: payment.id,
          eventType: parsedBody.eventType,
          signatureValid: true,
          payload: parsedBody as unknown as Prisma.InputJsonValue,
        },
      });

      if (parsedBody.eventType === "payment.failed") {
        await tx.payment.update({
          where: { id: payment.id },
          data: { status: "FAILED" },
        });
        return { duplicate: false, status: "PAYMENT_FAILED" as const };
      }

      // 3. Payment succeeded: mark payment SUCCESS, activate subscription, and reset monthly quota
      await tx.payment.update({
        where: { id: payment.id },
        data: { status: "SUCCESS" },
      });

      await tx.provider.update({
        where: { id: payment.providerId },
        data: {
          subscriptionStatus: "ACTIVE",
          isActive: true,
          monthlyLeadQuota: 10,
          leadsReceived: 0,
        },
      });

      return { duplicate: false, status: "SUBSCRIPTION_ACTIVATED" as const };
    });

    if (result.duplicate) {
      return NextResponse.json(
        { message: "Duplicate webhook event ignored.", ...result },
        { status: 200 }
      );
    }

    emitDashboardEvent({
      type: "PAYMENT_UPDATED",
      payload: { paymentId: parsedBody.paymentId, status: result.status },
    });

    return NextResponse.json({ message: "Webhook processed.", ...result }, { status: 200 });
  } catch (err) {
    if (err instanceof Error && err.message === "PAYMENT_NOT_FOUND") {
      return NextResponse.json({ error: "Payment record not found" }, { status: 404 });
    }
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return NextResponse.json(
        { message: "Duplicate webhook event ignored.", duplicate: true },
        { status: 200 }
      );
    }
    console.error("POST /api/webhook/payment-success error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
