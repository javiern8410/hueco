"use server";

import { revalidatePath } from "next/cache";
import { panelContext } from "@/lib/panel-context";
import {
  BookingNotCancellableError,
  BookingNotFoundError,
  booking,
} from "@/modules/scheduling";

export async function cancelBookingAction(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const reason = String(formData.get("reason") ?? "") || null;
  try {
    await booking().cancelByTenant(await panelContext(), id, reason);
  } catch (error) {
    // Already cancelled, in the past or not ours: the list refresh shows the truth.
    if (
      !(
        error instanceof BookingNotCancellableError ||
        error instanceof BookingNotFoundError
      )
    )
      throw error;
  }
  revalidatePath("/panel");
  revalidatePath(`/panel/citas/${id}`);
  revalidatePath("/panel/clientes", "layout");
}
