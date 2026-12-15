import React, { useMemo, useState } from 'react';
import { BellPlus, Check, RotateCcw, Trash2 } from 'lucide-react';
import type {
  AcceleratorApplication,
  DeadlineReminder,
  ReminderUrgency,
} from '../types/tracker';
import {
  createReminder,
  deleteReminder,
  toggleReminderDismissed,
} from '../services/trackerService';
import {
  daysUntil,
  formatShortDate,
  getTodayIso,
  getUrgencyStyle,
} from '../lib/dateUtils';

interface RemindersViewProps {
  uid: string;
  applications: AcceleratorApplication[];
  reminders: DeadlineReminder[];
  onOpenApplication: (app: AcceleratorApplication) => void;
}

export const RemindersView: React.FC<RemindersViewProps> = ({
  uid,
  applications,
  reminders,
  onOpenApplication,
}) => {
  const [filterMode, setFilterMode] = useState<'active' | 'completed'>('active');
  const [title, setTitle] = useState('');
  const [applicationId, setApplicationId] = useState('');
  const [remindAt, setRemindAt] = useState(getTodayIso());
  const [urgency, setUrgency] = useState<ReminderUrgency>('high');
  const [notes, setNotes] = useState('');
  const [creating, setCreating] = useState(false);

  const visibleReminders = useMemo(() => {
    const filtered = reminders.filter((r) =>
      filterMode === 'active' ? !r.dismissed : r.dismissed
    );
    return [...filtered].sort((a, b) => a.remindAt.localeCompare(b.remindAt));
  }, [reminders, filterMode]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || creating) return;
    setCreating(true);
    try {
      const matchedApp = applications.find((a) => a.id === applicationId);
      await createReminder(uid, {
        applicationId,
        applicationName: matchedApp ? matchedApp.name : 'General Roadmap',
        title: title.trim(),
        remindAt,
        urgency,
        notes: notes.trim(),
      });
      setTitle('');
      setNotes('');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Create Reminder */}
      <section className="lg:col-span-4 bg-white border border-slate-200 rounded-lg p-5">
        <h2 className="text-base font-semibold text-slate-900">
          Schedule Reminder
        </h2>
        <p className="text-xs text-slate-500 mt-0.5 mb-4">
          Set deadline alerts, follow-ups, and pilot review dates
        </p>

        <form onSubmit={handleCreate} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Reminder Title *
            </label>
            <input
              type="text"
              required
              maxLength={200}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Submit MassRobotics Fellowship portal"
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md focus:outline-none focus:border-[#0F4C5C]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Linked Application
            </label>
            <select
              value={applicationId}
              onChange={(e) => setApplicationId(e.target.value)}
              className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-md bg-white"
            >
              <option value="">General Roadmap (No specific app)</option>
              {applications.map((app) => (
                <option key={app.id} value={app.id}>
                  {app.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Remind Date *
              </label>
              <input
                type="date"
                required
                value={remindAt}
                onChange={(e) => setRemindAt(e.target.value)}
                className="w-full px-2.5 py-2 text-xs font-mono border border-slate-200 rounded-md bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Urgency
              </label>
              <select
                value={urgency}
                onChange={(e) => setUrgency(e.target.value as ReminderUrgency)}
                className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-md bg-white"
              >
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="normal">Normal</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Notes
            </label>
            <textarea
              rows={3}
              maxLength={500}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Key materials or contacts needed..."
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
            />
          </div>

          <button
            type="submit"
            disabled={creating || !title.trim()}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0F4C5C] rounded-md hover:bg-[#0B3B48] disabled:opacity-50 cursor-pointer"
          >
            <BellPlus className="w-4 h-4" />
            <span>{creating ? 'Scheduling...' : 'Add Reminder'}</span>
          </button>
        </form>
      </section>

      {/* Right: Reminders List */}
      <section className="lg:col-span-8 bg-white border border-slate-200 rounded-lg">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <h2 className="text-base font-semibold text-slate-900">
            Scheduled Deadlines &amp; Follow-ups
          </h2>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
            <button
              type="button"
              onClick={() => setFilterMode('active')}
              className={`px-3 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                filterMode === 'active'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Active ({reminders.filter((r) => !r.dismissed).length})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('completed')}
              className={`px-3 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                filterMode === 'completed'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Completed ({reminders.filter((r) => r.dismissed).length})
            </button>
          </div>
        </div>

        <div className="divide-y divide-slate-100">
          {visibleReminders.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              {filterMode === 'active'
                ? 'No active reminders. Schedule one on the left.'
                : 'No completed reminders yet.'}
            </div>
          ) : (
            visibleReminders.map((rem) => {
              const urg = getUrgencyStyle(rem.urgency);
              const diff = daysUntil(rem.remindAt);
              const linkedApp = applications.find((a) => a.id === rem.applicationId);

              return (
                <div
                  key={rem.id}
                  className="px-5 py-4 flex items-start justify-between gap-4 hover:bg-slate-50/70"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-1.5 py-0.5 text-[11px] font-medium border rounded ${urg.classes}`}
                      >
                        {urg.label}
                      </span>
                      <span className="text-sm font-semibold text-slate-900">
                        {rem.title}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono tabular-nums text-slate-700">
                        {formatShortDate(rem.remindAt)}
                      </span>
                      {diff !== null && !rem.dismissed && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`font-mono tabular-nums ${
                              diff <= 7 ? 'text-[#B91C1C] font-semibold' : 'text-slate-600'
                            }`}
                          >
                            {diff < 0
                              ? `${Math.abs(diff)}d overdue`
                              : diff === 0
                                ? 'Due today'
                                : `${diff}d remaining`}
                          </span>
                        </>
                      )}
                      {rem.applicationName && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{rem.applicationName}</span>
                        </>
                      )}
                    </div>

                    {rem.notes && (
                      <p className="text-xs text-slate-600 pt-1">{rem.notes}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {linkedApp && (
                      <button
                        type="button"
                        onClick={() => onOpenApplication(linkedApp)}
                        className="px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                      >
                        Open App
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => toggleReminderDismissed(rem.id, !rem.dismissed)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                    >
                      {rem.dismissed ? (
                        <>
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Reopen</span>
                        </>
                      ) : (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Done</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteReminder(rem.id)}
                      className="p-1.5 text-slate-400 hover:text-[#B91C1C] cursor-pointer"
                      aria-label="Delete reminder"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
};
