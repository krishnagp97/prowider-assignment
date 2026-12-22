import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

export async function seedDatabase() {
  const servicesData = [
    { code: "SERVICE_1", name: "Service 1" },
    { code: "SERVICE_2", name: "Service 2" },
    { code: "SERVICE_3", name: "Service 3" },
  ];

  const services: Record<string, { id: number; code: string; name: string }> = {};
  for (const s of servicesData) {
    const upserted = await prisma.service.upsert({
      where: { code: s.code },
      update: { name: s.name },
      create: s,
    });
    services[s.code] = upserted;

    await prisma.allocationState.upsert({
      where: { serviceId: upserted.id },
      update: {},
      create: { serviceId: upserted.id, rotationIndex: 0 },
    });
  }

  const providersData = [
    { code: "PROVIDER_1", name: "Provider 1", email: "provider1@prowider.test", services: ["SERVICE_1", "SERVICE_3"] },
    { code: "PROVIDER_2", name: "Provider 2", email: "provider2@prowider.test", services: ["SERVICE_1", "SERVICE_3"] },
    { code: "PROVIDER_3", name: "Provider 3", email: "provider3@prowider.test", services: ["SERVICE_1", "SERVICE_3"] },
    { code: "PROVIDER_4", name: "Provider 4", email: "provider4@prowider.test", services: ["SERVICE_1", "SERVICE_3"] },
    { code: "PROVIDER_5", name: "Provider 5", email: "provider5@prowider.test", services: ["SERVICE_2", "SERVICE_3"] },
    { code: "PROVIDER_6", name: "Provider 6", email: "provider6@prowider.test", services: ["SERVICE_2", "SERVICE_3"] },
    { code: "PROVIDER_7", name: "Provider 7", email: "provider7@prowider.test", services: ["SERVICE_2", "SERVICE_3"] },
    { code: "PROVIDER_8", name: "Provider 8", email: "provider8@prowider.test", services: ["SERVICE_2", "SERVICE_3"] },
  ];

  for (const p of providersData) {
    const provider = await prisma.provider.upsert({
      where: { code: p.code },
      update: { name: p.name, email: p.email },
      create: {
        code: p.code,
        name: p.name,
        email: p.email,
        isActive: true,
        monthlyLeadQuota: 10,
        leadsReceived: 0,
        subscriptionStatus: "ACTIVE",
      },
    });

    for (const serviceCode of p.services) {
      const service = services[serviceCode];
      await prisma.providerService.upsert({
        where: {
          providerId_serviceId: {
            providerId: provider.id,
            serviceId: service.id,
          },
        },
        update: {},
        create: {
          providerId: provider.id,
          serviceId: service.id,
        },
      });
    }
  }
}

if (require.main === module) {
  seedDatabase()
    .then(async () => {
      console.log("Seeded 3 services and 8 providers successfully.");
      await prisma.$disconnect();
    })
    .catch(async (e) => {
      console.error("Seed error:", e);
      await prisma.$disconnect();
      process.exit(1);
    });
}
