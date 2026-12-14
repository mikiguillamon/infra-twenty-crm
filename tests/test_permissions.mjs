// Run from packages/twenty-front in a patched checkout.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import test from 'node:test';

const require = createRequire(resolve('package.json'));
const { fastDeepEqual } = require('twenty-shared/utils');

test('permission comparison detects access changes throughout the snapshot', () => {
  const snapshot = {
    contact: {
      objectMetadataId: 'contact',
      canReadObjectRecords: true,
      canUpdateObjectRecords: true,
      restrictedFields: { email: { canRead: false } },
      rowLevelPermissionPredicates: [{ value: '1' }],
      rowLevelPermissionPredicateGroups: [{ id: 'group', logicalOperator: 'AND' }],
    },
  };
  assert(fastDeepEqual(snapshot, structuredClone(snapshot)));
  assert(!fastDeepEqual(snapshot, {}));
  for (const change of [
    { canReadObjectRecords: false },
    { canUpdateObjectRecords: false },
    { restrictedFields: { email: { canRead: true } } },
    { rowLevelPermissionPredicates: [{ value: 1 }] },
    { rowLevelPermissionPredicateGroups: [{ id: 'group', logicalOperator: 'OR' }] },
  ]) {
    const next = structuredClone(snapshot);
    Object.assign(next.contact, change);
    assert(!fastDeepEqual(snapshot, next));
  }
});
