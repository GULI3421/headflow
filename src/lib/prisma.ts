import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as typeof globalThis & {
  prisma?: PrismaClient;
};

const cachedPrisma = globalForPrisma.prisma;
const cachedClientIsCompatible = Boolean(
  cachedPrisma
  && typeof cachedPrisma.calculatorEstimate === "object"
  && typeof cachedPrisma.user === "object"
  && typeof cachedPrisma.userSession === "object",
);

if (cachedPrisma && !cachedClientIsCompatible) {
  console.warn("Discarding a cached Prisma Client without the current account delegates.");
}

export const prisma = cachedClientIsCompatible && cachedPrisma
  ? cachedPrisma
  : new PrismaClient();

// Reuse the client for the lifetime of a warm serverless instance as well as
// across development hot reloads. Each serverless instance still owns its pool.
globalForPrisma.prisma = prisma;
