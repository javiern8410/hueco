"use server";

import { APIError } from "better-auth/api";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { withinLimit } from "@/auth/limits";
import { auth, emailsOn } from "@/auth/server";
import { clientIp } from "@/lib/client-ip";
import { signUpOpen } from "@/lib/env";
import { type FormState, safeNext } from "@/lib/form";

/** Where the link of the confirmation email ends. */
const VERIFIED = "/entrar?verificado=1";

type AuthField = "name" | "email" | "password";
export type AuthState = FormState<AuthField>;

const signUpSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Escribe tu nombre")
    .max(80, "Máximo 80 caracteres"),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email("Revisa el correo electrónico")),
  password: z
    .string()
    .min(10, "Mínimo 10 caracteres")
    .max(128, "Máximo 128 caracteres"),
});

const passwordSchema = signUpSchema.pick({ password: true });
const emailSchema = signUpSchema.pick({ email: true });

const TOO_MANY = "Demasiados intentos. Espera unos minutos y vuelve a probar.";

const signInSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email("Revisa el correo electrónico")),
  password: z.string().min(1, "Escribe tu contraseña"),
});

function fieldErrors(error: z.ZodError): Partial<Record<AuthField, string>> {
  const fields: Partial<Record<AuthField, string>> = {};
  for (const issue of error.issues)
    fields[issue.path[0] as AuthField] ??= issue.message;
  return fields;
}

export async function signUpAction(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const values = {
    name: String(formData.get("name") ?? ""),
    email: String(formData.get("email") ?? ""),
  };
  const parsed = signUpSchema.safeParse({
    ...values,
    password: formData.get("password") ?? "",
  });
  if (!parsed.success)
    return { status: "error", fields: fieldErrors(parsed.error), values };
  if (!signUpOpen())
    return {
      status: "error",
      message: "Todavía no se pueden crear cuentas.",
      values,
    };
  if (
    !(await withinLimit("sign-up", await clientIp(), { max: 30, minutes: 60 }))
  )
    return { status: "error", message: TOO_MANY, values };
  try {
    await auth().api.signUpEmail({
      body: { ...parsed.data, rememberMe: false, callbackURL: VERIFIED },
      headers: await headers(),
    });
  } catch (error) {
    if (error instanceof APIError) {
      // Same answer whether or not the email exists would be ideal; Better Auth
      // reports existing users, so we keep the message neutral.
      return {
        status: "error",
        message:
          "No hemos podido crear la cuenta. Si ya tienes una, entra con tu correo y contraseña.",
        values,
      };
    }
    throw error;
  }
  // The same page whether or not the email already had an account.
  redirect(emailsOn() ? "/entrar?revisa=1" : "/onboarding");
}

export async function signInAction(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const values = { email: String(formData.get("email") ?? "") };
  const parsed = signInSchema.safeParse({
    ...values,
    password: formData.get("password") ?? "",
  });
  if (!parsed.success)
    return { status: "error", fields: fieldErrors(parsed.error), values };
  const who = `${parsed.data.email}|${await clientIp()}`;
  if (!(await withinLimit("sign-in", who, { max: 10, minutes: 15 })))
    return { status: "error", message: TOO_MANY, values };
  try {
    await auth().api.signInEmail({
      body: {
        ...parsed.data,
        // Off by default: the session cookie goes when the browser closes.
        rememberMe: formData.get("remember") === "on",
        callbackURL: VERIFIED,
      },
      headers: await headers(),
    });
  } catch (error) {
    if (error instanceof APIError) {
      if (error.status === "TOO_MANY_REQUESTS")
        return { status: "error", message: TOO_MANY, values };
      // Only said to whoever knows the password.
      if (error.body?.code === "EMAIL_NOT_VERIFIED")
        return {
          status: "error",
          message:
            "Antes de entrar, confirma tu correo: te acabamos de enviar el enlace otra vez.",
          values,
        };
      return {
        status: "error",
        message: "Correo o contraseña incorrectos.",
        values,
      };
    }
    throw error;
  }
  redirect(safeNext(formData.get("next"), "/panel"));
}

/** Starts the Google flow: Better Auth returns Google's consent URL. */
export async function signInWithGoogleAction(formData: FormData) {
  const next = safeNext(formData.get("next"), "/panel");
  const { url } = await auth().api.signInSocial({
    body: {
      provider: "google",
      callbackURL: next,
      newUserCallbackURL: "/onboarding",
      errorCallbackURL: "/entrar",
      disableRedirect: true,
    },
    headers: await headers(),
  });
  if (!url) throw new Error("Google sign-in did not return a URL");
  redirect(url);
}

/** Same answer whether or not there is an account with that email. */
export async function requestResetAction(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const values = { email: String(formData.get("email") ?? "") };
  const parsed = emailSchema.safeParse(values);
  if (!parsed.success)
    return { status: "error", fields: fieldErrors(parsed.error), values };
  const { email } = parsed.data;
  if (
    !(await withinLimit("reset-ip", await clientIp(), { max: 20, minutes: 60 }))
  )
    return { status: "error", message: TOO_MANY, values };
  // The limit per address is in the email sender (src/auth/server.ts).
  await auth().api.requestPasswordReset({
    body: { email, redirectTo: "/restablecer" },
    headers: await headers(),
  });
  return {
    status: "ok",
    message:
      "Si hay una cuenta con ese correo, te hemos enviado un enlace para cambiar la contraseña. Caduca en una hora.",
  };
}

export async function resetPasswordAction(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const parsed = passwordSchema.safeParse({
    password: formData.get("password") ?? "",
  });
  if (!parsed.success)
    return { status: "error", fields: fieldErrors(parsed.error) };
  try {
    await auth().api.resetPassword({
      body: {
        newPassword: parsed.data.password,
        token: String(formData.get("token") ?? ""),
      },
      headers: await headers(),
    });
  } catch (error) {
    if (error instanceof APIError)
      return {
        status: "error",
        message: "El enlace ha caducado o ya se ha usado. Pide otro.",
      };
    throw error;
  }
  redirect("/entrar?cambiada=1");
}

export async function signOutAction() {
  await auth().api.signOut({ headers: await headers() });
  redirect("/entrar");
}
