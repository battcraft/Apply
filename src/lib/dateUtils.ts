import type { ApplicationStatus, DeadlineType, PriorityTier, ReminderUrgency } from '../types/tracker';

export function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function daysUntil(isoDate: string): number | null {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  const todayStr = getTodayIso();
  const [ty, tm, td] = todayStr.split('-').map(Number);
  const [dy, dm, dd] = isoDate.split('-').map(Number);
  const todayUtc = Date.UTC(ty, tm - 1, td);
  const targetUtc = Date.UTC(dy, dm - 1, dd);
  return Math.round((targetUtc - todayUtc) / 86400000);
}

export function formatShortDate(isoDate: string): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return '—';
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function getDeadlineBadgeInfo(
  deadlineDate: string,
  deadlineType: DeadlineType
): { label: string; countdown: string; toneClass: string } {
  if (deadlineType === 'rolling') {
    return {
      label: 'Rolling',
      countdown: 'Open',
      toneClass: 'text-[#0F4C5C]',
    };
  }
  if (deadlineType === 'closed') {
    return {
      label: 'Closed',
      countdown: 'Watch 2027',
      toneClass: 'text-slate-500',
    };
  }
  if (deadlineType === 'annual_watch' && !deadlineDate) {
    return {
      label: 'Annual Watch',
      countdown: 'TBA',
      toneClass: 'text-slate-600',
    };
  }
  const diff = daysUntil(deadlineDate);
  if (diff === null) {
    return {
      label: 'Unscheduled',
      countdown: '—',
      toneClass: 'text-slate-500',
    };
  }
  const formatted = formatShortDate(deadlineDate);
  if (diff < 0) {
    return {
      label: formatted,
      countdown: `${Math.abs(diff)}d overdue`,
      toneClass: 'text-[#DC2626] font-semibold',
    };
  }
  if (diff === 0) {
    return {
      label: formatted,
      countdown: 'Due today',
      toneClass: 'text-[#DC2626] font-semibold',
    };
  }
  if (diff <= 21) {
    return {
      label: formatted,
      countdown: `${diff}d left`,
      toneClass: 'text-[#B45309] font-semibold',
    };
  }
  return {
    label: formatted,
    countdown: `${diff}d left`,
    toneClass: 'text-slate-700',
  };
}

export function getStatusTextClass(status: ApplicationStatus): string {
  switch (status) {
    case 'accepted':
      return 'text-[#15803D] border-[#BBF7D0] bg-[#F0FDF4]';
    case 'submitted':
    case 'interview':
      return 'text-[#0F4C5C] border-[#CBD5E1] bg-[#F1F5F9]';
    case 'ready_to_submit':
      return 'text-[#B45309] border-[#FDE68A] bg-[#FFFBEB]';
    case 'drafting':
      return 'text-[#1D4ED8] border-[#BFDBFE] bg-[#EFF6FF]';
    case 'waitlisted':
      return 'text-[#92400E] border-[#FDE68A] bg-[#FFFBEB]';
    case 'declined':
      return 'text-[#B91C1C] border-[#FECACA] bg-[#FEF2F2]';
    case 'closed_watch':
    case 'archived':
      return 'text-slate-500 border-slate-200 bg-slate-50';
    default:
      return 'text-slate-700 border-slate-200 bg-white';
  }
}

export function getPriorityTextClass(tier: PriorityTier): string {
  switch (tier) {
    case 'priority_1':
      return 'text-[#0F4C5C] font-semibold';
    case 'priority_2':
      return 'text-slate-700 font-medium';
    default:
      return 'text-slate-500';
  }
}

export function getUrgencyStyle(urgency: ReminderUrgency): {
  label: string;
  classes: string;
} {
  switch (urgency) {
    case 'critical':
      return {
        label: 'Critical',
        classes: 'text-[#B91C1C] border-[#FECACA] bg-[#FEF2F2]',
      };
    case 'high':
      return {
        label: 'High',
        classes: 'text-[#B45309] border-[#FDE68A] bg-[#FFFBEB]',
      };
    default:
      return {
        label: 'Normal',
        classes: 'text-slate-700 border-slate-200 bg-slate-50',
      };
  }
}
