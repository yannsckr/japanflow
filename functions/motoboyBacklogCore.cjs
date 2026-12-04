'use strict';
const { createHash } = require('node:crypto');
const { saoPauloDay } = require('./motoboyJourneyCore.cjs');

function shouldCarryRide(ride, userId, day) {
  if (!ride || ride.assigned_to !== userId || ride.report_summary_only === true) return false;
  if (!['pending', 'accepted', 'pending_approval'].includes(ride.status)) return false;
  const scheduled = saoPauloDay(ride.scheduled_for);
  return ride.status === 'accepted' || !scheduled || scheduled <= day;
}

function originDay(ride) {
  return (
    saoPauloDay(ride.scheduled_for) ||
    saoPauloDay(ride.assigned_at) ||
    saoPauloDay(ride.created_at) ||
    null
  );
}

function entryId(journeyId, rideId) {
  return createHash('sha256')
    .update(JSON.stringify([journeyId, rideId]))
    .digest('hex');
}

function linkedTaskId(ride) {
  const id = ride.task_id;
  return typeof id === 'string' && /^[\w-]{1,180}$/.test(id) && id !== ride.source_order_task_id
    ? id
    : null;
}

module.exports = { shouldCarryRide, originDay, entryId, linkedTaskId };
