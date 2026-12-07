/**
 * Shift calendar for a 3x8 plant.
 *
 * Everything here is pure: given a timestamp and a UTC offset it returns the same
 * shift every time. Risk ranking and the brief depend on "which shift owns this
 * hour", so this stays deterministic instead of trusting the Jira user's locale.
 */

export const DEFAULT_SHIFTS = [
  { id: 'A', name: 'Day', startHour: 6, endHour: 14 },
  { id: 'B', name: 'Swing', startHour: 14, endHour: 22 },
  { id: 'C', name: 'Night', startHour: 22, endHour: 6 },
];

/** Plant local hour (0-23) for an instant. */
export function localHour(now, tzOffsetMinutes) {
  const utcMs = now.getTime() + now.getTimezoneOffset() * 60_000;
  const local = new Date(utcMs + tzOffsetMinutes * 60_000);
  return { hour: local.getHours(), minute: local.getMinutes(), date: local };
}

function contains(shifts, id) {
  return shifts.some((s) => s.id === id);
}

/** The shift that owns this instant. */
export function shiftAt(now, shifts = DEFAULT_SHIFTS, tzOffsetMinutes = 540) {
  const { hour } = localHour(now, tzOffsetMinutes);
  const found = shifts.find((s) =>
    s.startHour < s.endHour
      ? hour >= s.startHour && hour < s.endHour
      : hour >= s.startHour || hour < s.endHour,
  );
  // A misconfigured table must not crash a handoff: fall back to the first shift.
  return found ?? shifts[0];
}

/** The shift that takes over when `shift` ends. */
export function nextShift(shift, shifts = DEFAULT_SHIFTS) {
  const i = shifts.findIndex((s) => s.id === shift.id);
  return shifts[(i + 1) % shifts.length];
}

/** Start and end instants of a shift containing (or following) `now`. */
export function shiftWindow(shift, now, tzOffsetMinutes = 540) {
  const { hour, date } = localHour(now, tzOffsetMinutes);
  const start = new Date(date);
  start.setHours(shift.startHour, 0, 0, 0);

  if (shift.startHour > shift.endHour && hour < shift.endHour) {
    // Night shift, and we are in the part of it that falls after midnight.
    start.setDate(start.getDate() - 1);
  }
  // Otherwise `start` is today at startHour: either the shift is running now,
  // or it is the next occurrence of that shift.
  const end = new Date(start);
  end.setHours(end.getHours() + ((shift.endHour - shift.startHour + 24) % 24 || 24));
  return { start, end };
}

/** Stable key for a shift, used for labels and for repeat detection. */
/** Resolve a caller-supplied shift id ("b", "B", "swing") to a shift object. */
export function resolveShift(text, shifts = DEFAULT_SHIFTS) {
  if (!text) return null;
  const t = String(text).trim().toLowerCase();
  return (
    shifts.find((s) => s.id.toLowerCase() === t) ??
    shifts.find((s) => s.name.toLowerCase() === t) ??
    (contains(shifts, t.toUpperCase()) ? shifts.find((s) => s.id === t.toUpperCase()) : null)
  );
}
