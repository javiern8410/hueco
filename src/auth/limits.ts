import "server-only";
import { and, count, eq, gte, lt } from "drizzle-orm";
import { db } from "@/db";
import { attempts, session, verification } from "@/db/schema";
import { env } from "@/lib/env";
import { keyedHash } from "@/lib/sealed";

/**
 * Counts an attempt and says whether it is within the limit. Only a keyed hash
 * is stored, and it changes every day, so it cannot follow anyone around.
 */
export async function withinLimit(
  what: string,
  who: string,
  { max, minutes }: { max: number; minutes: number },
): Promise<boolean> {
  const now = new Date();
  const day = now.toISOString().slice(0, 10);
  const key = keyedHash(env().BETTER_AUTH_SECRET, `${day}|${what}|${who}`);
  await db()
    .insert(attempts)
    .values({ id: crypto.randomUUID(), key, createdAt: now });
  const since = new Date(now.getTime() - minutes * 60 * 1000);
  const [row] = await db()
    .select({ total: count() })
    .from(attempts)
    .where(and(eq(attempts.key, key), gte(attempts.createdAt, since)));
  return row.total <= max;
}

/**
 * Better Auth's own limits (its /api/auth endpoints), kept in the database
 * like ours: in memory each server instance would count on its own.
 */
export const authLimitStorage = {
  async consume(key: string, rule: { window: number; max: number }) {
    const ok = await withinLimit("auth", key, {
      max: rule.max,
      minutes: rule.window / 60,
    });
    return { allowed: ok, retryAfter: ok ? null : rule.window };
  },
};

/** Deletes what has expired: limits, sessions and one-use codes. */
export async function deleteExpired(now = new Date()) {
  // Daily, and yesterday's keys no longer match: none lives over 24 hours.
  await db().delete(attempts);
  await db().delete(session).where(lt(session.expiresAt, now));
  await db().delete(verification).where(lt(verification.expiresAt, now));
}
