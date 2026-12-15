import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  ZAZEN_APPLICATIONS_SEED,
  ZAZEN_DOCUMENTS_SEED,
  ZAZEN_REMINDERS_SEED,
} from '../data/zazenRoadmapSeed';
import {
  FIELD_LIMITS,
  ID_PATTERN,
  type AcceleratorApplication,
  type ApplicationStatus,
  type ApplicationTask,
  type DeadlineReminder,
  type PriorityTier,
  type VaultDocument,
  type WorkspaceProfile,
} from '../types/tracker';

function clampText(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

export function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36);
  const raw = `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_');
  return raw.slice(0, FIELD_LIMITS.idMax);
}

export function assertValidId(id: string): string {
  if (!id || id.length > FIELD_LIMITS.idMax || !ID_PATTERN.test(id)) {
    throw new Error(`Invalid identifier format: ${id}`);
  }
  return id;
}

export function sanitizeDate(val: string): string {
  const trimmed = val.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  return '';
}

export function sanitizeRequiredDate(val: string): string {
  const trimmed = val.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  return new Date().toISOString().slice(0, 10);
}

export async function getWorkspaceProfile(uid: string): Promise<WorkspaceProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return snap.data() as WorkspaceProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function ensureWorkspaceProfile(uid: string, displayName?: string | null): Promise<WorkspaceProfile> {
  const existing = await getWorkspaceProfile(uid);
  if (existing) return existing;

  const path = `users/${uid}`;
  const profilePayload = {
    ownerId: uid,
    companyName: 'ZaZen Systems Pvt Ltd',
    founderName: clampText(displayName || 'Sriram Narayanamurthy', 120),
    location: 'IIT Madras Research Park, Chennai',
    seededRoadmap: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', uid), profilePayload);
    const created = await getDoc(doc(db, 'users', uid));
    return created.data() as WorkspaceProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function seedZaZenRoadmap(uid: string): Promise<void> {
  assertValidId(uid);
  const existingAppsSnap = await getDocs(
    query(collection(db, 'applications'), where('ownerId', '==', uid), limit(1))
  );
  if (!existingAppsSnap.empty) {
    await updateDoc(doc(db, 'users', uid), {
      seededRoadmap: true,
      updatedAt: serverTimestamp(),
    });
    return;
  }

  const batch = writeBatch(db);

  for (const appSpec of ZAZEN_APPLICATIONS_SEED) {
    const appRef = doc(db, 'applications', appSpec.id);
    batch.set(appRef, {
      ownerId: uid,
      name: clampText(appSpec.name, FIELD_LIMITS.nameMax),
      category: appSpec.category,
      location: clampText(appSpec.location, FIELD_LIMITS.locationMax),
      termsSummary: clampText(appSpec.termsSummary, FIELD_LIMITS.termsSummaryMax),
      fundingValue: clampText(appSpec.fundingValue, FIELD_LIMITS.fundingValueMax),
      equityTerms: clampText(appSpec.equityTerms, FIELD_LIMITS.equityTermsMax),
      priorityTier: appSpec.priorityTier,
      status: appSpec.status,
      deadlineType: appSpec.deadlineType,
      deadlineDate: sanitizeDate(appSpec.deadlineDate),
      cohortWindow: clampText(appSpec.cohortWindow, FIELD_LIMITS.cohortWindowMax),
      leadAssetFocus: clampText(appSpec.leadAssetFocus, FIELD_LIMITS.leadAssetFocusMax),
      portalUrl: clampText(appSpec.portalUrl, FIELD_LIMITS.portalUrlMax),
      submissionNotes: clampText(appSpec.submissionNotes, FIELD_LIMITS.submissionNotesMax),
      checklistCompleted: appSpec.tasks.filter((t) => t.completed).length,
      checklistTotal: appSpec.tasks.length,
      nextAction: clampText(appSpec.nextAction, FIELD_LIMITS.nextActionMax),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    for (const taskSpec of appSpec.tasks) {
      const taskRef = doc(db, 'applications', appSpec.id, 'tasks', taskSpec.id);
      batch.set(taskRef, {
        ownerId: uid,
        applicationId: appSpec.id,
        title: clampText(taskSpec.title, FIELD_LIMITS.taskTitleMax),
        dueDate: sanitizeDate(taskSpec.dueDate),
        completed: taskSpec.completed,
        category: taskSpec.category,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  }

  for (const remSpec of ZAZEN_REMINDERS_SEED) {
    const remRef = doc(db, 'reminders', remSpec.id);
    batch.set(remRef, {
      ownerId: uid,
      applicationId: remSpec.applicationId,
      applicationName: clampText(remSpec.applicationName, FIELD_LIMITS.nameMax),
      title: clampText(remSpec.title, FIELD_LIMITS.reminderTitleMax),
      remindAt: sanitizeRequiredDate(remSpec.remindAt),
      urgency: remSpec.urgency,
      dismissed: false,
      notes: clampText(remSpec.notes, FIELD_LIMITS.reminderNotesMax),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  for (const docSpec of ZAZEN_DOCUMENTS_SEED) {
    const docRef = doc(db, 'documents', docSpec.id);
    batch.set(docRef, {
      ownerId: uid,
      applicationId: docSpec.applicationId,
      applicationName: clampText(docSpec.applicationName, FIELD_LIMITS.nameMax),
      title: clampText(docSpec.title, FIELD_LIMITS.docTitleMax),
      docType: docSpec.docType,
      storageMode: docSpec.storageMode,
      fileName: clampText(docSpec.fileName, FIELD_LIMITS.fileNameMax),
      mimeType: clampText(docSpec.mimeType, FIELD_LIMITS.mimeTypeMax),
      fileSizeBytes: Math.max(0, Math.min(docSpec.fileSizeBytes, FIELD_LIMITS.fileSizeMax)),
      externalUrl: clampText(docSpec.externalUrl, FIELD_LIMITS.externalUrlMax),
      localAssetPath: clampText(docSpec.localAssetPath, FIELD_LIMITS.localAssetPathMax),
      localBlobKey: clampText(docSpec.localBlobKey, FIELD_LIMITS.idMax),
      contentDraft: clampText(docSpec.contentDraft, FIELD_LIMITS.contentDraftMax),
      versionLabel: clampText(docSpec.versionLabel, FIELD_LIMITS.versionLabelMax),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  batch.update(doc(db, 'users', uid), {
    seededRoadmap: true,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'batch_seed_roadmap');
  }
}

export function subscribeApplications(
  uid: string,
  onData: (apps: AcceleratorApplication[]) => void
): Unsubscribe {
  const path = 'applications';
  const q = query(collection(db, path), where('ownerId', '==', uid), limit(100));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<AcceleratorApplication, 'id'>),
      }));
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeReminders(
  uid: string,
  onData: (reminders: DeadlineReminder[]) => void
): Unsubscribe {
  const path = 'reminders';
  const q = query(collection(db, path), where('ownerId', '==', uid), limit(100));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<DeadlineReminder, 'id'>),
      }));
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeDocuments(
  uid: string,
  onData: (docs: VaultDocument[]) => void
): Unsubscribe {
  const path = 'documents';
  const q = query(collection(db, path), where('ownerId', '==', uid), limit(100));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<VaultDocument, 'id'>),
      }));
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeApplicationTasks(
  uid: string,
  applicationId: string,
  onData: (tasks: ApplicationTask[]) => void
): Unsubscribe {
  const path = `applications/${applicationId}/tasks`;
  const q = query(collection(db, path), where('ownerId', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ApplicationTask, 'id'>),
      }));
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function createApplication(
  uid: string,
  input: Omit<AcceleratorApplication, 'id' | 'ownerId' | 'checklistCompleted' | 'checklistTotal' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const id = makeSafeId('app');
  const path = `applications/${id}`;
  try {
    await setDoc(doc(db, 'applications', id), {
      ownerId: uid,
      name: clampText(input.name, FIELD_LIMITS.nameMax),
      category: input.category,
      location: clampText(input.location, FIELD_LIMITS.locationMax),
      termsSummary: clampText(input.termsSummary, FIELD_LIMITS.termsSummaryMax),
      fundingValue: clampText(input.fundingValue, FIELD_LIMITS.fundingValueMax),
      equityTerms: clampText(input.equityTerms, FIELD_LIMITS.equityTermsMax),
      priorityTier: input.priorityTier,
      status: input.status,
      deadlineType: input.deadlineType,
      deadlineDate: sanitizeDate(input.deadlineDate),
      cohortWindow: clampText(input.cohortWindow, FIELD_LIMITS.cohortWindowMax),
      leadAssetFocus: clampText(input.leadAssetFocus, FIELD_LIMITS.leadAssetFocusMax),
      portalUrl: clampText(input.portalUrl, FIELD_LIMITS.portalUrlMax),
      submissionNotes: clampText(input.submissionNotes, FIELD_LIMITS.submissionNotesMax),
      checklistCompleted: 0,
      checklistTotal: 0,
      nextAction: clampText(input.nextAction, FIELD_LIMITS.nextActionMax),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateApplicationQuickStatus(
  applicationId: string,
  status: ApplicationStatus,
  priorityTier: PriorityTier,
  nextAction: string
): Promise<void> {
  assertValidId(applicationId);
  const path = `applications/${applicationId}`;
  try {
    await updateDoc(doc(db, 'applications', applicationId), {
      status,
      priorityTier,
      nextAction: clampText(nextAction, FIELD_LIMITS.nextActionMax),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateApplicationDetails(
  applicationId: string,
  updates: {
    name: string;
    category: AcceleratorApplication['category'];
    location: string;
    termsSummary: string;
    fundingValue: string;
    equityTerms: string;
    priorityTier: PriorityTier;
    status: ApplicationStatus;
    deadlineType: AcceleratorApplication['deadlineType'];
    deadlineDate: string;
    cohortWindow: string;
    leadAssetFocus: string;
    portalUrl: string;
    submissionNotes: string;
    nextAction: string;
  }
): Promise<void> {
  assertValidId(applicationId);
  const path = `applications/${applicationId}`;
  try {
    await updateDoc(doc(db, 'applications', applicationId), {
      name: clampText(updates.name, FIELD_LIMITS.nameMax),
      category: updates.category,
      location: clampText(updates.location, FIELD_LIMITS.locationMax),
      termsSummary: clampText(updates.termsSummary, FIELD_LIMITS.termsSummaryMax),
      fundingValue: clampText(updates.fundingValue, FIELD_LIMITS.fundingValueMax),
      equityTerms: clampText(updates.equityTerms, FIELD_LIMITS.equityTermsMax),
      priorityTier: updates.priorityTier,
      status: updates.status,
      deadlineType: updates.deadlineType,
      deadlineDate: sanitizeDate(updates.deadlineDate),
      cohortWindow: clampText(updates.cohortWindow, FIELD_LIMITS.cohortWindowMax),
      leadAssetFocus: clampText(updates.leadAssetFocus, FIELD_LIMITS.leadAssetFocusMax),
      portalUrl: clampText(updates.portalUrl, FIELD_LIMITS.portalUrlMax),
      submissionNotes: clampText(updates.submissionNotes, FIELD_LIMITS.submissionNotesMax),
      nextAction: clampText(updates.nextAction, FIELD_LIMITS.nextActionMax),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteApplication(applicationId: string): Promise<void> {
  assertValidId(applicationId);
  const path = `applications/${applicationId}`;
  try {
    await deleteDoc(doc(db, 'applications', applicationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createTask(
  uid: string,
  applicationId: string,
  input: { title: string; dueDate: string; category: ApplicationTask['category'] },
  currentCompleted: number,
  currentTotal: number
): Promise<string> {
  assertValidId(applicationId);
  const taskId = makeSafeId('task');
  const path = `applications/${applicationId}/tasks/${taskId}`;
  const batch = writeBatch(db);
  batch.set(doc(db, 'applications', applicationId, 'tasks', taskId), {
    ownerId: uid,
    applicationId,
    title: clampText(input.title, FIELD_LIMITS.taskTitleMax),
    dueDate: sanitizeDate(input.dueDate),
    completed: false,
    category: input.category,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'applications', applicationId), {
    checklistCompleted: currentCompleted,
    checklistTotal: Math.min(100, currentTotal + 1),
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
    return taskId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleTaskCompleted(
  applicationId: string,
  taskId: string,
  nextCompleted: boolean,
  newCompletedCount: number,
  totalCount: number
): Promise<void> {
  assertValidId(applicationId);
  assertValidId(taskId);
  const path = `applications/${applicationId}/tasks/${taskId}`;
  const batch = writeBatch(db);
  batch.update(doc(db, 'applications', applicationId, 'tasks', taskId), {
    completed: nextCompleted,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'applications', applicationId), {
    checklistCompleted: Math.max(0, Math.min(totalCount, newCompletedCount)),
    checklistTotal: Math.max(0, totalCount),
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTask(
  applicationId: string,
  taskId: string,
  newCompletedCount: number,
  newTotalCount: number
): Promise<void> {
  assertValidId(applicationId);
  assertValidId(taskId);
  const path = `applications/${applicationId}/tasks/${taskId}`;
  const batch = writeBatch(db);
  batch.delete(doc(db, 'applications', applicationId, 'tasks', taskId));
  batch.update(doc(db, 'applications', applicationId), {
    checklistCompleted: Math.max(0, newCompletedCount),
    checklistTotal: Math.max(0, newTotalCount),
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createReminder(
  uid: string,
  input: {
    applicationId: string;
    applicationName: string;
    title: string;
    remindAt: string;
    urgency: DeadlineReminder['urgency'];
    notes: string;
  }
): Promise<string> {
  const id = makeSafeId('rem');
  const path = `reminders/${id}`;
  if (input.applicationId) assertValidId(input.applicationId);
  try {
    await setDoc(doc(db, 'reminders', id), {
      ownerId: uid,
      applicationId: input.applicationId,
      applicationName: clampText(input.applicationName, FIELD_LIMITS.nameMax),
      title: clampText(input.title, FIELD_LIMITS.reminderTitleMax),
      remindAt: sanitizeRequiredDate(input.remindAt),
      urgency: input.urgency,
      dismissed: false,
      notes: clampText(input.notes, FIELD_LIMITS.reminderNotesMax),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleReminderDismissed(
  reminderId: string,
  dismissed: boolean
): Promise<void> {
  assertValidId(reminderId);
  const path = `reminders/${reminderId}`;
  try {
    await updateDoc(doc(db, 'reminders', reminderId), {
      dismissed,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteReminder(reminderId: string): Promise<void> {
  assertValidId(reminderId);
  const path = `reminders/${reminderId}`;
  try {
    await deleteDoc(doc(db, 'reminders', reminderId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createDocumentRecord(
  uid: string,
  input: Omit<VaultDocument, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const id = makeSafeId('doc');
  const path = `documents/${id}`;
  if (input.applicationId) assertValidId(input.applicationId);
  try {
    await setDoc(doc(db, 'documents', id), {
      ownerId: uid,
      applicationId: input.applicationId,
      applicationName: clampText(input.applicationName, FIELD_LIMITS.nameMax),
      title: clampText(input.title, FIELD_LIMITS.docTitleMax),
      docType: input.docType,
      storageMode: input.storageMode,
      fileName: clampText(input.fileName, FIELD_LIMITS.fileNameMax),
      mimeType: clampText(input.mimeType, FIELD_LIMITS.mimeTypeMax),
      fileSizeBytes: Math.max(0, Math.min(Math.round(input.fileSizeBytes), FIELD_LIMITS.fileSizeMax)),
      externalUrl: clampText(input.externalUrl, FIELD_LIMITS.externalUrlMax),
      localAssetPath: clampText(input.localAssetPath, FIELD_LIMITS.localAssetPathMax),
      localBlobKey: clampText(input.localBlobKey, FIELD_LIMITS.idMax),
      contentDraft: clampText(input.contentDraft, FIELD_LIMITS.contentDraftMax),
      versionLabel: clampText(input.versionLabel, FIELD_LIMITS.versionLabelMax),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateDocumentDraft(
  documentId: string,
  contentDraft: string,
  versionLabel: string
): Promise<void> {
  assertValidId(documentId);
  const path = `documents/${documentId}`;
  try {
    await updateDoc(doc(db, 'documents', documentId), {
      contentDraft: clampText(contentDraft, FIELD_LIMITS.contentDraftMax),
      versionLabel: clampText(versionLabel, FIELD_LIMITS.versionLabelMax),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteDocumentRecord(documentId: string): Promise<void> {
  assertValidId(documentId);
  const path = `documents/${documentId}`;
  try {
    await deleteDoc(doc(db, 'documents', documentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
