import { EPISODES } from '../data/episodesData';
import { DepositPledge, SentenceProgress, UserState } from '../types/app';

const STORAGE_KEY = 'sori_shadowing_pwa_v1';

export function getTodayStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDateStr(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(dateStr: string, days: number): string {
  const dt = parseDateStr(dateStr);
  dt.setDate(dt.getDate() + days);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function diffDays(fromStr: string, toStr: string): number {
  const a = parseDateStr(fromStr).getTime();
  const b = parseDateStr(toStr).getTime();
  return Math.round((b - a) / (1000 * 60 * 60 * 24));
}

export const DEFAULT_STATE: UserState = {
  points: 0,
  credits: 0,
  ipaPassCount: 0,
  ipaMastered: false,
  studyDates: [],
  bestStreak: 0,
  sentenceProgress: {},
  completedEpisodeIds: [],
  depositPledge: null,
  completed7DayPledge: false,
  iosInstallPromptShown: false,
};

export function loadUserState(): UserState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw) as Partial<UserState>;
    const merged: UserState = {
      ...DEFAULT_STATE,
      ...parsed,
      studyDates: Array.isArray(parsed.studyDates) ? parsed.studyDates : [],
      sentenceProgress: parsed.sentenceProgress ?? {},
      completedEpisodeIds: Array.isArray(parsed.completedEpisodeIds) ? parsed.completedEpisodeIds : [],
    };
    return evaluateDepositPledge(merged);
  } catch {
    return DEFAULT_STATE;
  }
}

export function saveUserState(state: UserState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function calculateCurrentStreak(studyDates: string[]): number {
  if (studyDates.length === 0) return 0;
  const dateSet = new Set(studyDates);
  const today = getTodayStr();
  const yesterday = addDays(today, -1);

  let cursor = dateSet.has(today) ? today : dateSet.has(yesterday) ? yesterday : '';
  if (!cursor) return 0;

  let count = 0;
  while (dateSet.has(cursor)) {
    count += 1;
    cursor = addDays(cursor, -1);
  }
  return count;
}

export function recordStudyToday(state: UserState): UserState {
  const today = getTodayStr();
  const hasToday = state.studyDates.includes(today);
  const nextStudyDates = hasToday
    ? state.studyDates
    : [...state.studyDates, today].sort();

  const currentStreak = calculateCurrentStreak(nextStudyDates);
  const nextBest = Math.max(state.bestStreak, currentStreak);

  const updated: UserState = {
    ...state,
    studyDates: nextStudyDates,
    bestStreak: nextBest,
  };
  return evaluateDepositPledge(updated);
}

export function getNextReviewIntervalDays(currentReviewCount: number): number | null {
  // 1일 -> 7일 -> 14일 -> 30일 확인 후 졸업
  if (currentReviewCount === 0) return 7;
  if (currentReviewCount === 1) return 14;
  if (currentReviewCount === 2) return 30;
  return null; // 30일 확인 통과 -> 졸업
}

export function getReviewStageLabel(reviewCount: number, graduated: boolean): string {
  if (graduated) return '졸업 완료';
  if (reviewCount === 0) return '1일 복습';
  if (reviewCount === 1) return '7일 복습';
  if (reviewCount === 2) return '14일 복습';
  return '30일 최종 확인';
}

export function getDueReviews(state: UserState): SentenceProgress[] {
  const today = getTodayStr();
  return Object.values(state.sentenceProgress)
    .filter((p) => !p.graduated && p.nextReviewDate && p.nextReviewDate <= today)
    .sort((a, b) => a.nextReviewDate.localeCompare(b.nextReviewDate));
}

export function getTodayEpisodeIndex(state: UserState): number {
  const nextIdx = EPISODES.findIndex((ep) => !state.completedEpisodeIds.includes(ep.id));
  if (nextIdx >= 0) return nextIdx;
  return EPISODES.length - 1;
}

export function evaluateDepositPledge(state: UserState): UserState {
  const pledge = state.depositPledge;
  if (!pledge || !pledge.active) return state;

  const today = getTodayStr();
  const studySet = new Set(state.studyDates);
  const deductions = [...pledge.deductions];
  let remaining = pledge.remainingAmount;

  // Check missed days from lastCheckedDate + 1 up to yesterday (within pledge window)
  const totalElapsedFromStart = diffDays(pledge.startDate, today);
  const lastDayIndexToAudit = Math.min(totalElapsedFromStart - 1, pledge.durationDays - 1);
  const startAuditIndex = Math.max(0, diffDays(pledge.startDate, pledge.lastCheckedDate) + 1);

  for (let i = startAuditIndex; i <= lastDayIndexToAudit; i += 1) {
    const checkDate = addDays(pledge.startDate, i);
    if (!studySet.has(checkDate) && remaining > 0) {
      const deduct = Math.min(10, remaining);
      remaining -= deduct;
      deductions.push({
        date: checkDate,
        amount: deduct,
        reason: '학습 미완료 차감',
      });
    }
  }

  const newLastChecked =
    lastDayIndexToAudit >= 0 ? addDays(pledge.startDate, lastDayIndexToAudit) : pledge.lastCheckedDate;

  // Check if pledge period is completed
  const allDaysCompletedPerfectly =
    deductions.length === 0 &&
    totalElapsedFromStart === pledge.durationDays - 1 &&
    studySet.has(today);

  const periodElapsed = totalElapsedFromStart >= pledge.durationDays;

  if (allDaysCompletedPerfectly || periodElapsed) {
    const isPerfect = deductions.length === 0;
    const payout = remaining + (isPerfect ? pledge.bonusAmount : 0);

    const finishedPledge: DepositPledge = {
      ...pledge,
      active: false,
      remainingAmount: 0,
      lastCheckedDate: today,
      deductions,
      completedCount: isPerfect ? pledge.completedCount + 1 : pledge.completedCount,
    };

    return {
      ...state,
      credits: state.credits + payout,
      depositPledge: finishedPledge,
      completed7DayPledge:
        state.completed7DayPledge || (isPerfect && pledge.durationDays === 7),
    };
  }

  return {
    ...state,
    depositPledge: {
      ...pledge,
      remainingAmount: remaining,
      lastCheckedDate: newLastChecked,
      deductions,
    },
  };
}
