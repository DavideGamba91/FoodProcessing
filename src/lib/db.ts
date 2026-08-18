import { PrismaClient } from "@prisma/client";

/**
 * A single PrismaClient per process. Next.js dev mode re-evaluates modules on
 * hot reload, so without caching on globalThis each reload would open a new
 * connection pool and eventually exhaust Postgres connections.
 */
const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
