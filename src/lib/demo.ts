import type { PrismaClient, Role } from "@prisma/client";
import type { SessionUser } from "./auth";
import { computeAuditHash, hashPassword, hashPin } from "./crypto";
import { cancelRecord, confirmRecord, createPayment, createWorkDay } from "./khata";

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

function asDemoSession(user: { id: string; name: string; phone: string; role: Role }): SessionUser {
  return {
    id: user.id,
    name: user.name,
    phone: user.phone,
    role: user.role,
    isDemo: true,
    hasPin: user.role === "WORKER",
    isPinLocked: false,
    pinLockedUntil: null,
  };
}

export async function seedDemoAccounts(db: PrismaClient, now = new Date()): Promise<void> {
  const passwordHash = await hashPassword(DEMO_PASSWORD);
  const pinHash = await hashPin(DEMO_WORKER_PIN);

  const usersByPhone = new Map<string, { id: string; name: string; phone: string; role: Role }>();

  for (const spec of DEMO_ACCOUNTS) {
    const existing = await db.user.findUnique({
      where: { phone: spec.phone },
      select: { id: true, name: true, phone: true, role: true, isDemo: true },
    });

    if (existing) {
      if (!existing.isDemo) {
        throw new Error(
          `Safety stop: phone ${spec.phone} belongs to a real (non-demo) account.`,
        );
      }
      usersByPhone.set(spec.phone, {
        id: existing.id,
        name: existing.name,
        phone: existing.phone,
        role: existing.role,
      });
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
      select: { id: true, name: true, phone: true, role: true },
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

  const khatas = [];
  for (const ks of khataSpecs) {
    const k = await db.khata.upsert({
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
    khatas.push(k);
  }

  // Seed realistic ledger entries through real lib/ functions so audit rows & hash chain are genuine
  const k1 = khatas[0];
  const existingWorkDays = await db.workDay.count({ where: { khataId: k1.id } });
  if (existingWorkDays === 0) {
    const emp1Actor = asDemoSession(emp1);
    const w1Actor = asDemoSession(w1);
    const step = (mins: number) => new Date(now.getTime() + mins * 60_000);

    // 3 confirmed work days (৳600 each = ৳1,800)
    const d1 = await createWorkDay(
      db,
      emp1Actor,
      { khataId: k1.id, workDate: "2026-12-26", note: "মাটি কাটার কাজ" },
      step(1),
    );
    await confirmRecord(
      db,
      w1Actor,
      { khataId: k1.id, recordType: "WORK_DAY", recordId: d1.id },
      step(2),
    );

    const d2 = await createWorkDay(
      db,
      emp1Actor,
      { khataId: k1.id, workDate: "2026-12-27", note: "ইট তোলার কাজ" },
      step(3),
    );
    await confirmRecord(
      db,
      w1Actor,
      { khataId: k1.id, recordType: "WORK_DAY", recordId: d2.id },
      step(4),
    );

    const d3 = await createWorkDay(
      db,
      w1Actor,
      { khataId: k1.id, workDate: "2026-12-28", note: "ঢালাই সহায়তা" },
      step(5),
    );
    await confirmRecord(
      db,
      emp1Actor,
      { khataId: k1.id, recordType: "WORK_DAY", recordId: d3.id },
      step(6),
    );

    // 1 pending work day created by employer (waiting for worker confirmation)
    await createWorkDay(
      db,
      emp1Actor,
      { khataId: k1.id, workDate: "2026-12-29", note: "বালু সরানোর কাজ" },
      step(7),
    );

    // 1 cancelled work day
    const dCancel = await createWorkDay(
      db,
      emp1Actor,
      { khataId: k1.id, workDate: "2026-12-25", note: "ভুল তারিখে লেখা" },
      step(8),
    );
    await cancelRecord(
      db,
      emp1Actor,
      { khataId: k1.id, recordType: "WORK_DAY", recordId: dCancel.id },
      step(9),
    );

    // 1 confirmed payment of ৳1,000 -> balance ৳800, pending ৳600
    const p1 = await createPayment(
      db,
      emp1Actor,
      { khataId: k1.id, paymentDate: "2026-12-28", amount: "1000", note: "নগদ পরিশোধ" },
      step(10),
    );
    await confirmRecord(
      db,
      w1Actor,
      { khataId: k1.id, recordType: "PAYMENT", recordId: p1.id },
      step(11),
    );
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
