'use strict';
const { saoPauloDay } = require('./motoboyJourneyCore.cjs');
function canManage(link, user) {
  if (!link?.user_id || link.active === false || !user || user.active === false) return false;
  if (link.role === 'admin') return true;
  const username = String(user.username || '')
    .trim()
    .toLowerCase()
    .replace(/_+$/, '');
  return (
    link.user_id !== 'emp-12' &&
    username !== 'william' &&
    Array.isArray(user.sectors) &&
    user.sectors.includes('expedicao')
  );
}
function schedule(day, time, now) {
  if (
    typeof day !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
    saoPauloDay(day) !== day ||
    day <= saoPauloDay(now)
  )
    return null;
  if (typeof time !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  const date = new Date(day + 'T' + time + ':00-03:00');
  return Number.isFinite(date.getTime()) && saoPauloDay(date) === day ? date.toISOString() : null;
}
function matches(entry, ride, entryId) {
  return (
    entry?.backlog_status === 'waiting' &&
    ride?.status === 'backlog' &&
    ride.backlog_entry_id === entryId &&
    ride.assigned_to === entry.original_user_id &&
    ride.report_summary_only !== true
  );
}
module.exports = { canManage, schedule, matches };
