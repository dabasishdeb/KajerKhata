import { PrismaClient } from "@prisma/client";
import { seedDemoAccounts } from "../src/lib/demo";

async function main() {
  const prisma = new PrismaClient();
  try {
    await seedDemoAccounts(prisma);
    console.log("Demo accounts seeded (1 admin, 2 employers, 4 workers).");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
