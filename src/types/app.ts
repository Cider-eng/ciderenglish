export type IpaCategory = 'consonant' | 'vowel' | 'diphthong' | 'stress';

export interface IpaItem {
  id: string;
  symbol: string;
  category: IpaCategory;
  exampleWord: string;
  exampleIpa: string;
  exampleKo: string;
  mouthTip: string;
}

export interface Sentence {
  id: string;
  en: string;
  ipa: string;
  ko: string;
  hint: string;
  startSec: number;
  endSec: number;
}

export interface Episode {
  id: string;
  dayNumber: number;
  title: string;
  sceneDesc: string;
  youtubeId: string;
  sentences: Sentence[];
}

export interface SentenceProgress {
  sentenceId: string;
  episodeId: string;
  completedDate: string; // YYYY-MM-DD
  nextReviewDate: string; // YYYY-MM-DD
  reviewCount: number; // 0->1d, 1->7d, 2->14d, 3->30d, 4->graduated
  graduated: boolean;
  step2Awarded: boolean;
  step3Awarded: boolean;
}

export interface DeductionRecord {
  date: string; // YYYY-MM-DD
  amount: number;
  reason: string;
}

export interface DepositPledge {
  active: boolean;
  durationDays: 7 | 14;
  startDate: string; // YYYY-MM-DD
  lockedAmount: number;
  remainingAmount: number;
  bonusAmount: number;
  lastCheckedDate: string;
  deductions: DeductionRecord[];
  completedCount: number;
}

export interface UserState {
  points: number;
  credits: number;
  ipaPassCount: number;
  ipaMastered: boolean;
  studyDates: string[]; // unique YYYY-MM-DD sorted ascending
  bestStreak: number;
  sentenceProgress: Record<string, SentenceProgress>;
  completedEpisodeIds: string[];
  depositPledge: DepositPledge | null;
  completed7DayPledge: boolean;
  iosInstallPromptShown: boolean;
}

export type AppTab = 'learn' | 'ipa' | 'progress';
