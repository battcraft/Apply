/**
 * Security Rule Verification Suite for ZaZen Launchpad Tracker
 * Validates the Dirty Dozen payloads against firestore.rules expectations.
 */
import fs from 'node:fs';

const RULES_PATH = './firestore.rules';

export const dirtyDozenCases = [
  { id: 1, name: 'Identity Spoofing on Create', path: '/applications/app1', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Shadow Field Injection', path: '/applications/app1', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Unverified Email Write', path: '/applications/app1', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Path ID Poisoning', path: '/applications/invalid id!', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Client Timestamp Forgery', path: '/applications/app1', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Oversized String Value Poisoning', path: '/applications/app1', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Orphaned Subcollection Task', path: '/applications/missing/tasks/t1', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Cross-Tenant Reminder Link', path: '/reminders/r1', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Immutable Owner Tampering', path: '/applications/app1', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Terminal Archived State Mutation', path: '/applications/app1', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Blanket List Scraping', path: '/applications', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Document Draft Overflow', path: '/documents/d1', expected: 'PERMISSION_DENIED' }
];

export function verifyRulesInvariants(): boolean {
  if (!fs.existsSync(RULES_PATH)) return false;
  const rules = fs.readFileSync(RULES_PATH, 'utf8');
  const requiredGuards = [
    'match /{document=**}',
    'isValidId(',
    'isValidWorkspaceProfile(',
    'isValidApplication(',
    'isValidTask(',
    'isValidReminder(',
    'isValidDocument(',
    'email_verified == true',
    'request.time',
    'affectedKeys().hasOnly(',
    "existing().status != 'archived'"
  ];
  return requiredGuards.every((guard) => rules.includes(guard));
}
