import { PrismaClient } from "@prisma/client";

export function createTestDb(): PrismaClient {
  const testUrl = process.env.TEST_DATABASE_URL?.trim();
  const appUrl = process.env.DATABASE_URL?.trim();

  if (!testUrl || testUrl.includes("USER:PASSWORD@HOST")) {
    throw new Error(
      "TEST_DATABASE_URL is not set. Point TEST_DATABASE_URL to a separate Neon branch or PostgreSQL database.",
    );
  }

  if (appUrl && testUrl === appUrl) {
    throw new Error(
      "TEST_DATABASE_URL must NOT equal DATABASE_URL. Use a separate database for tests.",
    );
  }

  return new PrismaClient({ datasources: { db: { url: testUrl } } });
}
