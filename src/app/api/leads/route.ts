import { NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { createAndDistributeLead } from "@/lib/distribution";

const createLeadSchema = z.object({
  customerName: z.string().trim().min(2, "Customer name must be at least 2 characters"),
  mobileNumber: z
    .string()
    .trim()
    .regex(/^\d{10,15}$/, "Mobile number must be 10 to 15 digits"),
  city: z.string().trim().min(2, "City is required"),
  serviceCode: z.enum(["SERVICE_1", "SERVICE_2", "SERVICE_3"], {
    message: "Please select a valid service (Service 1, Service 2, or Service 3)",
  }),
  description: z.string().trim().min(5, "Description must be at least 5 characters"),
  simulateNotificationFailure: z.boolean().optional(),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = createLeadSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const result = await createAndDistributeLead(parsed.data);

    return NextResponse.json(
      {
        message:
          result.status === "ALLOCATED"
            ? "Enquiry submitted and distributed to 3 providers."
            : "Enquiry saved as pending allocation.",
        ...result,
      },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return NextResponse.json(
        {
          error: "Duplicate enquiry: This mobile number has already submitted an enquiry for this service.",
        },
        { status: 409 }
      );
    }

    console.error("POST /api/leads error:", err);
    return NextResponse.json(
      { error: "Internal server error while processing enquiry." },
      { status: 500 }
    );
  }
}
