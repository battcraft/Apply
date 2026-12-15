import React from 'react';
import { ArrowUpRight, Check, ExternalLink, Plus, Sparkles } from 'lucide-react';
import {
  CATEGORY_LABELS,
  STATUS_LABELS,
  type AcceleratorApplication,
  type DeadlineReminder,
  type VaultDocument,
} from '../types/tracker';
import {
  daysUntil,
  formatShortDate,
  getDeadlineBadgeInfo,
  getStatusTextClass,
  getUrgencyStyle,
} from '../lib/dateUtils';
import type { NavTab } from './Sidebar';

interface OverviewDashboardProps {
  applications: AcceleratorApplication[];
  reminders: DeadlineReminder[];
  documents: VaultDocument[];
  seeding: boolean;
  onSeedRoadmap: () => void;
  onOpenApplication: (app: AcceleratorApplication) => void;
  onToggleReminder: (reminder: DeadlineReminder) => void;
  onNavigate: (tab: NavTab) => void;
  onOpenNewApplication: () => void;
}

export const OverviewDashboard: React.FC<OverviewDashboardProps> = ({
  applications,
  reminders,
  documents,
  seeding,
  onSeedRoadmap,
  onOpenApplication,
  onToggleReminder,
  onNavigate,
  onOpenNewApplication,
}) => {
  const activeApps = applications.filter(
    (a) => a.status !== 'archived' && a.status !== 'declined' && a.status !== 'closed_watch'
  );

  const urgentFixedApps = applications
    .filter((a) => {
      if (a.status === 'submitted' || a.status === 'accepted' || a.status === 'archived') {
        return false;
      }
      const d = daysUntil(a.deadlineDate);
      return d !== null && d <= 60;
    })
    .sort((a, b) => a.deadlineDate.localeCompare(b.deadlineDate));

  const totalTasks = applications.reduce((acc, a) => acc + (a.checklistTotal || 0), 0);
  const completedTasks = applications.reduce((acc, a) => acc + (a.checklistCompleted || 0), 0);
  const completionPct = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  const activeReminders = reminders
    .filter((r) => !r.dismissed)
    .sort((a, b) => a.remindAt.localeCompare(b.remindAt));

  const priorityOneApps = applications
    .filter((a) => a.priorityTier === 'priority_1' && a.status !== 'archived')
    .sort((a, b) => {
      if (a.deadlineDate && b.deadlineDate) return a.deadlineDate.localeCompare(b.deadlineDate);
      if (a.deadlineDate) return -1;
      if (b.deadlineDate) return 1;
      return a.name.localeCompare(b.name);
    });

  const categories = (['india_ecosystem', 'global_accelerator', 'pitch_competition'] as const).map(
    (cat) => {
      const list = applications.filter((a) => a.category === cat);
      const activeCount = list.filter(
        (a) => a.status !== 'closed_watch' && a.status !== 'declined' && a.status !== 'archived'
      ).length;
      const submittedCount = list.filter(
        (a) => a.status === 'submitted' || a.status === 'interview' || a.status === 'accepted'
      ).length;
      return {
        category: cat,
        label: CATEGORY_LABELS[cat],
        total: list.length,
        active: activeCount,
        submitted: submittedCount,
      };
    }
  );

  if (applications.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-8 md:p-10 max-w-3xl">
        <p className="text-xs font-medium text-[#0F4C5C]">Workspace Setup</p>
        <h2 className="text-2xl font-bold text-slate-900 mt-1">
          Initialize ZaZen’s 2027 Accelerator Roadmap
        </h2>
        <p className="text-sm text-slate-600 mt-3 leading-relaxed">
          Your database is connected and empty. Load all 25 verified global robotics accelerators, pitch competitions, and Chennai/India ecosystem grants—along with Priority 1 checklists, deadline reminders, and the ZaZen Robot Fleet Concept Deck v9—or create your first entry manually.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onSeedRoadmap}
            disabled={seeding}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0F4C5C] rounded-md hover:bg-[#0B3B48] disabled:opacity-60 transition-colors cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>
              {seeding ? 'Loading 25 avenues...' : 'Load ZaZen 2027 Roadmap (25 Avenues)'}
            </span>
          </button>
          <button
            type="button"
            onClick={onOpenNewApplication}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Application Manually</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* 4-column flat metric strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 bg-white border border-slate-200 rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Active Pipeline</p>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-bold font-mono tabular-nums text-slate-900">
              {activeApps.length}
            </span>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              of {applications.length} tracked
            </span>
          </div>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Deadlines within 60d</p>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-bold font-mono tabular-nums text-[#B45309]">
              {urgentFixedApps.length}
            </span>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              {activeReminders.length} open reminders
            </span>
          </div>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Submission Tasks</p>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-bold font-mono tabular-nums text-slate-900">
              {completedTasks}/{totalTasks}
            </span>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              {completionPct}% complete
            </span>
          </div>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Document Vault</p>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-bold font-mono tabular-nums text-slate-900">
              {documents.length}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('vault')}
              className="text-xs font-medium text-[#0F4C5C] hover:underline cursor-pointer"
            >
              Open vault
            </button>
          </div>
        </div>
      </div>

      {/* Main operational split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Immediate Deadlines & Active Reminders */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-lg">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Action Queue &amp; Reminders
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Chronological deadlines and scheduled founder follow-ups
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('reminders')}
              className="text-xs font-medium text-[#0F4C5C] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              All reminders
            </button>
          </div>

          {activeReminders.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm text-slate-600">All scheduled reminders are cleared.</p>
              <button
                type="button"
                onClick={() => onNavigate('reminders')}
                className="mt-3 px-3.5 py-2 text-xs font-medium text-[#0F4C5C] border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
              >
                Schedule a reminder
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {activeReminders.slice(0, 7).map((rem) => {
                const urgency = getUrgencyStyle(rem.urgency);
                const diff = daysUntil(rem.remindAt);
                const linkedApp = applications.find((a) => a.id === rem.applicationId);
                return (
                  <div
                    key={rem.id}
                    className="px-5 py-3.5 flex items-start justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={() => onToggleReminder(rem)}
                        title="Mark reminder done"
                        className="mt-0.5 w-5 h-5 rounded border border-slate-300 flex items-center justify-center text-transparent hover:border-[#0F4C5C] hover:text-[#0F4C5C] transition-colors shrink-0 cursor-pointer"
                        aria-label={`Mark ${rem.title} complete`}
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium text-slate-900">
                            {rem.title}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span
                            className={`px-1.5 py-0.5 border rounded text-[11px] font-medium ${urgency.classes}`}
                          >
                            {urgency.label}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums text-slate-700">
                            {formatShortDate(rem.remindAt)}
                          </span>
                          {diff !== null && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span
                                className={`font-mono tabular-nums ${
                                  diff <= 7 ? 'text-[#B91C1C] font-medium' : 'text-slate-500'
                                }`}
                              >
                                {diff < 0
                                  ? `${Math.abs(diff)}d overdue`
                                  : diff === 0
                                    ? 'Today'
                                    : `in ${diff}d`}
                              </span>
                            </>
                          )}
                          {rem.applicationName && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="truncate max-w-[220px]">
                                {rem.applicationName}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    {linkedApp && (
                      <button
                        type="button"
                        onClick={() => onOpenApplication(linkedApp)}
                        className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Open
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right: Priority 1 Execution Wave */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-lg">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                First-Wave Priority Targets
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Lead with Medic R290 kit/app + Scout drone service
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('pipeline')}
              className="text-xs font-medium text-[#0F4C5C] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Full pipeline
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {priorityOneApps.slice(0, 8).map((app) => {
              const dl = getDeadlineBadgeInfo(app.deadlineDate, app.deadlineType);
              return (
                <button
                  key={app.id}
                  type="button"
                  onClick={() => onOpenApplication(app)}
                  className="w-full text-left px-5 py-3.5 hover:bg-slate-50 transition-colors flex items-start justify-between gap-3 cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {app.name}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5 truncate">
                      {app.location} · {app.fundingValue}
                    </p>
                    <div className="mt-1.5 flex items-center gap-2 text-xs">
                      <span
                        className={`px-1.5 py-0.5 border rounded text-[11px] font-medium ${getStatusTextClass(
                          app.status
                        )}`}
                      >
                        {STATUS_LABELS[app.status]}
                      </span>
                      <span className="text-slate-400" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono tabular-nums text-slate-600">
                        {app.checklistCompleted}/{app.checklistTotal} tasks
                      </span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className={`text-xs font-mono tabular-nums ${dl.toneClass}`}>
                      {dl.countdown}
                    </p>
                    <p className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                      {dl.label}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Category Summary Strip + Strategic Deck Link */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-8 bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-900">
              Coverage by Geography &amp; Track
            </h2>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              {applications.length} total avenues
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {categories.map((cat) => {
              const pct = cat.total > 0 ? Math.round((cat.active / cat.total) * 100) : 0;
              return (
                <div key={cat.category} className="space-y-2">
                  <div className="flex items-baseline justify-between">
                    <span className="text-sm font-medium text-slate-900">{cat.label}</span>
                    <span className="text-xs font-mono tabular-nums text-slate-600">
                      {cat.active}/{cat.total} active
                    </span>
                  </div>
                  <div className="h-2 bg-slate-100 rounded overflow-hidden">
                    <div
                      className="h-full bg-[#0F4C5C] transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <p className="text-xs text-slate-500 font-mono tabular-nums">
                    {cat.submitted} submitted or in interview
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        <section className="lg:col-span-4 bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium text-[#0F4C5C]">Primary Narrative Asset</p>
            <h2 className="text-base font-semibold text-slate-900 mt-1">
              ZaZen Robot Fleet Deck v9
            </h2>
            <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
              21-slide concept deck ready for portal attachments. Emphasize existing 48V DC freezers, Stitch alerts, and staged Medic + Scout build order.
            </p>
          </div>
          <div className="mt-4 flex items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('vault')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#0F4C5C] rounded hover:bg-[#0B3B48] transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>Inspect in Vault</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
            <a
              href="/assets/aistudio/ZaZen_Robot_Fleet_Deck_v9_c83ee097.pdf"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <span>Open PDF</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </section>
      </div>
    </div>
  );
};
