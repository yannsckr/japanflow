'use strict';
const { HttpsError } = require('firebase-functions/v2/https');
function assertTestRiderAccess(actor, target) {
  if (
    target === 'emp-1794837590732' &&
    !['emp-1786105180740', 'emp-1794837590732'].includes(actor)
  ) {
    throw new HttpsError('permission-denied', 'Motoboy de teste restrito.');
  }
}
module.exports = { assertTestRiderAccess };
