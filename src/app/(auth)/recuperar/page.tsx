import type { Metadata } from "next";
import { RequestResetForm } from "../password-forms";

export const metadata: Metadata = { title: "Recuperar la contraseña" };

export default function RecoverPage() {
  return (
    <>
      <h1 className="mb-1 text-3xl">Recupera tu contraseña</h1>
      <p className="mb-6 text-ink-soft">
        Te enviamos un enlace para poner una nueva.
      </p>
      <RequestResetForm />
    </>
  );
}
