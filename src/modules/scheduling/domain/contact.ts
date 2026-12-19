// Domain: pure TypeScript. A client of the tenant (the CRM side).

export interface Contact {
  readonly id: string;
  readonly tenantId: string;
  readonly email: string;
  readonly name: string;
  readonly phone: string | null;
  readonly notes: string | null;
  readonly createdAt: Date;
}

export interface ContactSummary extends Contact {
  readonly bookingsCount: number;
  readonly lastBookingAt: Date | null;
  readonly nextBookingAt: Date | null;
}

export class ContactNotFoundError extends Error {
  constructor() {
    super("Contact not found");
    this.name = "ContactNotFoundError";
  }
}

export const MAX_NOTES_LENGTH = 5000;
