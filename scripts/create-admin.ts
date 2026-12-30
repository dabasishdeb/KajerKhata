import { PrismaClient } from "@prisma/client";
import { computeAuditHash, hashPassword } from "../src/lib/crypto";
import { passwordSchema, phoneSchema } from "../src/lib/validation";

async function main() {
  const name = process.env.ADMIN_NAME?.trim() || process.argv[2]?.trim();
  const rawPhone = process.env.ADMIN_PHONE?.trim() || process.argv[3]?.trim();
  const rawPassword = process.env.ADMIN_PASSWORD || process.argv[4];

  if (!name || !rawPhone || !rawPassword) {
    console.error(
      "Usage: ADMIN_NAME='...' ADMIN_PHONE='017...' ADMIN_PASSWORD='...' npm run admin:create",
    );
    process.exit(1);
  }

  const phoneParsed = phoneSchema.safeParse(rawPhone);
  if (!phoneParsed.success) {
    console.error(phoneParsed.error.issues[0]?.message ?? "Invalid phone number");
    process.exit(1);
  }

  const passwordParsed = passwordSchema.safeParse(rawPassword);
  if (!passwordParsed.success) {
    console.error(passwordParsed.error.issues[0]?.message ?? "Invalid password");
    process.exit(1);
  }

  const prisma = new PrismaClient();
  try {
    const existing = await prisma.user.findUnique({
      where: { phone: phoneParsed.data },
      select: { id: true, role: true },
    });
    if (existing) {
      console.error(`Account already exists for phone ${phoneParsed.data} (${existing.role}).`);
      process.exit(1);
    }

    const now = new Date();
    const passwordHash = await hashPassword(passwordParsed.data);

    const admin = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          name,
          phone: phoneParsed.data,
          passwordHash,
          role: "ADMIN",
          isDemo: false,
          isActive: true,
          createdAt: now,
        },
        select: { id: true, name: true, phone: true, role: true },
      });

      const payloadJson = JSON.stringify({ role: "ADMIN", source: "cli" });
      await tx.auditLog.create({
        data: {
          khataId: null,
          actorId: created.id,
          action: "REAL_ADMIN_CREATED",
          entityType: "User",
          entityId: created.id,
          payloadJson,
          prevHash: null,
          entryHash: computeAuditHash({
            khataId: null,
            actorId: created.id,
            action: "REAL_ADMIN_CREATED",
            entityType: "User",
            entityId: created.id,
            payloadJson,
            prevHash: null,
            createdAtIso: now.toISOString(),
          }),
          createdAt: now,
        },
      });

      return created;
    });

    console.log(`Created real admin: ${admin.name} (${admin.phone})`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
