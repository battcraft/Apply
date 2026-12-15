import React, { useMemo, useState } from 'react';
import { ArrowUpDown, ExternalLink, Plus, Search } from 'lucide-react';
import {
  CATEGORY_LABELS,
  PRIORITY_LABELS,
  STATUS_LABELS,
  type AcceleratorApplication,
  type ApplicationCategory,
  type ApplicationStatus,
  type PriorityTier,
} from '../types/tracker';
import {
  getDeadlineBadgeInfo,
  getPriorityTextClass,
  getStatusTextClass,
} from '../lib/dateUtils';

interface PipelineBoardProps {
  applications: AcceleratorApplication[];
  onSelectApplication: (app: AcceleratorApplication) => void;
  onQuickStatusChange: (app: AcceleratorApplication, nextStatus: ApplicationStatus) => void;
  onOpenNewModal: () => void;
}

type SortKey = 'deadline' | 'priority' | 'name' | 'status';

export const PipelineBoard: React.FC<PipelineBoardProps> = ({
  applications,
  onSelectApplication,
  onQuickStatusChange,
  onOpenNewModal,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | ApplicationCategory>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | PriorityTier>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ApplicationStatus>('all');
  const [sortBy, setSortBy] = useState<SortKey>('deadline');

  const filteredApps = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = applications.filter((app) => {
      if (categoryFilter !== 'all' && app.category !== categoryFilter) return false;
      if (priorityFilter !== 'all' && app.priorityTier !== priorityFilter) return false;
      if (statusFilter !== 'all' && app.status !== statusFilter) return false;
      if (q) {
        const haystack =
          `${app.name} ${app.location} ${app.termsSummary} ${app.leadAssetFocus} ${app.nextAction}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    const priorityRank: Record<PriorityTier, number> = {
      priority_1: 0,
      priority_2: 1,
      watchlist: 2,
    };

    return [...list].sort((a, b) => {
      if (sortBy === 'priority') {
        const diff = priorityRank[a.priorityTier] - priorityRank[b.priorityTier];
        if (diff !== 0) return diff;
      }
      if (sortBy === 'name') {
        return a.name.localeCompare(b.name);
      }
      if (sortBy === 'status') {
        return a.status.localeCompare(b.status);
      }
      // Default deadline sort: fixed dates earliest first, then rolling, then annual_watch, then closed
      if (a.deadlineDate && b.deadlineDate) {
        return a.deadlineDate.localeCompare(b.deadlineDate);
      }
      if (a.deadlineDate) return -1;
      if (b.deadlineDate) return 1;
      const diff = priorityRank[a.priorityTier] - priorityRank[b.priorityTier];
      if (diff !== 0) return diff;
      return a.name.localeCompare(b.name);
    });
  }, [applications, searchQuery, categoryFilter, priorityFilter, statusFilter, sortBy]);

  return (
    <div className="space-y-4">
      {/* Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md overflow-x-auto">
            {(
              [
                { id: 'all', label: `All (${applications.length})` },
                { id: 'india_ecosystem', label: 'India Ecosystem' },
                { id: 'global_accelerator', label: 'Global Accelerators' },
                { id: 'pitch_competition', label: 'Pitch Competitions' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategoryFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  categoryFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onOpenNewModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F4C5C] rounded-md hover:bg-[#0B3B48] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Avenue</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-5 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter by name, city, terms, or Medic/Scout focus..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0F4C5C]"
            />
          </div>

          <div className="lg:col-span-3">
            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value as 'all' | PriorityTier)}
              aria-label="Filter by priority"
              className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-md text-slate-800 focus:outline-none focus:border-[#0F4C5C]"
            >
              <option value="all">All Priorities</option>
              <option value="priority_1">Priority 1 · Core Wave</option>
              <option value="priority_2">Priority 2 · Strategic</option>
              <option value="watchlist">Watchlist</option>
            </select>
          </div>

          <div className="lg:col-span-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | ApplicationStatus)}
              aria-label="Filter by status"
              className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-md text-slate-800 focus:outline-none focus:border-[#0F4C5C]"
            >
              <option value="all">All Statuses</option>
              {(Object.keys(STATUS_LABELS) as ApplicationStatus[]).map((st) => (
                <option key={st} value={st}>
                  {STATUS_LABELS[st]}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <div className="relative flex items-center">
              <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortKey)}
                aria-label="Sort applications"
                className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-md text-slate-800 focus:outline-none focus:border-[#0F4C5C]"
              >
                <option value="deadline">Sort: Deadline</option>
                <option value="priority">Sort: Priority</option>
                <option value="status">Sort: Status</option>
                <option value="name">Sort: Name</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* High-density Pipeline Data Grid */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                <th className="py-2.5 px-4">Program &amp; Location</th>
                <th className="py-2.5 px-3">Funding &amp; Equity</th>
                <th className="py-2.5 px-3">Deadline</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3 text-right">Tasks</th>
                <th className="py-2.5 px-4">Next Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredApps.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 px-4 text-center text-slate-500">
                    No applications match the active filters.
                  </td>
                </tr>
              ) : (
                filteredApps.map((app) => {
                  const dl = getDeadlineBadgeInfo(app.deadlineDate, app.deadlineType);
                  const isArchived = app.status === 'archived';
                  return (
                    <tr
                      key={app.id}
                      onClick={() => onSelectApplication(app)}
                      className="hover:bg-slate-50/90 transition-colors cursor-pointer align-top"
                    >
                      <td className="py-3 px-4 max-w-[280px]">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-slate-900 truncate">
                            {app.name}
                          </span>
                          {app.portalUrl && (
                            <a
                              href={app.portalUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              title="Open official portal"
                              className="text-slate-400 hover:text-[#0F4C5C] shrink-0"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          )}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                          <span>{app.location}</span>
                          <span aria-hidden="true">·</span>
                          <span>{CATEGORY_LABELS[app.category]}</span>
                          <span aria-hidden="true">·</span>
                          <span className={getPriorityTextClass(app.priorityTier)}>
                            {PRIORITY_LABELS[app.priorityTier]}
                          </span>
                        </div>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <p className="font-medium text-slate-900">{app.fundingValue || '—'}</p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {app.equityTerms || '—'}
                        </p>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <p className={`font-mono tabular-nums ${dl.toneClass}`}>
                          {dl.countdown}
                        </p>
                        <p className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                          {dl.label}
                        </p>
                      </td>

                      <td
                        className="py-3 px-3 whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <select
                          value={app.status}
                          disabled={isArchived}
                          onChange={(e) =>
                            onQuickStatusChange(app, e.target.value as ApplicationStatus)
                          }
                          aria-label={`Change status for ${app.name}`}
                          className={`px-2 py-1 text-[11px] font-medium border rounded cursor-pointer focus:outline-none ${getStatusTextClass(
                            app.status
                          )}`}
                        >
                          {(Object.keys(STATUS_LABELS) as ApplicationStatus[]).map((st) => (
                            <option key={st} value={st} className="bg-white text-slate-900">
                              {STATUS_LABELS[st]}
                            </option>
                          ))}
                        </select>
                      </td>

                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {app.checklistCompleted}/{app.checklistTotal}
                      </td>

                      <td className="py-3 px-4 max-w-[260px]">
                        <p className="text-slate-700 line-clamp-2">
                          {app.nextAction || app.termsSummary}
                        </p>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
