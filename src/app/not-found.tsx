import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex max-w-lg flex-1 flex-col items-center justify-center gap-4 px-6 py-24 text-center">
      <h1 className="text-4xl">No encontramos esta página</h1>
      <p className="text-ink-soft">
        Puede que el enlace esté mal escrito o que la página ya no exista.
      </p>
      <Link href="/" className="btn btn-secondary">
        Volver al inicio
      </Link>
    </main>
  );
}
