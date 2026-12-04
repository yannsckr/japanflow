'use strict';
function isExclusiveTask(links, rideId) {
  return Array.isArray(links?.docs) && links.docs.length === 1 && links.docs[0].id === rideId;
}
function isSameClose(journey, photoPath, odometer) {
  return Boolean(
    journey?.ended_at &&
    journey.end_photo_recorded === true &&
    typeof photoPath === 'string' &&
    photoPath.length > 0 &&
    journey.end_photo_path === photoPath &&
    typeof odometer === 'number' &&
    Number.isFinite(odometer) &&
    journey.end_odometer === odometer &&
    typeof journey.odometer_km === 'number' &&
    Number.isFinite(journey.odometer_km) &&
    journey.odometer_km >= 0
  );
}
module.exports = { isExclusiveTask, isSameClose };
