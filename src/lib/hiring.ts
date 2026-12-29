export interface HiringManager {
  id: string;
  name: string;
  title: string;
  hub: "Madrid" | "London";
  timezoneLabel: "CET" | "GMT";
}

export interface CalendarSlotView {
  id: string;
  startsAt: string;
  endsAt: string;
  label: string;
  timezoneLabel: "CET" | "GMT";
  status: "BUSY" | "FREE" | "PROVISIONAL_HOLD";
}

export const HIRING_MANAGERS: HiringManager[] = [
  {
    id: "HM-MAD-01",
    name: "Elena Morales",
    title: "Retail Hub Director, Madrid",
    hub: "Madrid",
    timezoneLabel: "CET",
  },
  {
    id: "HM-LON-01",
    name: "David Thornton",
    title: "Head of Branch Banking, London",
    hub: "London",
    timezoneLabel: "GMT",
  },
  {
    id: "HM-MAD-02",
    name: "Sofia Navarro",
    title: "Wealth & Retail Lead, Madrid",
    hub: "Madrid",
    timezoneLabel: "CET",
  },
];

const AVAILABILITY: Record<string, CalendarSlotView[]> = {
  "HM-MAD-01": [
    { id: "HM-MAD-01-S1", startsAt: "2026-01-13T09:00:00+01:00", endsAt: "2026-01-13T09:45:00+01:00", label: "Tue 13 Jan · 09:00", timezoneLabel: "CET", status: "BUSY" },
    { id: "HM-MAD-01-S2", startsAt: "2026-01-13T11:00:00+01:00", endsAt: "2026-01-13T11:45:00+01:00", label: "Tue 13 Jan · 11:00", timezoneLabel: "CET", status: "FREE" },
    { id: "HM-MAD-01-S3", startsAt: "2026-01-14T10:00:00+01:00", endsAt: "2026-01-14T10:45:00+01:00", label: "Wed 14 Jan · 10:00", timezoneLabel: "CET", status: "FREE" },
    { id: "HM-MAD-01-S4", startsAt: "2026-01-14T15:00:00+01:00", endsAt: "2026-01-14T15:45:00+01:00", label: "Wed 14 Jan · 15:00", timezoneLabel: "CET", status: "BUSY" },
    { id: "HM-MAD-01-S5", startsAt: "2026-01-15T09:30:00+01:00", endsAt: "2026-01-15T10:15:00+01:00", label: "Thu 15 Jan · 09:30", timezoneLabel: "CET", status: "FREE" },
    { id: "HM-MAD-01-S6", startsAt: "2026-01-15T16:00:00+01:00", endsAt: "2026-01-15T16:45:00+01:00", label: "Thu 15 Jan · 16:00", timezoneLabel: "CET", status: "FREE" },
  ],
  "HM-LON-01": [
    { id: "HM-LON-01-S1", startsAt: "2026-01-13T09:00:00+00:00", endsAt: "2026-01-13T09:45:00+00:00", label: "Tue 13 Jan · 09:00", timezoneLabel: "GMT", status: "FREE" },
    { id: "HM-LON-01-S2", startsAt: "2026-01-13T13:00:00+00:00", endsAt: "2026-01-13T13:45:00+00:00", label: "Tue 13 Jan · 13:00", timezoneLabel: "GMT", status: "BUSY" },
    { id: "HM-LON-01-S3", startsAt: "2026-01-14T10:00:00+00:00", endsAt: "2026-01-14T10:45:00+00:00", label: "Wed 14 Jan · 10:00", timezoneLabel: "GMT", status: "FREE" },
    { id: "HM-LON-01-S4", startsAt: "2026-01-14T16:00:00+00:00", endsAt: "2026-01-14T16:45:00+00:00", label: "Wed 14 Jan · 16:00", timezoneLabel: "GMT", status: "BUSY" },
    { id: "HM-LON-01-S5", startsAt: "2026-01-15T11:00:00+00:00", endsAt: "2026-01-15T11:45:00+00:00", label: "Thu 15 Jan · 11:00", timezoneLabel: "GMT", status: "FREE" },
    { id: "HM-LON-01-S6", startsAt: "2026-01-15T15:00:00+00:00", endsAt: "2026-01-15T15:45:00+00:00", label: "Thu 15 Jan · 15:00", timezoneLabel: "GMT", status: "FREE" },
  ],
  "HM-MAD-02": [
    { id: "HM-MAD-02-S1", startsAt: "2026-01-13T10:00:00+01:00", endsAt: "2026-01-13T10:45:00+01:00", label: "Tue 13 Jan · 10:00", timezoneLabel: "CET", status: "FREE" },
    { id: "HM-MAD-02-S2", startsAt: "2026-01-13T14:00:00+01:00", endsAt: "2026-01-13T14:45:00+01:00", label: "Tue 13 Jan · 14:00", timezoneLabel: "CET", status: "BUSY" },
    { id: "HM-MAD-02-S3", startsAt: "2026-01-14T09:00:00+01:00", endsAt: "2026-01-14T09:45:00+01:00", label: "Wed 14 Jan · 09:00", timezoneLabel: "CET", status: "FREE" },
    { id: "HM-MAD-02-S4", startsAt: "2026-01-14T12:00:00+01:00", endsAt: "2026-01-14T12:45:00+01:00", label: "Wed 14 Jan · 12:00", timezoneLabel: "CET", status: "FREE" },
    { id: "HM-MAD-02-S5", startsAt: "2026-01-15T11:30:00+01:00", endsAt: "2026-01-15T12:15:00+01:00", label: "Thu 15 Jan · 11:30", timezoneLabel: "CET", status: "BUSY" },
    { id: "HM-MAD-02-S6", startsAt: "2026-01-16T10:00:00+01:00", endsAt: "2026-01-16T10:45:00+01:00", label: "Fri 16 Jan · 10:00", timezoneLabel: "CET", status: "FREE" },
  ],
};

export function resolveHiringManager(input: string): HiringManager | null {
  const value = input.trim().toLowerCase();
  if (!value) return null;
  return (
    HIRING_MANAGERS.find((manager) => manager.id.toLowerCase() === value) ??
    HIRING_MANAGERS.find((manager) => manager.name.toLowerCase() === value) ??
    HIRING_MANAGERS.find((manager) => value.includes(manager.name.toLowerCase())) ??
    null
  );
}

export function calendarFor(manager: HiringManager): CalendarSlotView[] {
  return (AVAILABILITY[manager.id] ?? []).map((slot) => ({ ...slot }));
}
