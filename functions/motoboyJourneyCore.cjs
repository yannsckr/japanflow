'use strict';

function saoPauloDay(value) {
  if (value == null || value === '') return null;

  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const parsed = new Date(value + 'T00:00:00.000Z');
    return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
      ? value
      : null;
  }

  if (typeof value === 'string') {
    // Reject ambiguous local timestamps and invalid calendar days.
    if (
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/i.test(value) ||
      !saoPauloDay(value.slice(0, 10))
    )
      return null;
  }

  let date = null;

  if (value instanceof Date) {
    date = value;
  } else if (typeof value.toDate === 'function') {
    try {
      date = value.toDate();
    } catch {
      return null;
    }
  } else if (typeof value === 'string' || typeof value === 'number') {
    date = new Date(value);
  }

  if (!(date instanceof Date) || !Number.isFinite(date.getTime())) return null;

  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));

  return `${values.year}-${values.month}-${values.day}`;
}

function operationalDay(ride) {
  return saoPauloDay(ride?.scheduled_for) || saoPauloDay(ride?.created_at);
}

function isOpenRideForDay(ride, userId, day) {
  if (!ride || ride.assigned_to !== userId) return false;

  if (ride.status === 'accepted') return true;
  if (ride.status !== 'pending') return false;

  const scheduled = saoPauloDay(ride.scheduled_for);
  const assigned = saoPauloDay(ride.assigned_at);
  const created = saoPauloDay(ride.created_at);

  const invalid = (raw, parsed) => raw != null && raw !== '' && !parsed;
  if (
    invalid(ride.scheduled_for, scheduled) ||
    invalid(ride.assigned_at, assigned) ||
    invalid(ride.created_at, created)
  )
    return true;
  if (scheduled && scheduled > day) return false;
  if (scheduled === day || assigned === day) return true;

  const reference = scheduled || assigned || created;

  if (!reference) return true;

  // Only a valid explicit future schedule exempts a future pending ride.
  return reference >= day;
}

module.exports = { saoPauloDay, operationalDay, isOpenRideForDay };
