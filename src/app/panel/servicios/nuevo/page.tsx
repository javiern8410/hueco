import type { Metadata } from "next";
import { requireMembership } from "@/auth/session";
import { env } from "@/lib/env";
import { PageHeader } from "../../page-header";
import { EventTypeForm } from "../event-type-form";

export const metadata: Metadata = { title: "Nuevo servicio" };

export default async function NewEventTypePage() {
  const { membership } = await requireMembership();
  const base = `${new URL(env().NEXT_PUBLIC_APP_URL).host}/${membership.tenant.slug}`;
  return (
    <>
      <PageHeader title="Nuevo servicio" />
      <EventTypeForm
        publicBase={base}
        defaults={{
          title: "",
          slug: "",
          description: "",
          price: "",
          durationMinutes: "30",
          locationType: "in_person",
          locationValue: "",
          bufferBeforeMinutes: "0",
          bufferAfterMinutes: "0",
          minNoticeHours: "2",
          maxDaysAhead: "60",
          slotIntervalMinutes: "",
          active: true,
        }}
      />
    </>
  );
}
