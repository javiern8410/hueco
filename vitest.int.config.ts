import { fileURLToPath } from "node:url";
import { config } from "dotenv";
import { defineConfig } from "vitest/config";

config({ path: [".env.local", ".env"], quiet: true });

// Integration tests: adapters against a real database (pnpm test:int).
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    include: ["src/**/*.int.test.ts"],
    environment: "node",
    // One file at a time: the local database (PGlite) has one connection.
    fileParallelism: false,
  },
});
