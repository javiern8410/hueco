import { z } from "zod";
import { product } from "@/config/product";

const optional = <T extends z.ZodType>(schema: T) =>
  z
    .union([schema, z.literal("")])
    .optional()
    .transform((value) => value || undefined);

export const envSchema = z.object({
  DATABASE_URL: z.url(),
  BETTER_AUTH_SECRET: z
    .string()
    .min(32, "BETTER_AUTH_SECRET needs at least 32 characters"),
  /** Public base URL of the app, used in emails and auth callbacks. */
  NEXT_PUBLIC_APP_URL: z.url().default("http://localhost:3000"),
  /** Google sign-in. Both or neither (see README, "Entrar con Google"). */
  GOOGLE_CLIENT_ID: optional(z.string()),
  GOOGLE_CLIENT_SECRET: optional(z.string()),
  RESEND_API_KEY: optional(z.string()),
  /** Local mailbox for development and e2e (pnpm mail:local). */
  RESEND_API_URL: z
    .string()
    .optional()
    .transform((value) => value || "https://api.resend.com"),
  /** Seals blocked data. Never change it while there is blocked data. */
  BLOCKED_DATA_KEY: optional(z.string().min(32)),
  /** Vercel sends it with the daily clean-up (src/app/api/cron/privacy). */
  CRON_SECRET: optional(z.string().min(16)),
  /** The company behind the product, for its legal pages (LSSI-CE art. 10). */
  LEGAL_NAME: optional(z.string()),
  LEGAL_TAX_ID: optional(z.string()),
  LEGAL_ADDRESS: optional(z.string()),
  LEGAL_EMAIL: optional(z.email()),
  EMAIL_FROM: z
    .string()
    .optional()
    .transform((value) => value || `${product.name} <onboarding@resend.dev>`),
});

export type Env = z.infer<typeof envSchema>;

export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    throw new Error(
      `Invalid environment variables:\n${z.prettifyError(result.error)}`,
    );
  }
  return result.data;
}

let cached: Env | undefined;

/** Validated server env. Read lazily so `next build` works without secrets. */
export function env(): Env {
  cached ??= parseEnv(process.env);
  return cached;
}

/** In production it must be set: see missingForLaunch(). */
export const blockedDataKey = () =>
  env().BLOCKED_DATA_KEY ?? env().BETTER_AUTH_SECRET;

/**
 * What the law needs configured before anyone outside can sign up: who we are,
 * a mailbox to verify accounts, the key for blocked data and its clean-up.
 */
export function missingForLaunch(config: Env = env()): string[] {
  return (
    [
      "LEGAL_NAME",
      "LEGAL_TAX_ID",
      "LEGAL_ADDRESS",
      "LEGAL_EMAIL",
      "RESEND_API_KEY",
      "BLOCKED_DATA_KEY",
      "CRON_SECRET",
    ] as const
  ).filter((key) => !config[key]);
}

/**
 * Sign-ups stay closed on every Vercel deployment (production and previews)
 * until nothing is missing. Only off Vercel (your computer, the tests) are
 * they always open.
 */
export const signUpOpen = () =>
  signUpOpenOn(process.env.VERCEL_ENV, () => missingForLaunch());

export const signUpOpenOn = (
  vercelEnv: string | undefined,
  missing: () => string[],
) => !vercelEnv || missing().length === 0;
