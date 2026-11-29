// What the owners did about a row of "Do kontaktu" on the Pulpit (owner, 2026-11-29; "Contacts" tab, migration 18):
// - "Skontaktowano" (`contacted`): a contact made today, with an optional note. The row goes away and comes back only
//   when its reason is true again counting from that day (e.g. 30 days with no order since the contact);
// - "Odłóż na 14 dni" (`snoozed`): the row is hidden until a date, nothing recorded about a contact;
// - "Nie przypominaj" (`ignored`, owner, 2026-11-29: "ignore forever, with Przywróć teraz"): never shown again until
//   brought back (e.g. the café closed, or does not want to work with Krak).
// One row per action, for a client or for a place that is not a client yet. Undo = soft delete. Pure: no Google.

import { addDays, isValidDate } from '../../core/dates';

export const CONTACTS_TAB = 'Contacts';
export const CONTACT_COLUMNS = ['client_id', 'place', 'kind', 'date', 'until', 'note'] as const;

/** How long "Odłóż" hides a row. */
export const SNOOZE_DAYS = 14;
/** At most this many characters in a contact's note. */
export const CONTACT_NOTE_MAX = 500;

export type ContactKind = 'contacted' | 'snoozed' | 'ignored';

type Fields = Readonly<Record<string, string>>;

export interface ContactLog {
  readonly id: string;
  readonly row: number;
  /** The client, or '' for a place. */
  readonly clientId: string;
  /** A place that is not a client (as typed on the sample), or ''. */
  readonly place: string;
  /** null when the cell cannot be read (then the row is ignored). */
  readonly kind: ContactKind | null;
  /** YYYY-MM-DD, the day of the action. */
  readonly date: string;
  /** YYYY-MM-DD, until when a snoozed row stays hidden; '' for a contact. */
  readonly until: string;
  readonly note: string;
  readonly createdBy: string;
  readonly deletedAt: string;
  readonly source: Fields;
}

const text = (fields: Fields, name: string) => (fields[name] ?? '').trim();

export function contactFromFields(fields: Fields, row: number): ContactLog {
  const kind = text(fields, 'kind');
  return {
    id: text(fields, 'id'),
    row,
    clientId: text(fields, 'client_id'),
    place: text(fields, 'place'),
    kind: kind === 'contacted' || kind === 'snoozed' || kind === 'ignored' ? kind : null,
    date: text(fields, 'date'),
    until: text(fields, 'until'),
    note: fields['note'] ?? '',
    createdBy: text(fields, 'created_by'),
    deletedAt: text(fields, 'deleted_at'),
    source: fields,
  };
}

/** Who a row of "Do kontaktu" is about: a client's id, or "place:" and the place in small letters. */
export const contactKey = (clientId: string, place: string) => (clientId ? clientId : `place:${place.trim().toLowerCase()}`);

/** The key of a stored action. */
export const keyOf = (c: ContactLog) => contactKey(c.clientId, c.place);

/** The cells of a new action for a row (`clientId` or `place`), made `today`. */
export function contactFields(who: { clientId: string; place: string }, kind: ContactKind, today: string, note = ''): Record<string, string> {
  return {
    client_id: who.clientId,
    place: who.clientId ? '' : who.place.trim(),
    kind,
    date: today,
    until: kind === 'snoozed' ? addDays(today, SNOOZE_DAYS) : '',
    // Every action can have a note (owner, 2026-11-29: "clicking each button should open the notes").
    note: note.trim().slice(0, CONTACT_NOTE_MAX),
  };
}

export interface ContactState {
  /** The last contact made (the newest), if any. */
  readonly lastContact: ContactLog | null;
  /** Hidden until this day (YYYY-MM-DD, the latest snooze still running), or ''. */
  readonly snoozedUntil: string;
  /** The snoozes still running (for "Przywróć teraz", which removes them all). */
  readonly snoozes: readonly ContactLog[];
  /** "Nie przypominaj": while there is one, the row is never shown ("Przywróć teraz" removes them all). */
  readonly ignored: readonly ContactLog[];
}

/** For each key: the last contact and the snooze still running on `today`. Deleted and unreadable rows are ignored. */
export function contactStates(contacts: readonly ContactLog[], today: string): Map<string, ContactState> {
  const states = new Map<string, { lastContact: ContactLog | null; snoozedUntil: string; snoozes: ContactLog[]; ignored: ContactLog[] }>();
  for (const c of contacts) {
    if (c.deletedAt !== '' || c.kind === null || !isValidDate(c.date)) continue;
    const key = keyOf(c);
    const state = states.get(key) ?? { lastContact: null, snoozedUntil: '', snoozes: [], ignored: [] };
    if (c.kind === 'contacted') {
      const last = state.lastContact;
      if (c.date <= today && (!last || c.date > last.date || (c.date === last.date && c.row > last.row))) state.lastContact = c;
    } else if (c.kind === 'ignored') {
      state.ignored.push(c);
    } else if (isValidDate(c.until) && c.until > today) {
      state.snoozes.push(c);
      if (c.until > state.snoozedUntil) state.snoozedUntil = c.until;
    }
    states.set(key, state);
  }
  return states;
}
