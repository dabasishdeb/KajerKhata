import { PrismaClient } from "@prisma/client";
import { resetDemoData } from "../src/lib/demo";

async function main() {
  const prisma = new PrismaClient();
  try {
    await resetDemoData(prisma);
    console.log("Demo data reset complete. Real accounts were not touched.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
