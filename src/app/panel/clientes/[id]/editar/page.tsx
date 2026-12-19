import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireMembership } from "@/auth/session";
import { ContactNotFoundError, contacts } from "@/modules/scheduling";
import { PageHeader } from "../../../page-header";
import { ContactForm } from "../../contact-form";

export const metadata: Metadata = { title: "Editar cliente" };

export default async function EditContactPage({
  params,
}: PageProps<"/panel/clientes/[id]/editar">) {
  const { membership } = await requireMembership();
  const { id } = await params;
  const tenantId = membership.tenant.id;
  const [{ contact }, tags] = await Promise.all([
    contacts.get(tenantId, id).catch((error) => {
      if (error instanceof ContactNotFoundError) notFound();
      throw error;
    }),
    contacts.tags(tenantId),
  ]);
  const back = `/panel/clientes/${contact.id}`;
  return (
    <>
      <p className="mb-2 text-sm">
        <Link href={back} className="link inline-flex min-h-9 items-center">
          ← {contact.name}
        </Link>
      </p>
      <PageHeader
        title="Editar cliente"
        description="Corrige sus datos cuando te lo pida o cuando cambien."
      />
      <ContactForm
        defaults={{
          id: contact.id,
          name: contact.name,
          email: contact.email ?? "",
          phone: contact.phone ?? "",
          tags: contact.tags.join(", "),
        }}
        knownTags={tags.map((t) => t.tag)}
        cancelHref={back}
      />
    </>
  );
}
