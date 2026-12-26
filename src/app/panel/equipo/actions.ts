"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireMembership } from "@/auth/session";
import { type FormState, formValues } from "@/lib/form";
import { panelContext } from "@/lib/panel-context";
import {
  eventTypes,
  InvalidResourceError,
  InvalidScheduleError,
  InvalidTimeOffError,
  LastResourceError,
  type ResourceField,
  ResourceNotFoundError,
  resources,
} from "@/modules/scheduling";
import { canManage, ForbiddenError, tenants } from "@/modules/tenancy";

/** Owners and admins only, with the member named in the business's log. */
async function managerContext() {
  const { membership } = await requireMembership();
  if (!canManage(membership.role)) throw new ForbiddenError();
  return panelContext();
}

function refresh(id?: string) {
  revalidatePath("/panel/equipo");
  if (id) revalidatePath(`/panel/equipo/${id}`);
  // Free times and the booking forms depend on resources.
  revalidatePath("/panel");
  revalidatePath("/panel/citas/nueva");
}

const citas = (n: number) => (n === 1 ? "1 cita" : `${n} citas`);

export type ResourceState = FormState<ResourceField>;

/** Whether clients pick who attends them on the booking page. */
export async function setClientChoiceAction(formData: FormData) {
  const { membership } = await requireMembership();
  await tenants.setClientsChooseResource(
    membership,
    formData.get("clientsChoose") === "on",
  );
  revalidatePath("/panel/equipo");
  redirect("/panel/equipo?eleccion=1");
}

export async function createResourceAction(
  _prev: ResourceState,
  formData: FormData,
): Promise<ResourceState> {
  const tenant = await managerContext();
  const values = formValues(formData);
  try {
    const created = await resources.create(tenant, {
      name: values.name ?? "",
      kind: values.kind ?? "",
    });
    refresh();
    // The second active one turns on "¿Con quién?": the names go public.
    const active = (await resources.list(tenant)).filter((r) => r.active);
    const goesPublic = tenant.clientsChooseResource && active.length === 2;
    return {
      status: "ok",
      message: goesPublic
        ? `${created.name} añadido. Ya tienes más de un puesto: tus clientes verán «¿Con quién?» y estos nombres en tu página de reservas. Avisa a tu equipo o desactívalo en «En tu página de reservas».`
        : `${created.name} añadido.`,
    };
  } catch (error) {
    if (error instanceof InvalidResourceError)
      return {
        status: "error",
        message: "Revisa los campos marcados.",
        fields: error.fields,
        values,
      };
    throw error;
  }
}

export async function updateResourceAction(
  _prev: ResourceState,
  formData: FormData,
): Promise<ResourceState> {
  const tenant = await managerContext();
  const values = formValues(formData);
  const id = values.id ?? "";
  try {
    await resources.update(tenant, id, {
      name: values.name ?? "",
      kind: values.kind ?? "",
    });
  } catch (error) {
    if (error instanceof InvalidResourceError)
      return {
        status: "error",
        message: "Revisa los campos marcados.",
        fields: error.fields,
        values,
      };
    if (error instanceof ResourceNotFoundError) redirect("/panel/equipo");
    throw error;
  }
  refresh(id);
  return { status: "ok", message: "Guardado." };
}

export async function moveResourceAction(formData: FormData) {
  const tenant = await managerContext();
  const id = String(formData.get("id") ?? "");
  await resources.move(tenant, id, formData.get("step") === "up" ? -1 : 1);
  refresh();
}

export type RemoveState = FormState;

/** Deletes a resource never used; otherwise deactivates it. */
export async function removeResourceAction(
  _prev: RemoveState,
  formData: FormData,
): Promise<RemoveState> {
  const tenant = await managerContext();
  const id = String(formData.get("id") ?? "");
  let result: Awaited<ReturnType<typeof resources.remove>>;
  try {
    result = await resources.remove(tenant, id);
  } catch (error) {
    if (error instanceof LastResourceError)
      return {
        status: "error",
        message:
          "Es el único puesto activo. Añade otro antes de darlo de baja: sin puestos no se pueden reservar citas.",
      };
    if (error instanceof ResourceNotFoundError) redirect("/panel/equipo");
    throw error;
  }
  refresh(id);
  if (result.outcome === "deleted") redirect("/panel/equipo?eliminado=1");
  return {
    status: "ok",
    message:
      result.pending > 0
        ? `Dado de baja. Ya no recibe citas nuevas, pero tiene ${citas(result.pending)} pendientes: no se cancelan. Cámbialas de puesto o cancélalas desde Citas.`
        : "Dado de baja. Ya no recibe citas nuevas.",
  };
}

export async function reactivateResourceAction(formData: FormData) {
  const tenant = await managerContext();
  const id = String(formData.get("id") ?? "");
  await resources.reactivate(tenant, id).catch((error) => {
    if (!(error instanceof ResourceNotFoundError)) throw error;
  });
  refresh(id);
}

const scheduleSchema = z.object({
  days: z.array(
    z.object({
      weekday: z.number(),
      ranges: z.array(z.object({ start: z.string(), end: z.string() })),
    }),
  ),
});

export type ResourceScheduleState = FormState;

export async function saveResourceScheduleAction(
  _prev: ResourceScheduleState,
  formData: FormData,
): Promise<ResourceScheduleState> {
  const tenant = await managerContext();
  const id = String(formData.get("id") ?? "");
  let payload: z.infer<typeof scheduleSchema>;
  try {
    payload = scheduleSchema.parse(
      JSON.parse(String(formData.get("schedule") ?? "")),
    );
  } catch {
    return {
      status: "error",
      message: "No hemos podido leer el horario. Recarga la página.",
    };
  }
  try {
    await resources.setSchedule(tenant, id, payload);
  } catch (error) {
    if (error instanceof InvalidScheduleError)
      return { status: "error", message: error.reason };
    if (error instanceof ResourceNotFoundError) redirect("/panel/equipo");
    throw error;
  }
  refresh(id);
  return { status: "ok", message: "Horario guardado." };
}

/** Back to the business's hours. */
export async function clearResourceScheduleAction(formData: FormData) {
  const tenant = await managerContext();
  const id = String(formData.get("id") ?? "");
  await resources.setSchedule(tenant, id, null).catch((error) => {
    if (!(error instanceof ResourceNotFoundError)) throw error;
  });
  refresh(id);
}

export type TimeOffState = FormState<"startsOn">;

export async function addTimeOffAction(
  _prev: TimeOffState,
  formData: FormData,
): Promise<TimeOffState> {
  const tenant = await managerContext();
  const values = formValues(formData);
  const id = values.id ?? "";
  try {
    const { bookings } = await resources.addTimeOff(tenant, id, {
      startsOn: values.startsOn ?? "",
      endsOn: values.endsOn ?? "",
      note: values.note ?? "",
    });
    refresh(id);
    return {
      status: "ok",
      message:
        bookings > 0
          ? `Guardado. Esos días tenía ${citas(bookings)}: no se cancelan. Cámbialas de puesto o cancélalas desde Citas.`
          : "Guardado. Esos días no recibe citas.",
    };
  } catch (error) {
    if (error instanceof InvalidTimeOffError)
      return {
        status: "error",
        message: `${error.reason}.`,
        fields: { startsOn: error.reason },
        values,
      };
    if (error instanceof ResourceNotFoundError) redirect("/panel/equipo");
    throw error;
  }
}

export async function removeTimeOffAction(formData: FormData) {
  const tenant = await managerContext();
  await resources.removeTimeOff(
    tenant,
    String(formData.get("timeOffId") ?? ""),
  );
  refresh(String(formData.get("id") ?? ""));
}

export type ServicesState = FormState;

export async function saveServicesAction(
  _prev: ServicesState,
  formData: FormData,
): Promise<ServicesState> {
  const tenant = await managerContext();
  const id = String(formData.get("id") ?? "");
  const chosen = formData.getAll("service").map(String);
  if (chosen.length === 0)
    return {
      status: "error",
      message:
        "Marca al menos un servicio. Si este puesto ya no atiende, dalo de baja.",
    };
  const all = (await eventTypes.list(tenant.id)).map((e) => e.id);
  try {
    await resources.setServices(tenant, id, chosen, all);
  } catch (error) {
    if (error instanceof ResourceNotFoundError) redirect("/panel/equipo");
    throw error;
  }
  refresh(id);
  return { status: "ok", message: "Servicios guardados." };
}
