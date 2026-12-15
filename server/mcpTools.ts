import {
  commitWrites,
  getSingleDoc,
  runOwnerQuery,
  type VerifiedCaller,
} from './firestoreRest.ts';

const VALID_ID_RE = /^[a-zA-Z0-9_-]+$/;
const VALID_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const VALID_STATUSES = [
  'researching',
  'drafting',
  'ready_to_submit',
  'submitted',
  'interview',
  'accepted',
  'waitlisted',
  'declined',
  'closed_watch',
  'archived',
];

const VALID_PRIORITIES = ['priority_1', 'priority_2', 'watchlist'];
const VALID_TASK_CATEGORIES = [
  'eligibility',
  'narrative',
  'demo_evidence',
  'documents',
  'submission',
  'follow_up',
];
const VALID_URGENCIES = ['critical', 'high', 'normal'];
const VALID_DOC_TYPES = [
  'pitch_deck',
  'one_pager',
  'demo_video',
  'certificate',
  'application_qa',
  'financials',
  'other',
];

function assertSafeId(id: string, label: string): string {
  const trimmed = String(id || '').trim();
  if (!trimmed || trimmed.length > 128 || !VALID_ID_RE.test(trimmed)) {
    throw new Error(`Invalid ${label}: must be 1-128 alphanumeric, _ or - characters.`);
  }
  return trimmed;
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 7)}`;
}

function clamp(val: unknown, max: number): string {
  return String(val ?? '').trim().slice(0, max);
}

export interface McpToolDefinition {
  name: string;
  description: string;
  inputSchema: {
    type: 'object';
    properties: Record<string, unknown>;
    required?: string[];
  };
}

export const MCP_TOOLS: McpToolDefinition[] = [
  {
    name: 'list_applications',
    description:
      'List tracked accelerator, grant, and pitch competition applications for ZaZen Systems. Optionally filter by category, status, priorityTier, or search keyword.',
    inputSchema: {
      type: 'object',
      properties: {
        category: {
          type: 'string',
          enum: ['global_accelerator', 'pitch_competition', 'india_ecosystem'],
          description: 'Filter by track category.',
        },
        status: {
          type: 'string',
          enum: VALID_STATUSES,
          description: 'Filter by pipeline status.',
        },
        priorityTier: {
          type: 'string',
          enum: VALID_PRIORITIES,
          description: 'Filter by priority tier.',
        },
        search: {
          type: 'string',
          description: 'Case-insensitive substring match against name, location, or notes.',
        },
      },
    },
  },
  {
    name: 'get_application_details',
    description:
      'Fetch full details, checklist tasks, linked reminders, and linked documents for a single accelerator application by its ID.',
    inputSchema: {
      type: 'object',
      properties: {
        applicationId: {
          type: 'string',
          description: 'The document ID of the accelerator application.',
        },
      },
      required: ['applicationId'],
    },
  },
  {
    name: 'update_application_status',
    description:
      'Update status, priority tier, or nextAction on an existing accelerator application (cannot modify archived applications).',
    inputSchema: {
      type: 'object',
      properties: {
        applicationId: { type: 'string', description: 'Target application ID.' },
        status: { type: 'string', enum: VALID_STATUSES },
        priorityTier: { type: 'string', enum: VALID_PRIORITIES },
        nextAction: {
          type: 'string',
          description: 'Concise next concrete step (max 240 chars).',
        },
      },
      required: ['applicationId'],
    },
  },
  {
    name: 'add_checklist_task',
    description:
      'Add a concrete submission checklist task under an accelerator application and update its checklistTotal counter atomically.',
    inputSchema: {
      type: 'object',
      properties: {
        applicationId: { type: 'string', description: 'Parent application ID.' },
        title: { type: 'string', description: 'Actionable task description (max 240 chars).' },
        dueDate: {
          type: 'string',
          description: 'Optional due date in YYYY-MM-DD format.',
        },
        category: {
          type: 'string',
          enum: VALID_TASK_CATEGORIES,
          description: 'Task category.',
        },
      },
      required: ['applicationId', 'title'],
    },
  },
  {
    name: 'toggle_checklist_task',
    description:
      'Mark a checklist task completed or incomplete and synchronize the parent application checklistCompleted counter.',
    inputSchema: {
      type: 'object',
      properties: {
        applicationId: { type: 'string', description: 'Parent application ID.' },
        taskId: { type: 'string', description: 'Task document ID.' },
        completed: { type: 'boolean', description: 'New completion state.' },
      },
      required: ['applicationId', 'taskId', 'completed'],
    },
  },
  {
    name: 'list_reminders',
    description: 'List active or completed deadline reminders sorted chronologically.',
    inputSchema: {
      type: 'object',
      properties: {
        includeDismissed: {
          type: 'boolean',
          description: 'Whether to include completed/dismissed reminders.',
        },
      },
    },
  },
  {
    name: 'create_reminder',
    description:
      'Schedule a new deadline or follow-up reminder, optionally linked to an application.',
    inputSchema: {
      type: 'object',
      properties: {
        applicationId: {
          type: 'string',
          description: 'Optional application ID to link to (leave empty for general).',
        },
        title: { type: 'string', description: 'Reminder title (max 200 chars).' },
        remindAt: {
          type: 'string',
          description: 'Reminder date in YYYY-MM-DD format.',
        },
        urgency: {
          type: 'string',
          enum: VALID_URGENCIES,
        },
        notes: { type: 'string', description: 'Optional notes (max 500 chars).' },
      },
      required: ['title', 'remindAt'],
    },
  },
  {
    name: 'save_document_draft',
    description:
      'Create a new Q&A / executive summary text draft in the Document Vault, or update an existing text draft by documentId.',
    inputSchema: {
      type: 'object',
      properties: {
        documentId: {
          type: 'string',
          description: 'Optional existing document ID to update instead of creating a new one.',
        },
        applicationId: {
          type: 'string',
          description: 'Optional linked application ID (or empty for global vault).',
        },
        title: { type: 'string', description: 'Document title (required when creating).' },
        docType: { type: 'string', enum: VALID_DOC_TYPES },
        contentDraft: {
          type: 'string',
          description: 'Markdown or plain text draft content (max 8000 chars).',
        },
        versionLabel: {
          type: 'string',
          description: 'Version label such as v1, Draft 2, or Final.',
        },
      },
      required: ['contentDraft'],
    },
  },
];

export const ZAZEN_DECK_RESOURCE_TEXT = `ZaZen Robot Fleet Concept Deck (v9) — Grounded Facts & Constraints:
- Company: ZaZen Systems Pvt Ltd, IIT Madras Research Park, Chennai. Founder: Sriram Narayanamurthy.
- Already shipping today: 48 V DC freezers with Stitch monitoring (2 to 4 weeks early fault warning, company-reported) and the ChillOps service tool.
- Industry inflection ("Why Now"): R290 is flammable. Kigali HFC freeze starts 1 January 2028; 28,000 of 3.5 lakh technicians in the trade are trained for R290 (~1 in 12).
- Core thesis: Five robots, one Conductor software layer, and a human in the loop for AC & refrigeration service across 4 hazards (heights, flammable gas, deep cold -18 to -25 °C, heavy loads).
- Stage honesty: None of the five robot bodies exist yet. Specs, dates, and prices not yet measured are explicitly marked [add].
- Build order (lowest risk first):
  01. Medic (Ship First): R290 service cart—starts as an interlocked service kit + Conductor app, not a robot arm.
  02. Scout (Ship Second): Roof & outdoor-unit thermal/visual inspection—starts with an off-the-shelf drone + ZaZen inspection software.
  03. Frost (Field Data): Cold-room & freezer coil crawler.
  04. Sherpa (Safety Review): Tracked lifter for compressor/unit swaps.
  05. Climber (Last): Pipe & wall climber for high outdoor units.
- Human-in-the-loop safety gates: Six things a robot never decides alone (Refrigerant, Electrical, Height, Entry, Heavy lifts, Doubt). Every robot keeps a physical stop button, immutable asset log, and stop-when-unsure rule.
- Near-term asks: 1) Pilot partners (dairy, fleet, cold-chain owners), 2) Safety & approvals review, 3) Staged funding (Medic and Scout first).`;

export async function executeMcpTool(
  caller: VerifiedCaller,
  name: string,
  rawArgs: Record<string, unknown> = {}
): Promise<unknown> {
  switch (name) {
    case 'list_applications': {
      const apps = await runOwnerQuery(caller, 'applications', '', 100);
      const search = clamp(rawArgs.search, 120).toLowerCase();
      const filtered = apps.filter((a) => {
        if (rawArgs.category && a.category !== rawArgs.category) return false;
        if (rawArgs.status && a.status !== rawArgs.status) return false;
        if (rawArgs.priorityTier && a.priorityTier !== rawArgs.priorityTier) return false;
        if (search) {
          const hay = `${a.name} ${a.location} ${a.termsSummary} ${a.nextAction}`.toLowerCase();
          if (!hay.includes(search)) return false;
        }
        return true;
      });
      filtered.sort((a, b) => {
        const da = String(a.deadlineDate || '');
        const db = String(b.deadlineDate || '');
        if (da && db) return da.localeCompare(db);
        if (da) return -1;
        if (db) return 1;
        return String(a.name || '').localeCompare(String(b.name || ''));
      });
      return {
        count: filtered.length,
        applications: filtered.map((a) => ({
          id: a.id,
          name: a.name,
          category: a.category,
          location: a.location,
          priorityTier: a.priorityTier,
          status: a.status,
          deadlineType: a.deadlineType,
          deadlineDate: a.deadlineDate,
          fundingValue: a.fundingValue,
          equityTerms: a.equityTerms,
          checklistCompleted: a.checklistCompleted,
          checklistTotal: a.checklistTotal,
          nextAction: a.nextAction,
        })),
      };
    }

    case 'get_application_details': {
      const appId = assertSafeId(String(rawArgs.applicationId || ''), 'applicationId');
      const app = await getSingleDoc(caller, `applications/${appId}`);
      if (!app) {
        throw new Error(`Application '${appId}' not found.`);
      }
      const [tasks, allReminders, allDocs] = await Promise.all([
        runOwnerQuery(caller, 'tasks', `applications/${appId}`, 50),
        runOwnerQuery(caller, 'reminders', '', 100),
        runOwnerQuery(caller, 'documents', '', 100),
      ]);
      return {
        application: app,
        tasks,
        reminders: allReminders.filter((r) => r.applicationId === appId),
        documents: allDocs.filter(
          (d) => d.applicationId === appId || d.applicationId === ''
        ),
      };
    }

    case 'update_application_status': {
      const appId = assertSafeId(String(rawArgs.applicationId || ''), 'applicationId');
      const existing = await getSingleDoc(caller, `applications/${appId}`);
      if (!existing) throw new Error(`Application '${appId}' not found.`);
      if (existing.status === 'archived') {
        throw new Error(`Application '${appId}' is archived and locked.`);
      }

      const nextStatus = rawArgs.status ? String(rawArgs.status) : String(existing.status);
      const nextPriority = rawArgs.priorityTier
        ? String(rawArgs.priorityTier)
        : String(existing.priorityTier);
      const nextAction =
        rawArgs.nextAction !== undefined
          ? clamp(rawArgs.nextAction, 240)
          : String(existing.nextAction || '');

      if (!VALID_STATUSES.includes(nextStatus)) {
        throw new Error(`Invalid status '${nextStatus}'.`);
      }
      if (!VALID_PRIORITIES.includes(nextPriority)) {
        throw new Error(`Invalid priorityTier '${nextPriority}'.`);
      }

      await commitWrites(caller, [
        {
          mode: 'update',
          relativePath: `applications/${appId}`,
          fields: {
            status: nextStatus,
            priorityTier: nextPriority,
            nextAction,
          },
          updateMaskFields: ['status', 'priorityTier', 'nextAction'],
          serverTimestampFields: ['updatedAt'],
        },
      ]);

      return {
        updated: true,
        applicationId: appId,
        status: nextStatus,
        priorityTier: nextPriority,
        nextAction,
      };
    }

    case 'add_checklist_task': {
      const appId = assertSafeId(String(rawArgs.applicationId || ''), 'applicationId');
      const title = clamp(rawArgs.title, 240);
      if (!title) throw new Error('Task title is required.');

      const dueDate = rawArgs.dueDate ? String(rawArgs.dueDate).trim() : '';
      if (dueDate && !VALID_DATE_RE.test(dueDate)) {
        throw new Error('dueDate must be YYYY-MM-DD or empty.');
      }

      const category = rawArgs.category ? String(rawArgs.category) : 'narrative';
      if (!VALID_TASK_CATEGORIES.includes(category)) {
        throw new Error(`Invalid task category '${category}'.`);
      }

      const parent = await getSingleDoc(caller, `applications/${appId}`);
      if (!parent) throw new Error(`Parent application '${appId}' not found.`);

      const tasks = await runOwnerQuery(caller, 'tasks', `applications/${appId}`, 50);
      const completedCount = tasks.filter((t) => t.completed === true).length;
      const newTotal = Math.min(100, tasks.length + 1);
      const taskId = makeId('task');

      await commitWrites(caller, [
        {
          mode: 'create',
          relativePath: `applications/${appId}/tasks/${taskId}`,
          fields: {
            ownerId: caller.uid,
            applicationId: appId,
            title,
            dueDate,
            completed: false,
            category,
          },
          serverTimestampFields: ['createdAt', 'updatedAt'],
        },
        {
          mode: 'update',
          relativePath: `applications/${appId}`,
          fields: {
            checklistCompleted: completedCount,
            checklistTotal: newTotal,
          },
          updateMaskFields: ['checklistCompleted', 'checklistTotal'],
          serverTimestampFields: ['updatedAt'],
        },
      ]);

      return {
        created: true,
        taskId,
        applicationId: appId,
        title,
        dueDate,
        category,
      };
    }

    case 'toggle_checklist_task': {
      const appId = assertSafeId(String(rawArgs.applicationId || ''), 'applicationId');
      const taskId = assertSafeId(String(rawArgs.taskId || ''), 'taskId');
      const completed = Boolean(rawArgs.completed);

      const tasks = await runOwnerQuery(caller, 'tasks', `applications/${appId}`, 50);
      const target = tasks.find((t) => t.id === taskId);
      if (!target) throw new Error(`Task '${taskId}' not found under '${appId}'.`);

      const completedCount = tasks.filter((t) =>
        t.id === taskId ? completed : t.completed === true
      ).length;

      await commitWrites(caller, [
        {
          mode: 'update',
          relativePath: `applications/${appId}/tasks/${taskId}`,
          fields: { completed },
          updateMaskFields: ['completed'],
          serverTimestampFields: ['updatedAt'],
        },
        {
          mode: 'update',
          relativePath: `applications/${appId}`,
          fields: {
            checklistCompleted: completedCount,
            checklistTotal: tasks.length,
          },
          updateMaskFields: ['checklistCompleted', 'checklistTotal'],
          serverTimestampFields: ['updatedAt'],
        },
      ]);

      return { updated: true, applicationId: appId, taskId, completed };
    }

    case 'list_reminders': {
      const includeDismissed = Boolean(rawArgs.includeDismissed);
      const reminders = await runOwnerQuery(caller, 'reminders', '', 100);
      const filtered = reminders
        .filter((r) => (includeDismissed ? true : r.dismissed !== true))
        .sort((a, b) => String(a.remindAt || '').localeCompare(String(b.remindAt || '')));
      return { count: filtered.length, reminders: filtered };
    }

    case 'create_reminder': {
      const title = clamp(rawArgs.title, 200);
      if (!title) throw new Error('Reminder title is required.');
      const remindAt = String(rawArgs.remindAt || '').trim();
      if (!VALID_DATE_RE.test(remindAt)) {
        throw new Error('remindAt must be YYYY-MM-DD.');
      }
      const urgency = rawArgs.urgency ? String(rawArgs.urgency) : 'high';
      if (!VALID_URGENCIES.includes(urgency)) {
        throw new Error(`Invalid urgency '${urgency}'.`);
      }

      let appId = '';
      let appName = 'General Roadmap';
      if (rawArgs.applicationId) {
        appId = assertSafeId(String(rawArgs.applicationId), 'applicationId');
        const parent = await getSingleDoc(caller, `applications/${appId}`);
        if (!parent) throw new Error(`Application '${appId}' not found.`);
        appName = clamp(parent.name, 160);
      }

      const reminderId = makeId('rem');
      await commitWrites(caller, [
        {
          mode: 'create',
          relativePath: `reminders/${reminderId}`,
          fields: {
            ownerId: caller.uid,
            applicationId: appId,
            applicationName: appName,
            title,
            remindAt,
            urgency,
            dismissed: false,
            notes: clamp(rawArgs.notes, 500),
          },
          serverTimestampFields: ['createdAt', 'updatedAt'],
        },
      ]);

      return { created: true, reminderId, applicationId: appId, title, remindAt, urgency };
    }

    case 'save_document_draft': {
      const contentDraft = clamp(rawArgs.contentDraft, 8000);
      if (!contentDraft) throw new Error('contentDraft is required.');
      const versionLabel = clamp(rawArgs.versionLabel || 'Agent v1', 40);

      if (rawArgs.documentId) {
        const docId = assertSafeId(String(rawArgs.documentId), 'documentId');
        const existingDoc = await getSingleDoc(caller, `documents/${docId}`);
        if (!existingDoc) throw new Error(`Document '${docId}' not found.`);
        await commitWrites(caller, [
          {
            mode: 'update',
            relativePath: `documents/${docId}`,
            fields: {
              contentDraft,
              versionLabel,
            },
            updateMaskFields: ['contentDraft', 'versionLabel'],
            serverTimestampFields: ['updatedAt'],
          },
        ]);
        return { updated: true, documentId: docId, versionLabel };
      }

      const title = clamp(rawArgs.title, 180);
      if (!title) throw new Error('title is required when creating a new document.');
      const docType = rawArgs.docType ? String(rawArgs.docType) : 'application_qa';
      if (!VALID_DOC_TYPES.includes(docType)) {
        throw new Error(`Invalid docType '${docType}'.`);
      }

      let appId = '';
      let appName = 'Global Vault (Shared Asset)';
      if (rawArgs.applicationId) {
        appId = assertSafeId(String(rawArgs.applicationId), 'applicationId');
        const parent = await getSingleDoc(caller, `applications/${appId}`);
        if (!parent) throw new Error(`Application '${appId}' not found.`);
        appName = clamp(parent.name, 160);
      }

      const docId = makeId('doc');
      const fileName = `${title.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 80)}.md`;
      await commitWrites(caller, [
        {
          mode: 'create',
          relativePath: `documents/${docId}`,
          fields: {
            ownerId: caller.uid,
            applicationId: appId,
            applicationName: appName,
            title,
            docType,
            storageMode: 'text_draft',
            fileName,
            mimeType: 'text/markdown',
            fileSizeBytes: Buffer.byteLength(contentDraft, 'utf8'),
            externalUrl: '',
            localAssetPath: '',
            localBlobKey: '',
            contentDraft,
            versionLabel,
          },
          serverTimestampFields: ['createdAt', 'updatedAt'],
        },
      ]);

      return { created: true, documentId: docId, title, applicationId: appId, versionLabel };
    }

    default:
      throw new Error(`Unknown MCP tool: ${name}`);
  }
}
