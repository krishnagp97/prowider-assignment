import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search")?.trim() || "";
    const serviceCode = searchParams.get("service")?.trim() || "";
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const pageSize = Math.min(20, Math.max(1, parseInt(searchParams.get("pageSize") || "5", 10)));

    const providers = await prisma.provider.findMany({
      orderBy: { id: "asc" },
      include: {
        services: {
          include: { service: true },
          orderBy: { serviceId: "asc" },
        },
      },
    });

    const leadWhere: Record<string, unknown> = {};
    if (serviceCode && ["SERVICE_1", "SERVICE_2", "SERVICE_3"].includes(serviceCode)) {
      leadWhere.service = { code: serviceCode };
    }
    if (search) {
      leadWhere.OR = [
        { customerName: { contains: search, mode: "insensitive" } },
        { mobileNumber: { contains: search, mode: "insensitive" } },
        { city: { contains: search, mode: "insensitive" } },
        { description: { contains: search, mode: "insensitive" } },
      ];
    }

    const providerData = await Promise.all(
      providers.map(async (provider) => {
        const assignmentWhere = {
          providerId: provider.id,
          ...(Object.keys(leadWhere).length > 0 ? { lead: leadWhere } : {}),
        };

        const [totalMatchingLeads, assignments] = await Promise.all([
          prisma.leadAssignment.count({ where: assignmentWhere }),
          prisma.leadAssignment.findMany({
            where: assignmentWhere,
            orderBy: { createdAt: "desc" },
            skip: (page - 1) * pageSize,
            take: pageSize,
            include: {
              lead: {
                include: { service: true },
              },
              notifications: {
                orderBy: { updatedAt: "desc" },
                take: 1,
              },
            },
          }),
        ]);

        return {
          id: provider.id,
          code: provider.code,
          name: provider.name,
          email: provider.email,
          isActive: provider.isActive,
          subscriptionStatus: provider.subscriptionStatus,
          monthlyLeadQuota: provider.monthlyLeadQuota,
          leadsReceived: provider.leadsReceived,
          remainingQuota: Math.max(0, provider.monthlyLeadQuota - provider.leadsReceived),
          servicesOffered: provider.services.map((ps) => ({
            code: ps.service.code,
            name: ps.service.name,
          })),
          totalMatchingLeads,
          totalPages: Math.max(1, Math.ceil(totalMatchingLeads / pageSize)),
          leads: assignments.map((a) => ({
            assignmentId: a.id,
            leadId: a.lead.id,
            customerName: a.lead.customerName,
            mobileNumber: a.lead.mobileNumber,
            city: a.lead.city,
            serviceCode: a.lead.service.code,
            serviceName: a.lead.service.name,
            description: a.lead.description,
            receivedAt: a.createdAt,
            notificationStatus: a.notifications[0]?.status ?? "SENT",
          })),
        };
      })
    );

    const pendingLeadsCount = await prisma.lead.count({
      where: { status: "PENDING_ALLOCATION" },
    });

    return NextResponse.json({
      page,
      pageSize,
      pendingLeadsCount,
      providers: providerData,
    });
  } catch (err) {
    console.error("GET /api/dashboard error:", err);
    return NextResponse.json(
      { error: "Failed to load dashboard data" },
      { status: 500 }
    );
  }
}
