import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { env } from "@/lib/env";

// Identity is a generic subdomain: Better Auth owns users, sessions and
// passwords. This folder is its adapter, like infrastructure/ in a module.
// Tenancy (which business a user works for) lives in src/modules/tenancy.

function createAuth() {
  const config = env();
  return betterAuth({
    appName: "Hueco",
    baseURL: config.NEXT_PUBLIC_APP_URL,
    secret: config.BETTER_AUTH_SECRET,
    database: drizzleAdapter(db(), {
      provider: "pg",
      schema: {
        user: schema.user,
        session: schema.session,
        account: schema.account,
        verification: schema.verification,
      },
    }),
    socialProviders: googleProvider(config),
    account: {
      // A Google sign-in with the email of an existing account joins that
      // account instead of failing. Google confirms the email it returns.
      accountLinking: { enabled: true, trustedProviders: ["google"] },
    },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 10,
      maxPasswordLength: 128,
      autoSignIn: true,
    },
    session: {
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 60 * 60 * 24,
    },
    rateLimit: { enabled: true, window: 60, max: 30 },
    telemetry: { enabled: false },
    // Must be the last plugin: lets Server Actions set the session cookie.
    plugins: [nextCookies()],
  });
}

function googleProvider(config: ReturnType<typeof env>) {
  const { GOOGLE_CLIENT_ID: clientId, GOOGLE_CLIENT_SECRET: clientSecret } =
    config;
  if (Boolean(clientId) !== Boolean(clientSecret)) {
    console.warn(
      "[auth] Google sign-in off: set both GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET",
    );
  }
  return clientId && clientSecret
    ? { google: { clientId, clientSecret, prompt: "select_account" as const } }
    : {};
}

/** True when the Google keys are set, so the button is shown. */
export function googleEnabled(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET,
  );
}

let instance: ReturnType<typeof createAuth> | undefined;

/** Built on first use so `next build` works without secrets. */
export function auth() {
  instance ??= createAuth();
  return instance;
}
