import { db } from "@/db";
import { user } from "@/db/schema";
import { tenantRepositoryContract } from "../application/tenant-repository.contract";
import { drizzleTenantRepository } from "./drizzle-tenant-repository";

// Needs DATABASE_URL and migrations applied (pnpm test:int).
tenantRepositoryContract("drizzle/postgres", async () => ({
  repository: drizzleTenantRepository,
  async createUser(email) {
    const id = crypto.randomUUID();
    await db().insert(user).values({ id, name: "Ana", email });
    return id;
  },
}));
