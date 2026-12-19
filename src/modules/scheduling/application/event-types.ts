import {
  type EventType,
  type EventTypeInput,
  InvalidEventTypeError,
  parseEventType,
} from "../domain/event-type";
import type { Clock, EventTypeRepository, IdGenerator } from "./ports";

export class EventTypeNotFoundError extends Error {
  constructor() {
    super("Event type not found");
    this.name = "EventTypeNotFoundError";
  }
}

export function makeEventTypes(deps: {
  eventTypes: EventTypeRepository;
  clock: Clock;
  ids: IdGenerator;
}) {
  const { eventTypes, clock, ids } = deps;

  async function ensureFreeSlug(
    tenantId: string,
    slug: string,
    exceptId?: string,
  ) {
    if (await eventTypes.slugTaken(tenantId, slug, exceptId)) {
      throw new InvalidEventTypeError({
        slug: "Ya tienes otro servicio con esta dirección",
      });
    }
  }

  return {
    list: (tenantId: string) => eventTypes.listByTenant(tenantId),

    async get(tenantId: string, id: string): Promise<EventType> {
      const found = await eventTypes.findById(tenantId, id);
      if (!found) throw new EventTypeNotFoundError();
      return found;
    },

    async create(tenantId: string, input: EventTypeInput): Promise<EventType> {
      const data = parseEventType(input);
      await ensureFreeSlug(tenantId, data.slug);
      const eventType: EventType = {
        ...data,
        id: ids.next(),
        tenantId,
        createdAt: clock.now(),
      };
      await eventTypes.save(eventType);
      return eventType;
    },

    async update(
      tenantId: string,
      id: string,
      input: EventTypeInput,
    ): Promise<EventType> {
      const current = await eventTypes.findById(tenantId, id);
      if (!current) throw new EventTypeNotFoundError();
      const data = parseEventType(input);
      await ensureFreeSlug(tenantId, data.slug, id);
      const updated: EventType = { ...current, ...data };
      await eventTypes.save(updated);
      return updated;
    },

    async remove(tenantId: string, id: string): Promise<void> {
      await eventTypes.delete(tenantId, id);
    },
  };
}
