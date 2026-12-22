import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const subscribeSchema = z.object({
  providerCode: z.string().min(1, "providerCode is required"),
  amount: z.number().int().positive().optional().default(999),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = subscribeSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const provider = await prisma.provider.findUnique({
      where: { code: parsed.data.providerCode },
    });

    if (!provider) {
      return NextResponse.json({ error: "Provider not found" }, { status: 404 });
    }

    // Create a PENDING payment record; subscription is NOT activated until webhook confirms
    const payment = await prisma.payment.create({
      data: {
        providerId: provider.id,
        amount: parsed.data.amount,
        status: "PENDING",
      },
    });

    return NextResponse.json(
      {
        message: "Subscription payment initiated. Awaiting payment gateway webhook confirmation.",
        paymentId: payment.id,
        providerCode: provider.code,
        status: payment.status,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/subscribe error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
