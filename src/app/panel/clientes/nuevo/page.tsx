import type { Metadata } from "next";
import { requireMembership } from "@/auth/session";
import { contacts } from "@/modules/scheduling";
import { PageHeader } from "../../page-header";
import { ContactForm } from "../contact-form";

export const metadata: Metadata = { title: "Nuevo cliente" };

export default async function NewContactPage() {
  const { membership } = await requireMembership();
  const tags = await contacts.tags(membership.tenant.id);
  return (
    <>
      <PageHeader
        title="Nuevo cliente"
        description="Para quien te llama o viene sin reservar online. Los que reservan en tu página se añaden solos."
      />
      <ContactForm
        defaults={{ name: "", email: "", phone: "", tags: "" }}
        knownTags={tags.map((t) => t.tag)}
        cancelHref="/panel/clientes"
      />
    </>
  );
}
