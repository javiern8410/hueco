import {
  type BlockedRecord,
  type BlockReason,
  blockedPayload,
  destroyDate,
} from "../domain/blocking";
import type { Clock, IdGenerator, Sealer } from "./ports";

/** Builds the sealed copy of what is about to be erased or corrected. */
export const makeBlocker =
  (deps: { sealer: Sealer; clock: Clock; ids: IdGenerator }) =>
  (
    tenantId: string,
    reason: BlockReason,
    data: Parameters<typeof blockedPayload>[0],
  ): BlockedRecord => {
    const blockedAt = deps.clock.now();
    return {
      id: deps.ids.next(),
      tenantId,
      reason,
      payload: deps.sealer.seal(blockedPayload(data)),
      blockedAt,
      destroyAt: destroyDate(blockedAt),
    };
  };
