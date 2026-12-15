import React, { useState } from 'react';
import { X } from 'lucide-react';
import {
  CATEGORY_LABELS,
  DEADLINE_TYPE_LABELS,
  PRIORITY_LABELS,
  STATUS_LABELS,
  type ApplicationCategory,
  type ApplicationStatus,
  type DeadlineType,
  type PriorityTier,
} from '../types/tracker';
import { createApplication } from '../services/trackerService';

interface NewApplicationModalProps {
  uid: string;
  onClose: () => void;
}

export const NewApplicationModal: React.FC<NewApplicationModalProps> = ({
  uid,
  onClose,
}) => {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<ApplicationCategory>('global_accelerator');
  const [location, setLocation] = useState('');
  const [termsSummary, setTermsSummary] = useState('');
  const [fundingValue, setFundingValue] = useState('');
  const [equityTerms, setEquityTerms] = useState('');
  const [priorityTier, setPriorityTier] = useState<PriorityTier>('priority_1');
  const [status, setStatus] = useState<ApplicationStatus>('researching');
  const [deadlineType, setDeadlineType] = useState<DeadlineType>('fixed');
  const [deadlineDate, setDeadlineDate] = useState('');
  const [cohortWindow, setCohortWindow] = useState('');
  const [leadAssetFocus, setLeadAssetFocus] = useState('Medic kit/app + Scout drone service');
  const [portalUrl, setPortalUrl] = useState('');
  const [nextAction, setNextAction] = useState('');
  const [submissionNotes, setSubmissionNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !location.trim() || !termsSummary.trim() || submitting) return;
    setSubmitting(true);
    try {
      await createApplication(uid, {
        name,
        category,
        location,
        termsSummary,
        fundingValue,
        equityTerms,
        priorityTier,
        status,
        deadlineType,
        deadlineDate,
        cohortWindow,
        leadAssetFocus,
        portalUrl,
        submissionNotes,
        nextAction,
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div
        className="bg-white border border-slate-200 rounded-lg w-full max-w-xl max-h-[90vh] flex flex-col"
        role="dialog"
        aria-modal="true"
        aria-label="Add accelerator or grant application"
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">
            Add Accelerator or Grant Avenue
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-800 cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Program Name *
              </label>
              <input
                type="text"
                required
                maxLength={160}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., MassRobotics Physical AI"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Location *
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g., Chennai / Virtual"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ApplicationCategory)}
                className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-md bg-white"
              >
                {(Object.keys(CATEGORY_LABELS) as ApplicationCategory[]).map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_LABELS[c]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Priority
              </label>
              <select
                value={priorityTier}
                onChange={(e) => setPriorityTier(e.target.value as PriorityTier)}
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
                Initial Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ApplicationStatus)}
                className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-md bg-white"
              >
                {(Object.keys(STATUS_LABELS) as ApplicationStatus[])
                  .filter((s) => s !== 'archived')
                  .map((s) => (
                    <option key={s} value={s}>
                      {STATUS_LABELS[s]}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Deadline Type
              </label>
              <select
                value={deadlineType}
                onChange={(e) => setDeadlineType(e.target.value as DeadlineType)}
                className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-md bg-white"
              >
                {(Object.keys(DEADLINE_TYPE_LABELS) as DeadlineType[]).map((d) => (
                  <option key={d} value={d}>
                    {DEADLINE_TYPE_LABELS[d]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Deadline Date
              </label>
              <input
                type="date"
                value={deadlineDate}
                onChange={(e) => setDeadlineDate(e.target.value)}
                className="w-full px-2.5 py-2 text-xs font-mono border border-slate-200 rounded-md bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Cohort Window
              </label>
              <input
                type="text"
                maxLength={120}
                value={cohortWindow}
                onChange={(e) => setCohortWindow(e.target.value)}
                placeholder="e.g., Spring 2027"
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
                maxLength={120}
                value={fundingValue}
                onChange={(e) => setFundingValue(e.target.value)}
                placeholder="e.g., Up to ₹50L grant"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Equity Terms
              </label>
              <input
                type="text"
                maxLength={120}
                value={equityTerms}
                onChange={(e) => setEquityTerms(e.target.value)}
                placeholder="e.g., 0% Equity"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Fit &amp; Terms Summary *
            </label>
            <input
              type="text"
              required
              maxLength={400}
              value={termsSummary}
              onChange={(e) => setTermsSummary(e.target.value)}
              placeholder="Eligibility, grant/equity details, and key requirements..."
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Lead Asset Focus
            </label>
            <input
              type="text"
              maxLength={160}
              value={leadAssetFocus}
              onChange={(e) => setLeadAssetFocus(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Portal URL
              </label>
              <input
                type="url"
                maxLength={400}
                value={portalUrl}
                onChange={(e) => setPortalUrl(e.target.value)}
                placeholder="https://..."
                className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Immediate Next Action
              </label>
              <input
                type="text"
                maxLength={240}
                value={nextAction}
                onChange={(e) => setNextAction(e.target.value)}
                placeholder="First concrete step..."
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Submission Notes
            </label>
            <textarea
              rows={3}
              maxLength={4000}
              value={submissionNotes}
              onChange={(e) => setSubmissionNotes(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
            />
          </div>

          <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0F4C5C] rounded-md hover:bg-[#0B3B48] disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Saving...' : 'Create Application'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
