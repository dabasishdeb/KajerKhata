import type { PrismaClient, Role } from "@prisma/client";
import { computeAuditHash, hashPassword, hashPin } from "./crypto";

export const DEMO_PASSWORD = "DemoUser#2026";
export const DEMO_WORKER_PIN = "2468";

export interface DemoAccountSpec {
  name: string;
  phone: string;
  role: Role;
}

export const DEMO_ACCOUNTS: readonly DemoAccountSpec[] = [
  { name: "ডেমো অ্যাডমিন", phone: "01700000001", role: "ADMIN" },
  { name: "রহিম কনস্ট্রাকশন (ডেমো)", phone: "01700000002", role: "EMPLOYER" },
  { name: "করিম এন্টারপ্রাইজ (ডেমো)", phone: "01700000003", role: "EMPLOYER" },
  { name: "সোহেল মিয়া (ডেমো)", phone: "01700000011", role: "WORKER" },
  { name: "জামাল হোসেন (ডেমো)", phone: "01700000012", role: "WORKER" },
  { name: "নাসিমা বেগম (ডেমো)", phone: "01700000013", role: "WORKER" },
  { name: "রফিকুল ইসলাম (ডেমো)", phone: "01700000014", role: "WORKER" },
];

export async function seedDemoAccounts(db: PrismaClient, now = new Date()): Promise<void> {
  const passwordHash = await hashPassword(DEMO_PASSWORD);
  const pinHash = await hashPin(DEMO_WORKER_PIN);

  const usersByPhone = new Map<string, { id: string; role: Role }>();

  for (const spec of DEMO_ACCOUNTS) {
    const existing = await db.user.findUnique({
      where: { phone: spec.phone },
      select: { id: true, role: true, isDemo: true },
    });

    if (existing) {
      if (!existing.isDemo) {
        throw new Error(
          `Safety stop: phone ${spec.phone} belongs to a real (non-demo) account.`,
        );
      }
      usersByPhone.set(spec.phone, { id: existing.id, role: existing.role });
      continue;
    }

    const created = await db.user.create({
      data: {
        name: spec.name,
        phone: spec.phone,
        passwordHash,
        pinHash: spec.role === "WORKER" ? pinHash : null,
        role: spec.role,
        isDemo: true,
        isActive: true,
        createdAt: now,
      },
      select: { id: true, role: true },
    });

    const payloadJson = JSON.stringify({ role: created.role, demoSeed: true });
    await db.auditLog.create({
      data: {
        khataId: null,
        actorId: created.id,
        action: "DEMO_USER_SEEDED",
        entityType: "User",
        entityId: created.id,
        payloadJson,
        prevHash: null,
        entryHash: computeAuditHash({
          khataId: null,
          actorId: created.id,
          action: "DEMO_USER_SEEDED",
          entityType: "User",
          entityId: created.id,
          payloadJson,
          prevHash: null,
          createdAtIso: now.toISOString(),
        }),
        createdAt: now,
      },
    });

    usersByPhone.set(spec.phone, created);
  }

  // Create base demo khatas so employers and workers see their own isolated areas
  const emp1 = usersByPhone.get("01700000002")!;
  const emp2 = usersByPhone.get("01700000003")!;
  const w1 = usersByPhone.get("01700000011")!;
  const w2 = usersByPhone.get("01700000012")!;
  const w3 = usersByPhone.get("01700000013")!;
  const w4 = usersByPhone.get("01700000014")!;

  const khataSpecs = [
    { employerId: emp1.id, workerId: w1.id, dailyRatePaisa: 60000 },
    { employerId: emp1.id, workerId: w2.id, dailyRatePaisa: 55000 },
    { employerId: emp2.id, workerId: w3.id, dailyRatePaisa: 50000 },
    { employerId: emp2.id, workerId: w4.id, dailyRatePaisa: 65000 },
  ];

  for (const ks of khataSpecs) {
    await db.khata.upsert({
      where: {
        employerId_workerId: {
          employerId: ks.employerId,
          workerId: ks.workerId,
        },
      },
      create: {
        employerId: ks.employerId,
        workerId: ks.workerId,
        dailyRatePaisa: ks.dailyRatePaisa,
        status: "ACTIVE",
        isDemo: true,
        createdAt: now,
      },
      update: {},
    });
  }
}

export async function resetDemoData(db: PrismaClient, now = new Date()): Promise<void> {
  await db.$transaction(async (tx) => {
    const demoUsers = await tx.user.findMany({
      where: { isDemo: true },
      select: { id: true },
    });
    const demoUserIds = demoUsers.map((u) => u.id);

    const demoKhatas = await tx.khata.findMany({
      where: { isDemo: true },
      select: { id: true },
    });
    const demoKhataIds = demoKhatas.map((k) => k.id);

    if (demoKhataIds.length > 0) {
      await tx.shareLink.deleteMany({ where: { khataId: { in: demoKhataIds } } });
      await tx.correctionRequest.deleteMany({ where: { khataId: { in: demoKhataIds } } });
      await tx.workDay.deleteMany({ where: { khataId: { in: demoKhataIds } } });
      await tx.payment.deleteMany({ where: { khataId: { in: demoKhataIds } } });
      await tx.oneTimeCode.deleteMany({ where: { khataId: { in: demoKhataIds } } });
      await tx.auditLog.deleteMany({ where: { khataId: { in: demoKhataIds } } });
      await tx.khata.deleteMany({ where: { id: { in: demoKhataIds } } });
    }

    if (demoUserIds.length > 0) {
      await tx.oneTimeCode.deleteMany({
        where: {
          OR: [
            { userId: { in: demoUserIds } },
            { issuedById: { in: demoUserIds } },
          ],
        },
      });
      await tx.session.deleteMany({ where: { userId: { in: demoUserIds } } });
      await tx.auditLog.deleteMany({ where: { actorId: { in: demoUserIds } } });
      await tx.user.deleteMany({ where: { id: { in: demoUserIds }, isDemo: true } });
    }
  });

  await seedDemoAccounts(db, now);
}
