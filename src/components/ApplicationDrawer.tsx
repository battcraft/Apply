import React, { useEffect, useState } from 'react';
import {
  BellPlus,
  Check,
  ExternalLink,
  FileText,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  CATEGORY_LABELS,
  DEADLINE_TYPE_LABELS,
  DOC_TYPE_LABELS,
  PRIORITY_LABELS,
  STATUS_LABELS,
  TASK_CATEGORY_LABELS,
  type AcceleratorApplication,
  type ApplicationCategory,
  type ApplicationStatus,
  type ApplicationTask,
  type DeadlineReminder,
  type DeadlineType,
  type PriorityTier,
  type ReminderUrgency,
  type TaskCategory,
  type VaultDocument,
} from '../types/tracker';
import {
  createReminder,
  createTask,
  deleteApplication,
  deleteTask,
  subscribeApplicationTasks,
  toggleReminderDismissed,
  toggleTaskCompleted,
  updateApplicationDetails,
} from '../services/trackerService';
import {
  formatShortDate,
  getDeadlineBadgeInfo,
  getStatusTextClass,
  getTodayIso,
  getUrgencyStyle,
} from '../lib/dateUtils';

interface ApplicationDrawerProps {
  uid: string;
  application: AcceleratorApplication;
  reminders: DeadlineReminder[];
  documents: VaultDocument[];
  onClose: () => void;
  onOpenVaultTab: () => void;
}

type DrawerTab = 'checklist' | 'details' | 'assets';

export const ApplicationDrawer: React.FC<ApplicationDrawerProps> = ({
  uid,
  application,
  reminders,
  documents,
  onClose,
  onOpenVaultTab,
}) => {
  const [activeTab, setActiveTab] = useState<DrawerTab>('checklist');
  const [tasks, setTasks] = useState<ApplicationTask[]>([]);
  const [tasksLoading, setTasksLoading] = useState(true);

  // Add Task state
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskDue, setNewTaskDue] = useState('');
  const [newTaskCat, setNewTaskCat] = useState<TaskCategory>('narrative');
  const [addingTask, setAddingTask] = useState(false);

  // Add Reminder state
  const [remTitle, setRemTitle] = useState('');
  const [remDate, setRemDate] = useState(application.deadlineDate || getTodayIso());
  const [remUrgency, setRemUrgency] = useState<ReminderUrgency>('high');
  const [addingRem, setAddingRem] = useState(false);

  // Editable details form
  const [formState, setFormState] = useState({
    name: application.name,
    category: application.category,
    location: application.location,
    termsSummary: application.termsSummary,
    fundingValue: application.fundingValue,
    equityTerms: application.equityTerms,
    priorityTier: application.priorityTier,
    status: application.status,
    deadlineType: application.deadlineType,
    deadlineDate: application.deadlineDate,
    cohortWindow: application.cohortWindow,
    leadAssetFocus: application.leadAssetFocus,
    portalUrl: application.portalUrl,
    submissionNotes: application.submissionNotes,
    nextAction: application.nextAction,
  });
  const [savingDetails, setSavingDetails] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setFormState({
      name: application.name,
      category: application.category,
      location: application.location,
      termsSummary: application.termsSummary,
      fundingValue: application.fundingValue,
      equityTerms: application.equityTerms,
      priorityTier: application.priorityTier,
      status: application.status,
      deadlineType: application.deadlineType,
      deadlineDate: application.deadlineDate,
      cohortWindow: application.cohortWindow,
      leadAssetFocus: application.leadAssetFocus,
      portalUrl: application.portalUrl,
      submissionNotes: application.submissionNotes,
      nextAction: application.nextAction,
    });
    setRemDate(application.deadlineDate || getTodayIso());
    setConfirmDelete(false);
    setSaveMessage(null);
  }, [application]);

  useEffect(() => {
    setTasksLoading(true);
    const unsub = subscribeApplicationTasks(uid, application.id, (items) => {
      const sorted = [...items].sort((a, b) => {
        if (a.completed !== b.completed) return a.completed ? 1 : -1;
        if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
        return a.title.localeCompare(b.title);
      });
      setTasks(sorted);
      setTasksLoading(false);
    });
    return unsub;
  }, [uid, application.id]);

  const linkedReminders = reminders.filter((r) => r.applicationId === application.id);
  const linkedDocs = documents.filter(
    (d) => d.applicationId === application.id || d.applicationId === ''
  );

  const isArchived = application.status === 'archived';
  const dl = getDeadlineBadgeInfo(application.deadlineDate, application.deadlineType);

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim() || addingTask || isArchived) return;
    setAddingTask(true);
    try {
      const completedCount = tasks.filter((t) => t.completed).length;
      await createTask(
        uid,
        application.id,
        {
          title: newTaskTitle.trim(),
          dueDate: newTaskDue,
          category: newTaskCat,
        },
        completedCount,
        tasks.length
      );
      setNewTaskTitle('');
      setNewTaskDue('');
    } finally {
      setAddingTask(false);
    }
  };

  const handleToggleTask = async (task: ApplicationTask) => {
    if (isArchived) return;
    const nextCompleted = !task.completed;
    const completedCount = tasks.filter((t) =>
      t.id === task.id ? nextCompleted : t.completed
    ).length;
    await toggleTaskCompleted(
      application.id,
      task.id,
      nextCompleted,
      completedCount,
      tasks.length
    );
  };

  const handleDeleteTask = async (task: ApplicationTask) => {
    if (isArchived) return;
    const remaining = tasks.filter((t) => t.id !== task.id);
    const completedCount = remaining.filter((t) => t.completed).length;
    await deleteTask(application.id, task.id, completedCount, remaining.length);
  };

  const handleSaveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingDetails || isArchived) return;
    setSavingDetails(true);
    setSaveMessage(null);
    try {
      await updateApplicationDetails(application.id, formState);
      setSaveMessage('Changes saved to Firestore.');
    } finally {
      setSavingDetails(false);
    }
  };

  const handleAddReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!remTitle.trim() || addingRem) return;
    setAddingRem(true);
    try {
      await createReminder(uid, {
        applicationId: application.id,
        applicationName: application.name,
        title: remTitle.trim(),
        remindAt: remDate,
        urgency: remUrgency,
        notes: '',
      });
      setRemTitle('');
    } finally {
      setAddingRem(false);
    }
  };

  const handleDeleteApp = async () => {
    await deleteApplication(application.id);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/35">
      <div
        className="w-full max-w-2xl bg-white h-full border-l border-slate-200 flex flex-col"
        role="dialog"
        aria-modal="true"
        aria-label={application.name}
      >
        {/* Drawer Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>{CATEGORY_LABELS[application.category]}</span>
              <span aria-hidden="true">·</span>
              <span>{application.location}</span>
              <span aria-hidden="true">·</span>
              <span className={`font-mono tabular-nums ${dl.toneClass}`}>
                {dl.label} ({dl.countdown})
              </span>
            </div>
            <h2 className="text-lg font-bold text-slate-900 mt-1 truncate">
              {application.name}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {application.portalUrl && (
              <a
                href={application.portalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded hover:bg-slate-50 whitespace-nowrap"
              >
                <span>Open Portal</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-500 hover:text-slate-900 rounded cursor-pointer"
              aria-label="Close drawer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Summary Strip + Sub-Navigation */}
        <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 bg-white border border-slate-200 p-0.5 rounded-md">
            {(
              [
                { id: 'checklist', label: `Checklist (${tasks.filter((t) => t.completed).length}/${tasks.length})` },
                { id: 'details', label: 'Details & Notes' },
                { id: 'assets', label: `Reminders & Docs (${linkedReminders.length + linkedDocs.length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-[#0F4C5C] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <span
            className={`px-2 py-1 text-[11px] font-medium border rounded ${getStatusTextClass(
              application.status
            )}`}
          >
            {STATUS_LABELS[application.status]}
          </span>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {isArchived && (
            <div className="p-3 border border-slate-200 bg-slate-50 rounded text-xs text-slate-700">
              This application is archived and locked against edits. Delete it if you want to remove it permanently.
            </div>
          )}

          {activeTab === 'checklist' && (
            <div className="space-y-5">
              <div className="border border-slate-200 rounded-lg p-4 space-y-2 bg-slate-50/50">
                <p className="text-xs font-semibold text-slate-900">Lead Asset Focus</p>
                <p className="text-xs text-slate-700">
                  {application.leadAssetFocus || 'Medic kit/app + Scout inspection service'}
                </p>
                <p className="text-xs text-slate-500 pt-1 border-t border-slate-200">
                  Terms: {application.termsSummary}
                </p>
              </div>

              {!isArchived && (
                <form onSubmit={handleAddTask} className="space-y-2.5 border border-slate-200 rounded-lg p-4">
                  <label className="block text-xs font-semibold text-slate-900">
                    Add Submission Task
                  </label>
                  <input
                    type="text"
                    value={newTaskTitle}
                    onChange={(e) => setNewTaskTitle(e.target.value)}
                    placeholder="e.g., Film 90-sec Medic R290 bench interlock test..."
                    maxLength={240}
                    required
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md focus:outline-none focus:border-[#0F4C5C]"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={newTaskCat}
                      onChange={(e) => setNewTaskCat(e.target.value as TaskCategory)}
                      className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                    >
                      {(Object.keys(TASK_CATEGORY_LABELS) as TaskCategory[]).map((c) => (
                        <option key={c} value={c}>
                          {TASK_CATEGORY_LABELS[c]}
                        </option>
                      ))}
                    </select>
                    <input
                      type="date"
                      value={newTaskDue}
                      onChange={(e) => setNewTaskDue(e.target.value)}
                      className="px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-md bg-white"
                    />
                    <button
                      type="submit"
                      disabled={addingTask || !newTaskTitle.trim()}
                      className="ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0F4C5C] rounded-md hover:bg-[#0B3B48] disabled:opacity-50 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Task</span>
                    </button>
                  </div>
                </form>
              )}

              <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                {tasksLoading ? (
                  <div className="p-6 text-xs text-slate-500">Loading checklist...</div>
                ) : tasks.length === 0 ? (
                  <div className="p-6 text-xs text-slate-500 text-center">
                    No tasks added yet for this submission.
                  </div>
                ) : (
                  tasks.map((task) => (
                    <div
                      key={task.id}
                      className="px-4 py-3 flex items-start justify-between gap-3 hover:bg-slate-50"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <button
                          type="button"
                          disabled={isArchived}
                          onClick={() => handleToggleTask(task)}
                          className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 cursor-pointer ${
                            task.completed
                              ? 'bg-[#0F4C5C] border-[#0F4C5C] text-white'
                              : 'border-slate-300 text-transparent hover:border-[#0F4C5C]'
                          }`}
                          aria-label={`Toggle ${task.title}`}
                        >
                          <Check className="w-3 h-3" />
                        </button>
                        <div className="min-w-0">
                          <p
                            className={`text-xs font-medium ${
                              task.completed ? 'line-through text-slate-400' : 'text-slate-900'
                            }`}
                          >
                            {task.title}
                          </p>
                          <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-500">
                            <span>{TASK_CATEGORY_LABELS[task.category]}</span>
                            {task.dueDate && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums">
                                  Due {formatShortDate(task.dueDate)}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                      {!isArchived && (
                        <button
                          type="button"
                          onClick={() => handleDeleteTask(task)}
                          className="p-1 text-slate-400 hover:text-[#B91C1C] cursor-pointer"
                          aria-label="Delete task"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {activeTab === 'details' && (
            <form onSubmit={handleSaveDetails} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Program Name
                  </label>
                  <input
                    type="text"
                    value={formState.name}
                    disabled={isArchived}
                    onChange={(e) => setFormState({ ...formState, name: e.target.value })}
                    maxLength={160}
                    required
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md focus:outline-none focus:border-[#0F4C5C]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Location
                  </label>
                  <input
                    type="text"
                    value={formState.location}
                    disabled={isArchived}
                    onChange={(e) => setFormState({ ...formState, location: e.target.value })}
                    maxLength={120}
                    required
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md focus:outline-none focus:border-[#0F4C5C]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Status
                  </label>
                  <select
                    value={formState.status}
                    disabled={isArchived}
                    onChange={(e) =>
                      setFormState({ ...formState, status: e.target.value as ApplicationStatus })
                    }
                    className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-md bg-white"
                  >
                    {(Object.keys(STATUS_LABELS) as ApplicationStatus[]).map((st) => (
                      <option key={st} value={st}>
                        {STATUS_LABELS[st]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Priority Tier
                  </label>
                  <select
                    value={formState.priorityTier}
                    disabled={isArchived}
                    onChange={(e) =>
                      setFormState({ ...formState, priorityTier: e.target.value as PriorityTier })
                    }
                    className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-md bg-white"
                  >
                    {(Object.keys(PRIORITY_LABELS) as PriorityTier[]).map((p) => (
                      <option key={p} value={p}>
                        {PRIORITY_LABELS[p]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Track Category
                  </label>
                  <select
                    value={formState.category}
                    disabled={isArchived}
                    onChange={(e) =>
                      setFormState({
                        ...formState,
                        category: e.target.value as ApplicationCategory,
                      })
                    }
                    className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-md bg-white"
                  >
                    {(Object.keys(CATEGORY_LABELS) as ApplicationCategory[]).map((c) => (
                      <option key={c} value={c}>
                        {CATEGORY_LABELS[c]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Deadline Type
                  </label>
                  <select
                    value={formState.deadlineType}
                    disabled={isArchived}
                    onChange={(e) =>
                      setFormState({
                        ...formState,
                        deadlineType: e.target.value as DeadlineType,
                      })
                    }
                    className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-md bg-white"
                  >
                    {(Object.keys(DEADLINE_TYPE_LABELS) as DeadlineType[]).map((dt) => (
                      <option key={dt} value={dt}>
                        {DEADLINE_TYPE_LABELS[dt]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Target Date
                  </label>
                  <input
                    type="date"
                    value={formState.deadlineDate}
                    disabled={isArchived}
                    onChange={(e) => setFormState({ ...formState, deadlineDate: e.target.value })}
                    className="w-full px-2.5 py-2 text-xs font-mono border border-slate-200 rounded-md bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Cohort Window
                  </label>
                  <input
                    type="text"
                    value={formState.cohortWindow}
                    disabled={isArchived}
                    onChange={(e) => setFormState({ ...formState, cohortWindow: e.target.value })}
                    maxLength={120}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Funding / Credits
                  </label>
                  <input
                    type="text"
                    value={formState.fundingValue}
                    disabled={isArchived}
                    onChange={(e) => setFormState({ ...formState, fundingValue: e.target.value })}
                    maxLength={120}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Equity Terms
                  </label>
                  <input
                    type="text"
                    value={formState.equityTerms}
                    disabled={isArchived}
                    onChange={(e) => setFormState({ ...formState, equityTerms: e.target.value })}
                    maxLength={120}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Application Portal URL
                </label>
                <input
                  type="url"
                  value={formState.portalUrl}
                  disabled={isArchived}
                  onChange={(e) => setFormState({ ...formState, portalUrl: e.target.value })}
                  maxLength={400}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Lead Asset Focus (e.g., Medic + Scout)
                </label>
                <input
                  type="text"
                  value={formState.leadAssetFocus}
                  disabled={isArchived}
                  onChange={(e) => setFormState({ ...formState, leadAssetFocus: e.target.value })}
                  maxLength={160}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Next Immediate Action
                </label>
                <input
                  type="text"
                  value={formState.nextAction}
                  disabled={isArchived}
                  onChange={(e) => setFormState({ ...formState, nextAction: e.target.value })}
                  maxLength={240}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Fit Summary
                </label>
                <input
                  type="text"
                  value={formState.termsSummary}
                  disabled={isArchived}
                  onChange={(e) => setFormState({ ...formState, termsSummary: e.target.value })}
                  maxLength={400}
                  required
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Submission Notes &amp; Strategy
                </label>
                <textarea
                  rows={5}
                  value={formState.submissionNotes}
                  disabled={isArchived}
                  onChange={(e) => setFormState({ ...formState, submissionNotes: e.target.value })}
                  maxLength={4000}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md leading-relaxed"
                />
              </div>

              {saveMessage && (
                <p className="text-xs text-[#15803D] font-medium">{saveMessage}</p>
              )}

              <div className="pt-2 flex items-center justify-between gap-4 border-t border-slate-200">
                {!confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="text-xs font-medium text-[#B91C1C] hover:underline cursor-pointer"
                  >
                    Delete Avenue
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-[#B91C1C] font-medium">Confirm delete?</span>
                    <button
                      type="button"
                      onClick={handleDeleteApp}
                      className="px-2.5 py-1 text-xs font-semibold text-white bg-[#B91C1C] rounded cursor-pointer"
                    >
                      Yes, delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="px-2.5 py-1 text-xs text-slate-600 border border-slate-200 rounded cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                )}

                {!isArchived && (
                  <button
                    type="submit"
                    disabled={savingDetails}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#0F4C5C] rounded-md hover:bg-[#0B3B48] disabled:opacity-50 cursor-pointer"
                  >
                    {savingDetails ? 'Saving...' : 'Save Changes'}
                  </button>
                )}
              </div>
            </form>
          )}

          {activeTab === 'assets' && (
            <div className="space-y-6">
              {/* Linked Reminders */}
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-slate-900">
                  Scheduled Reminders
                </h3>
                <form
                  onSubmit={handleAddReminder}
                  className="border border-slate-200 rounded-lg p-4 space-y-2.5"
                >
                  <input
                    type="text"
                    value={remTitle}
                    onChange={(e) => setRemTitle(e.target.value)}
                    placeholder="Reminder title (e.g., Follow up with program manager)..."
                    maxLength={200}
                    required
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="date"
                      value={remDate}
                      onChange={(e) => setRemDate(e.target.value)}
                      required
                      className="px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-md"
                    />
                    <select
                      value={remUrgency}
                      onChange={(e) => setRemUrgency(e.target.value as ReminderUrgency)}
                      className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                    >
                      <option value="critical">Critical</option>
                      <option value="high">High</option>
                      <option value="normal">Normal</option>
                    </select>
                    <button
                      type="submit"
                      disabled={addingRem || !remTitle.trim()}
                      className="ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0F4C5C] rounded-md hover:bg-[#0B3B48] disabled:opacity-50 cursor-pointer"
                    >
                      <BellPlus className="w-3.5 h-3.5" />
                      <span>Schedule</span>
                    </button>
                  </div>
                </form>

                <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                  {linkedReminders.length === 0 ? (
                    <div className="p-4 text-xs text-slate-500">
                      No reminders linked to this application yet.
                    </div>
                  ) : (
                    linkedReminders.map((rem) => {
                      const urg = getUrgencyStyle(rem.urgency);
                      return (
                        <div
                          key={rem.id}
                          className="px-4 py-3 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p
                              className={`text-xs font-medium ${
                                rem.dismissed ? 'line-through text-slate-400' : 'text-slate-900'
                              }`}
                            >
                              {rem.title}
                            </p>
                            <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-500">
                              <span className={`px-1.5 py-0.5 border rounded ${urg.classes}`}>
                                {urg.label}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">
                                {formatShortDate(rem.remindAt)}
                              </span>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => toggleReminderDismissed(rem.id, !rem.dismissed)}
                            className="px-2.5 py-1 text-xs font-medium border border-slate-200 rounded hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                          >
                            {rem.dismissed ? 'Reopen' : 'Done'}
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Linked Documents */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Available Submission Documents
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenVaultTab();
                    }}
                    className="text-xs font-medium text-[#0F4C5C] hover:underline cursor-pointer"
                  >
                    Manage in Vault
                  </button>
                </div>

                <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                  {linkedDocs.length === 0 ? (
                    <div className="p-4 text-xs text-slate-500">
                      No documents linked yet. Open Document Vault to attach decks or Q&amp;A drafts.
                    </div>
                  ) : (
                    linkedDocs.map((docItem) => (
                      <div
                        key={docItem.id}
                        className="px-4 py-3 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <FileText className="w-4 h-4 text-[#0F4C5C] shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-slate-900 truncate">
                              {docItem.title}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {DOC_TYPE_LABELS[docItem.docType]} · {docItem.versionLabel} ·{' '}
                              {docItem.applicationId ? 'Specific' : 'Global Vault'}
                            </p>
                          </div>
                        </div>
                        {docItem.localAssetPath && (
                          <a
                            href={docItem.localAssetPath}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1 text-xs font-medium text-[#0F4C5C] border border-slate-200 rounded hover:bg-slate-50 whitespace-nowrap"
                          >
                            View PDF
                          </a>
                        )}
                        {docItem.externalUrl && (
                          <a
                            href={docItem.externalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1 text-xs font-medium text-[#0F4C5C] border border-slate-200 rounded hover:bg-slate-50 whitespace-nowrap"
                          >
                            Open Link
                          </a>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
