import { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { emitDashboardEvent } from "./events";

interface AllocationRules {
  mandatoryCodes: string[];
  poolCodes: string[];
}

const SERVICE_RULES: Record<string, AllocationRules> = {
  SERVICE_1: {
    mandatoryCodes: ["PROVIDER_1"],
    poolCodes: ["PROVIDER_2", "PROVIDER_3", "PROVIDER_4"],
  },
  SERVICE_2: {
    mandatoryCodes: ["PROVIDER_5"],
    poolCodes: ["PROVIDER_6", "PROVIDER_7", "PROVIDER_8"],
  },
  SERVICE_3: {
    mandatoryCodes: ["PROVIDER_1", "PROVIDER_4"],
    poolCodes: ["PROVIDER_2", "PROVIDER_3", "PROVIDER_5", "PROVIDER_6", "PROVIDER_7", "PROVIDER_8"],
  },
};

interface LockedProviderRow {
  id: number;
  code: string;
  name: string;
  email: string;
  isActive: boolean;
  monthlyLeadQuota: number;
  leadsReceived: number;
}

interface LockedAllocationStateRow {
  serviceId: number;
  rotationIndex: number;
}

export interface CreateAndDistributeResult {
  leadId: number;
  status: "ALLOCATED" | "PENDING_ALLOCATION";
  pendingReason: string | null;
  assignedProviders: string[];
  notificationFailures: number;
}

/**
 * Sends a notification for a lead assignment.
 * If simulateNotificationFailure is true, simulates an email delivery failure
 * without rolling back the lead or assignment.
 */
async function sendNotificationWithLogging(
  leadAssignmentId: number,
  providerEmail: string,
  leadId: number,
  simulateFailure: boolean
): Promise<boolean> {
  try {
    if (simulateFailure) {
      throw new Error(`Simulated SMTP timeout delivering lead #${leadId} to ${providerEmail}`);
    }
    await prisma.notificationLog.create({
      data: {
        leadAssignmentId,
        status: "SENT",
        attempts: 1,
      },
    });
    return true;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown notification error";
    await prisma.notificationLog.create({
      data: {
        leadAssignmentId,
        status: "FAILED",
        errorMessage: message,
        attempts: 1,
      },
    });
    return false;
  }
}

/**
 * Allocates an existing or newly created lead to 3 providers inside a PostgreSQL transaction
 * using row-level locks (FOR UPDATE) to guarantee concurrency safety and persistent rotation.
 */
export async function allocateLeadInTransaction(
  tx: Prisma.TransactionClient,
  leadId: number,
  serviceId: number,
  serviceCode: string
): Promise<{
  status: "ALLOCATED" | "PENDING_ALLOCATION";
  pendingReason: string | null;
  assignments: { id: number; providerName: string; providerEmail: string }[];
}> {
  const rules = SERVICE_RULES[serviceCode];
  if (!rules) {
    await tx.lead.update({
      where: { id: leadId },
      data: {
        status: "PENDING_ALLOCATION",
        pendingReason: `No allocation rules configured for service ${serviceCode}`,
      },
    });
    return {
      status: "PENDING_ALLOCATION",
      pendingReason: `No allocation rules configured for service ${serviceCode}`,
      assignments: [],
    };
  }

  const allCodes = [...rules.mandatoryCodes, ...rules.poolCodes];

  // Lock all candidate provider rows in deterministic order to prevent deadlocks
  const lockedProviders = await tx.$queryRaw<LockedProviderRow[]>`
    SELECT id, code, name, email, "isActive", "monthlyLeadQuota", "leadsReceived"
    FROM "Provider"
    WHERE code = ANY(${allCodes}::text[])
    ORDER BY id ASC
    FOR UPDATE
  `;

  // Lock the persistent rotation state for this service
  const lockedState = await tx.$queryRaw<LockedAllocationStateRow[]>`
    SELECT "serviceId", "rotationIndex"
    FROM "AllocationState"
    WHERE "serviceId" = ${serviceId}
    FOR UPDATE
  `;

  const providerByCode = new Map(lockedProviders.map((p) => [p.code, p]));
  const currentRotation = lockedState[0]?.rotationIndex ?? 0;

  // 1. Validate mandatory providers
  const selectedProviders: LockedProviderRow[] = [];
  for (const mCode of rules.mandatoryCodes) {
    const provider = providerByCode.get(mCode);
    if (!provider) {
      const reason = `Mandatory provider ${mCode} not found`;
      await tx.lead.update({
        where: { id: leadId },
        data: { status: "PENDING_ALLOCATION", pendingReason: reason },
      });
      return { status: "PENDING_ALLOCATION", pendingReason: reason, assignments: [] };
    }
    if (!provider.isActive) {
      const reason = `Mandatory provider ${provider.name} is inactive`;
      await tx.lead.update({
        where: { id: leadId },
        data: { status: "PENDING_ALLOCATION", pendingReason: reason },
      });
      return { status: "PENDING_ALLOCATION", pendingReason: reason, assignments: [] };
    }
    if (provider.leadsReceived >= provider.monthlyLeadQuota) {
      const reason = `Mandatory provider ${provider.name} has exhausted monthly quota (${provider.leadsReceived}/${provider.monthlyLeadQuota})`;
      await tx.lead.update({
        where: { id: leadId },
        data: { status: "PENDING_ALLOCATION", pendingReason: reason },
      });
      return { status: "PENDING_ALLOCATION", pendingReason: reason, assignments: [] };
    }
    selectedProviders.push(provider);
  }

  // 2. Select remaining providers up to 3 using persistent round-robin rotation
  const neededFromPool = 3 - selectedProviders.length;
  const poolSize = rules.poolCodes.length;
  let nextRotationIndex = currentRotation;

  for (let offset = 0; offset < poolSize && selectedProviders.length < 3; offset++) {
    const idx = (currentRotation + offset) % poolSize;
    const pCode = rules.poolCodes[idx];
    const candidate = providerByCode.get(pCode);

    if (
      candidate &&
      candidate.isActive &&
      candidate.leadsReceived < candidate.monthlyLeadQuota &&
      !selectedProviders.some((s) => s.id === candidate.id)
    ) {
      selectedProviders.push(candidate);
      nextRotationIndex = (idx + 1) % poolSize;
    }
  }

  if (selectedProviders.length < 3) {
    const reason = `Insufficient eligible pool providers for ${serviceCode} (needed ${neededFromPool}, found ${selectedProviders.length - rules.mandatoryCodes.length})`;
    await tx.lead.update({
      where: { id: leadId },
      data: { status: "PENDING_ALLOCATION", pendingReason: reason },
    });
    return { status: "PENDING_ALLOCATION", pendingReason: reason, assignments: [] };
  }

  // 3. Persist assignments, increment provider lead counts, and update rotation state atomically
  const createdAssignments: { id: number; providerName: string; providerEmail: string }[] = [];
  for (const provider of selectedProviders) {
    const assignment = await tx.leadAssignment.create({
      data: {
        leadId,
        providerId: provider.id,
      },
    });

    await tx.provider.update({
      where: { id: provider.id },
      data: { leadsReceived: { increment: 1 } },
    });

    createdAssignments.push({
      id: assignment.id,
      providerName: provider.name,
      providerEmail: provider.email,
    });
  }

  await tx.allocationState.upsert({
    where: { serviceId },
    update: { rotationIndex: nextRotationIndex },
    create: { serviceId, rotationIndex: nextRotationIndex },
  });

  await tx.lead.update({
    where: { id: leadId },
    data: { status: "ALLOCATED", pendingReason: null },
  });

  return {
    status: "ALLOCATED",
    pendingReason: null,
    assignments: createdAssignments,
  };
}

export async function createAndDistributeLead(input: {
  customerName: string;
  mobileNumber: string;
  city: string;
  serviceCode: string;
  description: string;
  simulateNotificationFailure?: boolean;
}): Promise<CreateAndDistributeResult> {
  const service = await prisma.service.findUnique({
    where: { code: input.serviceCode },
  });

  if (!service) {
    throw new Error(`Invalid service code: ${input.serviceCode}`);
  }

  const txResult = await prisma.$transaction(
    async (tx) => {
      // Unique constraint @@unique([mobileNumber, serviceId]) enforces duplicate rule at DB level
      const lead = await tx.lead.create({
        data: {
          customerName: input.customerName.trim(),
          mobileNumber: input.mobileNumber.trim(),
          city: input.city.trim(),
          serviceId: service.id,
          description: input.description.trim(),
          status: "PENDING_ALLOCATION",
        },
      });

      const allocation = await allocateLeadInTransaction(
        tx,
        lead.id,
        service.id,
        service.code
      );

      return { lead, allocation };
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
      timeout: 15000,
    }
  );

  // Send notifications outside the DB transaction so notification failures never roll back the lead
  let notificationFailures = 0;
  for (let i = 0; i < txResult.allocation.assignments.length; i++) {
    const a = txResult.allocation.assignments[i];
    // If simulating failure, fail the first provider's notification
    const shouldFail = Boolean(input.simulateNotificationFailure && i === 0);
    const ok = await sendNotificationWithLogging(
      a.id,
      a.providerEmail,
      txResult.lead.id,
      shouldFail
    );
    if (!ok) notificationFailures++;
  }

  emitDashboardEvent({
    type: "LEAD_ALLOCATED",
    payload: {
      leadId: txResult.lead.id,
      status: txResult.allocation.status,
    },
  });

  return {
    leadId: txResult.lead.id,
    status: txResult.allocation.status,
    pendingReason: txResult.allocation.pendingReason,
    assignedProviders: txResult.allocation.assignments.map((a) => a.providerName),
    notificationFailures,
  };
}
