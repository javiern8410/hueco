import {
  type ConsentEvent,
  ConsentLinkError,
  ConsentRequestError,
  canResend,
  consentText,
  requestExpired,
  teamCanAsk,
} from "../domain/consent";
import {
  type Contact,
  ContactNotFoundError,
  ContactRestrictedError,
} from "../domain/contact";
import type {
  ActivityRepository,
  BookingNotifier,
  Clock,
  ConsentRepository,
  ContactRepository,
  IdGenerator,
  TenantContext,
  TokenGenerator,
} from "./ports";

export interface ConsentDeps {
  contacts: ContactRepository;
  consents: ConsentRepository;
  activity: ActivityRepository;
  notifier: BookingNotifier;
  clock: Clock;
  ids: IdGenerator;
  tokens: TokenGenerator;
}

export function makeConsent(deps: ConsentDeps) {
  const { contacts, consents, activity, notifier, clock, ids } = deps;

  const add = (
    contact: Contact,
    event: Pick<ConsentEvent, "kind" | "source"> & Partial<ConsentEvent>,
  ) =>
    consents.record({
      text: null,
      token: null,
      actorName: null,
      email: contact.email,
      ...event,
      id: ids.next(),
      tenantId: contact.tenantId,
      contactId: contact.id,
      createdAt: clock.now(),
    });

  const log = (
    contact: Contact,
    action: "consent_requested" | "consent_given" | "consent_withdrawn",
    detail: string,
    actor: TenantContext["actor"] = null,
  ) =>
    activity.record({
      id: ids.next(),
      tenantId: contact.tenantId,
      contactId: contact.id,
      actor: actor ?? null,
      action,
      detail,
      createdAt: clock.now(),
    });

  const lastRequest = async (contact: Contact) =>
    (await consents.listByContact(contact.tenantId, contact.id)).find(
      (event) => event.kind === "requested" && event.email === contact.email,
    );

  async function request(
    tenant: TenantContext,
    contact: Contact,
    source: "online" | "panel",
    detail: string,
  ) {
    const token = deps.tokens.next();
    await add(contact, {
      kind: "requested",
      source,
      text: consentText(tenant.name),
      token,
      actorName: tenant.actor?.name ?? null,
    });
    await log(contact, "consent_requested", detail, tenant.actor);
    await notifier.consentRequested({ contact, tenant, token });
  }

  async function byToken(token: string) {
    const event = token ? await consents.findByToken(token) : null;
    const contact = event
      ? await contacts.findById(event.tenantId, event.contactId)
      : null;
    // A link is for one address: a corrected email needs its own answer.
    if (!event || !contact || contact.email !== event.email)
      throw new ConsentLinkError("not_found");
    return { event, contact };
  }

  async function withdraw(
    contact: Contact,
    source: "panel" | "email",
    detail: string,
    actor: TenantContext["actor"] = null,
  ) {
    if (!contact.marketingConsent.given) return;
    await contacts.setConsent(contact.tenantId, contact.id, {
      given: false,
      at: clock.now(),
      source,
    });
    await add(contact, {
      kind: "withdrawn",
      source,
      actorName: actor?.name ?? null,
    });
    await log(contact, "consent_withdrawn", detail, actor);
  }

  /** An old link must not undo a later "no". */
  const answerable = (event: ConsentEvent, contact: Contact) => {
    const answeredAt = contact.marketingConsent.at;
    return (
      !requestExpired(event, clock.now()) &&
      (!answeredAt || answeredAt < event.createdAt)
    );
  };

  return {
    /**
     * Ticked when booking online. Anyone can type someone else's email, so it
     * only counts once confirmed from that inbox.
     */
    async requestOnline(tenant: TenantContext, contact: Contact) {
      if (contact.marketingConsent.given || contact.restrictedAt) return;
      if (!canResend(await lastRequest(contact), clock.now())) return;
      await request(tenant, contact, "online", "Marcó la casilla al reservar");
    },

    /** The client told the team they want them: they confirm by email. */
    async requestByTeam(tenant: TenantContext, id: string) {
      const contact = await contacts.findById(tenant.id, id);
      if (!contact) throw new ContactNotFoundError();
      if (contact.restrictedAt) throw new ContactRestrictedError();
      if (!contact.email) throw new ConsentRequestError("no_email");
      if (contact.marketingConsent.given)
        throw new ConsentRequestError("already_given");
      if (!teamCanAsk(await lastRequest(contact), clock.now()))
        throw new ConsentRequestError("asked_recently");
      await request(tenant, contact, "panel", "Se lo dijo al equipo");
    },

    async withdrawByTeam(tenant: TenantContext, id: string) {
      const contact = await contacts.findById(tenant.id, id);
      if (!contact) throw new ContactNotFoundError();
      await withdraw(
        contact,
        "panel",
        "Registrado por el equipo",
        tenant.actor,
      );
    },

    /** What the client's link shows. */
    async forLink(token: string) {
      const { event, contact } = await byToken(token);
      const { given } = contact.marketingConsent;
      return {
        tenantId: event.tenantId,
        text: event.text ?? "",
        given,
        canConfirm: !given && answerable(event, contact),
      };
    },

    async confirmByLink(token: string) {
      const { event, contact } = await byToken(token);
      if (contact.marketingConsent.given) return;
      if (!answerable(event, contact)) throw new ConsentLinkError("expired");
      await contacts.setConsent(contact.tenantId, contact.id, {
        given: true,
        at: clock.now(),
        source: event.source,
      });
      await add(contact, {
        kind: "confirmed",
        source: "email",
        text: event.text,
      });
      await log(contact, "consent_given", "Confirmado desde su correo");
    },

    /** From the email, without signing in (LSSI-CE art. 22.1). */
    async withdrawByLink(token: string) {
      const { contact } = await byToken(token);
      await withdraw(contact, "email", "Desde su enlace de baja");
    },
  };
}
