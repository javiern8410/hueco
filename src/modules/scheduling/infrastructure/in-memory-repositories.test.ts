import { schedulingRepositoriesContract } from "../application/repositories.contract";
import { createInMemoryRepositories } from "./in-memory-repositories";

schedulingRepositoriesContract("in-memory", async () => ({
  ...createInMemoryRepositories(),
  createTenant: async () => crypto.randomUUID(),
}));
