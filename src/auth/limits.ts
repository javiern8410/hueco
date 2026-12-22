import "server-only";
import { and, count, gte, inArray, lt } from "drizzle-orm";
import { db } from "@/db";
import { attempts, session, verification } from "@/db/schema";
import { env } from "@/lib/env";
import { keyedHash } from "@/lib/sealed";

/** Longest window any limit uses. */
const LONGEST_WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * Counts an attempt and says whether it is within the limit. Only a keyed hash
 * is stored, and it changes every day, so it cannot follow anyone around.
 * Yesterday's key is counted too, so a window does not start again at
 * midnight.
 */
export async function withinLimit(
  what: string,
  who: string,
  { max, minutes }: { max: number; minutes: number },
  now = new Date(),
): Promise<boolean> {
  const keyOn = (date: Date) =>
    keyedHash(
      env().BETTER_AUTH_SECRET,
      `${date.toISOString().slice(0, 10)}|${what}|${who}`,
    );
  const key = keyOn(now);
  const yesterday = keyOn(new Date(now.getTime() - LONGEST_WINDOW_MS));
  await db()
    .insert(attempts)
    .values({ id: crypto.randomUUID(), key, createdAt: now });
  const since = new Date(now.getTime() - minutes * 60 * 1000);
  const [row] = await db()
    .select({ total: count() })
    .from(attempts)
    .where(
      and(
        inArray(attempts.key, [key, yesterday]),
        gte(attempts.createdAt, since),
      ),
    );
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
  // Only what no window can still count: nothing lives much over a day.
  await db()
    .delete(attempts)
    .where(lt(attempts.createdAt, new Date(now.getTime() - LONGEST_WINDOW_MS)));
  await db().delete(session).where(lt(session.expiresAt, now));
  await db().delete(verification).where(lt(verification.expiresAt, now));
}
