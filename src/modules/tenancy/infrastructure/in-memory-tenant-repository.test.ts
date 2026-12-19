import { tenantRepositoryContract } from "../application/tenant-repository.contract";
import { createInMemoryTenantRepository } from "./in-memory-tenant-repository";

tenantRepositoryContract("in-memory", async () => {
  const repository = createInMemoryTenantRepository();
  return {
    repository,
    async createUser(email) {
      const id = crypto.randomUUID();
      repository.addUser({ id, name: "Ana", email });
      return id;
    },
  };
});
