import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { ProductLogo } from "@/components/brand/logo";
import { LegalFooter } from "@/components/legal-footer";
import { Markdown } from "@/components/markdown";
import { isLegalDoc, LEGAL_DOCS, legalText } from "@/lib/legal-docs";

export async function generateMetadata({
  params,
}: PageProps<"/legal/[doc]">): Promise<Metadata> {
  const { doc } = await params;
  return isLegalDoc(doc) ? { title: LEGAL_DOCS[doc] } : {};
}

async function LegalDocument({
  params,
}: {
  params: PageProps<"/legal/[doc]">["params"];
}) {
  await connection();
  const { doc } = await params;
  if (!isLegalDoc(doc)) notFound();
  return (
    <>
      <Markdown text={legalText(doc)} />
      <p className="mt-10">
        <a href={`/legal/${doc}/descargar`} className="btn btn-secondary">
          Descargar este texto
        </a>
      </p>
    </>
  );
}

export default function LegalPage(props: PageProps<"/legal/[doc]">) {
  return (
    <>
      <header className="mx-auto w-full max-w-3xl px-6 py-6">
        <ProductLogo />
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-6 pt-6 pb-16">
        <Suspense fallback={<p className="text-ink-soft">Cargando…</p>}>
          <LegalDocument params={props.params} />
        </Suspense>
      </main>
      <LegalFooter />
    </>
  );
}
