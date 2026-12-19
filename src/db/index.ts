import { drizzle } from "drizzle-orm/node-postgres";
import { z } from "zod";
import * as schema from "./schema";

type Db = ReturnType<typeof createDb>;

function createDb() {
  // Only DATABASE_URL is needed here, so migrations and integration tests
  // run without the rest of the app's secrets.
  const url = z.url().parse(process.env.DATABASE_URL);
  return drizzle(url, { schema, casing: "snake_case" });
}

let instance: Db | undefined;

export function db(): Db {
  instance ??= createDb();
  return instance;
}

export type { Db };
