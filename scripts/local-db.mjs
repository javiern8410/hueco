// Local Postgres for development without Docker: PGlite (Postgres compiled to
// WebAssembly) behind a socket, so the app connects with a normal DATABASE_URL.
// Data is kept in .local-db/ (git-ignored) between restarts.
//
//   pnpm db:local            start on port 5432 (LOCAL_DB_PORT to change it)
//   pnpm db:local --reset    delete the local data first
//
// For development and tests only: queries run one at a time, so it is
// not a replacement for Postgres in production.
import { existsSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

const dataDir = resolve(import.meta.dirname, "..", ".local-db");
const port = Number(process.env.LOCAL_DB_PORT ?? 5432);

if (process.argv.includes("--reset") && existsSync(dataDir)) {
  rmSync(dataDir, { recursive: true, force: true });
  console.log("Local database deleted.");
}

const db = await PGlite.create({ dataDir, extensions: { btree_gist } });
const server = new PGLiteSocketServer({
  db,
  port,
  host: "127.0.0.1",
  maxConnections: 20,
});
await server.start();
console.log(
  `Local Postgres ready: postgres://postgres:postgres@127.0.0.1:${port}/postgres`,
);
console.log(`Data in ${dataDir}. Ctrl+C to stop.`);

const stop = async () => {
  await server.stop();
  await db.close();
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
