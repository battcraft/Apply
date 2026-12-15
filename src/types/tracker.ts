import type { Timestamp } from 'firebase/firestore';

export type ApplicationCategory =
  | 'global_accelerator'
  | 'pitch_competition'
  | 'india_ecosystem';

export type PriorityTier = 'priority_1' | 'priority_2' | 'watchlist';

export type ApplicationStatus =
  | 'researching'
  | 'drafting'
  | 'ready_to_submit'
  | 'submitted'
  | 'interview'
  | 'accepted'
  | 'waitlisted'
  | 'declined'
  | 'closed_watch'
  | 'archived';

export type DeadlineType = 'fixed' | 'rolling' | 'annual_watch' | 'closed';

export type TaskCategory =
  | 'eligibility'
  | 'narrative'
  | 'demo_evidence'
  | 'documents'
  | 'submission'
  | 'follow_up';

export type ReminderUrgency = 'critical' | 'high' | 'normal';

export type VaultDocType =
  | 'pitch_deck'
  | 'one_pager'
  | 'demo_video'
  | 'certificate'
  | 'application_qa'
  | 'financials'
  | 'other';

export type StorageMode =
  | 'bundled_asset'
  | 'external_link'
  | 'local_file'
  | 'text_draft';

export interface WorkspaceProfile {
  ownerId: string;
  companyName: string;
  founderName: string;
  location: string;
  seededRoadmap: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface AcceleratorApplication {
  id: string;
  ownerId: string;
  name: string;
  category: ApplicationCategory;
  location: string;
  termsSummary: string;
  fundingValue: string;
  equityTerms: string;
  priorityTier: PriorityTier;
  status: ApplicationStatus;
  deadlineType: DeadlineType;
  deadlineDate: string;
  cohortWindow: string;
  leadAssetFocus: string;
  portalUrl: string;
  submissionNotes: string;
  checklistCompleted: number;
  checklistTotal: number;
  nextAction: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ApplicationTask {
  id: string;
  ownerId: string;
  applicationId: string;
  title: string;
  dueDate: string;
  completed: boolean;
  category: TaskCategory;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface DeadlineReminder {
  id: string;
  ownerId: string;
  applicationId: string;
  applicationName: string;
  title: string;
  remindAt: string;
  urgency: ReminderUrgency;
  dismissed: boolean;
  notes: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface VaultDocument {
  id: string;
  ownerId: string;
  applicationId: string;
  applicationName: string;
  title: string;
  docType: VaultDocType;
  storageMode: StorageMode;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  externalUrl: string;
  localAssetPath: string;
  localBlobKey: string;
  contentDraft: string;
  versionLabel: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export const FIELD_LIMITS = {
  idMax: 128,
  nameMax: 160,
  locationMax: 120,
  termsSummaryMax: 400,
  fundingValueMax: 120,
  equityTermsMax: 120,
  cohortWindowMax: 120,
  leadAssetFocusMax: 160,
  portalUrlMax: 400,
  submissionNotesMax: 4000,
  nextActionMax: 240,
  taskTitleMax: 240,
  reminderTitleMax: 200,
  reminderNotesMax: 500,
  docTitleMax: 180,
  fileNameMax: 200,
  mimeTypeMax: 120,
  externalUrlMax: 600,
  localAssetPathMax: 300,
  contentDraftMax: 8000,
  versionLabelMax: 40,
  fileSizeMax: 104857600,
} as const;

export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
export const DATE_PATTERN = /^(\d{4}-\d{2}-\d{2})?$/;

export const CATEGORY_LABELS: Record<ApplicationCategory, string> = {
  global_accelerator: 'Global Accelerator',
  pitch_competition: 'Pitch Competition',
  india_ecosystem: 'India Ecosystem',
};

export const PRIORITY_LABELS: Record<PriorityTier, string> = {
  priority_1: 'Priority 1 · Core Wave',
  priority_2: 'Priority 2 · Strategic',
  watchlist: 'Watchlist',
};

export const STATUS_LABELS: Record<ApplicationStatus, string> = {
  researching: 'Researching',
  drafting: 'Drafting',
  ready_to_submit: 'Ready to Submit',
  submitted: 'Submitted',
  interview: 'Interview',
  accepted: 'Accepted',
  waitlisted: 'Waitlisted',
  declined: 'Declined',
  closed_watch: '2027 Watch',
  archived: 'Archived',
};

export const DEADLINE_TYPE_LABELS: Record<DeadlineType, string> = {
  fixed: 'Fixed Deadline',
  rolling: 'Rolling Intake',
  annual_watch: 'Annual Watch',
  closed: 'Closed (Watch Next)',
};

export const TASK_CATEGORY_LABELS: Record<TaskCategory, string> = {
  eligibility: 'Eligibility',
  narrative: 'Narrative',
  demo_evidence: 'Demo & Field Proof',
  documents: 'Documents',
  submission: 'Submission',
  follow_up: 'Follow-up',
};

export const DOC_TYPE_LABELS: Record<VaultDocType, string> = {
  pitch_deck: 'Pitch Deck',
  one_pager: 'One-Pager',
  demo_video: 'Demo Video',
  certificate: 'Certificate / Registration',
  application_qa: 'Application Q&A Draft',
  financials: 'Budget & Milestones',
  other: 'Supporting File',
};
