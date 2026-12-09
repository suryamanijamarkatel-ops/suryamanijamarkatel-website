/**
 * Firestore Security Rules Test Specification (Dirty Dozen Adversarial Suite)
 * Verifies Identity, Integrity, PII Isolation, and Sequential Video Access invariants.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  collection: string;
  operation: 'create' | 'update' | 'get' | 'list';
  expected: 'PERMISSION_DENIED';
  description: string;
}

export const DIRTY_DOZEN_TESTS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Privilege Escalation on Signup',
    collection: 'users/stu1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Non-admin user attempts to create profile with role: "admin" and accessStatus: "approved".',
  },
  {
    id: 2,
    name: 'Self-Approval Update',
    collection: 'users/stu1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    description: 'Student attempts to update own accessStatus from "none" to "approved".',
  },
  {
    id: 3,
    name: 'Role Tampering Update',
    collection: 'users/stu1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    description: 'Student attempts to elevate own role to "instructor".',
  },
  {
    id: 4,
    name: 'Shadow Field Injection',
    collection: 'payments/pay1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Student injects extra ghost field isVerified: true into payment payload.',
  },
  {
    id: 5,
    name: 'Pre-Approved Payment Forgery',
    collection: 'payments/pay2',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Student creates payment with status: "approved" instead of "pending".',
  },
  {
    id: 6,
    name: 'Student Approving Own Payment',
    collection: 'payments/pay1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    description: 'Student attempts to update payment status to "approved".',
  },
  {
    id: 7,
    name: 'PII Snooping',
    collection: 'users/stuB/private/info',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    description: 'Student A attempts to read Student B private contact info.',
  },
  {
    id: 8,
    name: 'Cross-User Payment Listing',
    collection: 'payments',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    description: 'Student A queries /payments without userId == request.auth.uid constraint.',
  },
  {
    id: 9,
    name: 'Unpaid Video Scraping (Get)',
    collection: 'lessonMedia/lesson-02',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    description: 'Student with accessStatus != "approved" attempts to read lessonMedia.',
  },
  {
    id: 10,
    name: 'Sequential Skip Attempt',
    collection: 'lessonMedia/lesson-05',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    description: 'Approved student with 0 completed lessons tries to read lesson 5 media directly.',
  },
  {
    id: 11,
    name: 'ID Poisoning / Oversized Payload',
    collection: 'payments/invalid$id',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Attacker attempts write with invalid document ID characters or oversized remarks.',
  },
  {
    id: 12,
    name: 'Unverified Email Spoof',
    collection: 'courseSettings/main',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    description: 'Token with admin email but email_verified: false attempts admin mutation.',
  },
];
