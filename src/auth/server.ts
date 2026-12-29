import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { after } from "next/server";
import { product } from "@/config/product";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { sendEmail } from "@/lib/email";
import { env, signUpOpen } from "@/lib/env";
import { authLimitStorage, withinLimit } from "./limits";

// Identity is a generic subdomain: Better Auth owns users, sessions and
// passwords. This folder is its adapter, like infrastructure/ in a module.
// Tenancy (which business a user works for) lives in src/modules/tenancy.

/** Signing in with Google needs none of Google's tokens afterwards. */
const withoutTokens = async <T extends object>(account: T) => ({
  data: { ...account, accessToken: null, refreshToken: null, idToken: null },
});

/** Sign-in attempts per account and hour, from anywhere. */
export const SIGN_IN_PER_ACCOUNT = { max: 50, minutes: 60 };

/** Reset and confirmation emails per address and hour. */
const withinMailLimit = (email: string) =>
  withinLimit("auth-mail", email.trim().toLowerCase(), { max: 3, minutes: 60 });

/** Without an email provider (local development) nobody could confirm. */
export const emailsOn = () => Boolean(process.env.RESEND_API_KEY);

function createAuth() {
  const config = env();
  return betterAuth({
    appName: product.name,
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
      // A Google sign-in never joins an account that already has a password:
      // whoever chose that password may not own the mailbox, and joining
      // would let them in afterwards. Those people enter with the password.
      accountLinking: {
        enabled: true,
        trustedProviders: ["google"],
        disableImplicitLinking: true,
      },
    },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 10,
      maxPasswordLength: 128,
      autoSignIn: true,
      // Also closes the API endpoint, not only our form.
      disableSignUp: !signUpOpen(),
      requireEmailVerification: emailsOn(),
      revokeSessionsOnPasswordReset: true,
      resetPasswordTokenExpiresIn: 60 * 60,
      sendResetPassword: async ({ user, url }) => {
        // Per address, whichever way the request came: over it, nothing is
        // sent and nothing is said.
        if (!(await withinMailLimit(user.email))) return;
        await sendEmail({
          to: user.email,
          subject: `Cambia tu contraseña de ${product.name}`,
          lines: [
            "Hemos recibido una petición para cambiar la contraseña de tu cuenta.",
            "El enlace caduca en una hora. Al cambiarla se cierran las sesiones abiertas.",
            "Si no has sido tú, no hagas nada: tu contraseña sigue igual.",
          ],
          link: { label: "Cambiar la contraseña", href: url },
        });
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      // Trying to enter unverified, with the right password, sends it again.
      sendOnSignIn: true,
      sendVerificationEmail: async ({ user, url }) => {
        if (!(await withinMailLimit(user.email))) return;
        await sendEmail({
          to: user.email,
          subject: `Confirma tu correo para entrar en ${product.name}`,
          lines: [
            "Confirma que este correo es tuyo para empezar a usar tu cuenta.",
            "El enlace caduca en una hora. Si no has creado una cuenta, no hagas nada.",
          ],
          link: { label: "Confirmar mi correo", href: url },
        });
      },
    },
    databaseHooks: {
      account: {
        create: { before: withoutTokens },
        update: { before: withoutTokens },
      },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        // Per account as well as per visitor, so guesses from many addresses
        // still run out. Our form and the endpoint both pass through here.
        if (ctx.path !== "/sign-in/email") return;
        const email = String(ctx.body?.email ?? "")
          .trim()
          .toLowerCase();
        if (!(await withinLimit("sign-in-account", email, SIGN_IN_PER_ACCOUNT)))
          throw new APIError("TOO_MANY_REQUESTS", {
            message: "Too many attempts for this account",
          });
      }),
      after: createAuthMiddleware(async (ctx) => {
        // Coming back from Google, the session ends with the browser too.
        if (ctx.path !== "/sign-in/social") return;
        const { dontRememberToken } = ctx.context.authCookies;
        await ctx.setSignedCookie(
          dontRememberToken.name,
          "true",
          ctx.context.secret,
          dontRememberToken.attributes,
        );
      }),
    },
    advanced: {
      // Vercel sets these and overwrites what the visitor sends.
      ipAddress: { ipAddressHeaders: ["x-real-ip", "x-forwarded-for"] },
      // After answering, so the time taken does not reveal which emails exist.
      backgroundTasks: {
        handler: (task) =>
          after(async () => {
            await task.catch((error) =>
              console.error("[auth] email failed", error),
            );
          }),
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 60 * 60 * 24,
    },
    // Per visitor address, in the database (see limits.ts). The limits per
    // account and per email address live in the hooks and the email senders
    // above, so going to the endpoint directly gains nothing.
    rateLimit: {
      enabled: true,
      window: 60,
      max: 30,
      customStorage: authLimitStorage,
      customRules: {
        "/sign-in/*": { window: 15 * 60, max: 10 },
        "/sign-up/*": { window: 60 * 60, max: 30 },
        "/request-password-reset": { window: 60 * 60, max: 5 },
        "/reset-password": { window: 60 * 60, max: 10 },
        "/send-verification-email": { window: 60 * 60, max: 5 },
        "/change-password": { window: 15 * 60, max: 10 },
        "/change-email": { window: 60 * 60, max: 5 },
      },
    },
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
    ? {
        google: {
          clientId,
          clientSecret,
          prompt: "select_account" as const,
          disableSignUp: !signUpOpen(),
        },
      }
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
