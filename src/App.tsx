import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, Volume2, Award, CheckCircle2, ArrowRight, Lock } from 'lucide-react';
import { EPISODES } from './data/episodesData';
import { AppTab, DepositPledge, Sentence, UserState } from './types/app';
import {
  addDays,
  calculateCurrentStreak,
  getDueReviews,
  getNextReviewIntervalDays,
  getTodayEpisodeIndex,
  getTodayStr,
  loadUserState,
  recordStudyToday,
  saveUserState,
} from './utils/storage';
import { IpaGate } from './components/IpaGate';
import { ShadowingSession } from './components/ShadowingSession';
import { ReviewSession } from './components/ReviewSession';
import { ProgressDepositView } from './components/ProgressDepositView';
import {
  OfflineIndicator,
  OneTimeIOSMilestoneBanner,
  PWAInstallButton,
} from './components/PWAInstallBanner';

type LearnStage = 'ipa-gate' | 'shadowing' | 'review';

export default function App() {
  const [userState, setUserState] = useState<UserState>(() => loadUserState());
  const [activeTab, setActiveTab] = useState<AppTab>('learn');

  // If IPA is mastered, first screen is today's shadowing; otherwise IPA gate
  const [learnStage, setLearnStage] = useState<LearnStage>(() =>
    loadUserState().ipaMastered ? 'shadowing' : 'ipa-gate'
  );

  // Per-visit IPA test lock (1 test attempt per app entry)
  const [sessionTestTaken, setSessionTestTaken] = useState(false);
  const [sessionTestScore, setSessionTestScore] = useState<number | null>(null);

  // Episode selector (defaults to today's next uncompleted episode)
  const [episodeIndex, setEpisodeIndex] = useState<number>(() =>
    getTodayEpisodeIndex(loadUserState())
  );

  // One-time PWA install guidance banner after first fun achievement
  const [showFirstMilestoneInstallBanner, setShowFirstMilestoneInstallBanner] =
    useState(false);

  useEffect(() => {
    saveUserState(userState);
  }, [userState]);

  const currentEpisode = EPISODES[episodeIndex] ?? EPISODES[0];
  const dueReviews = useMemo(() => getDueReviews(userState), [userState]);
  const currentStreak = useMemo(
    () => calculateCurrentStreak(userState.studyDates),
    [userState.studyDates]
  );

  const completedSentenceIds = useMemo(
    () => new Set(Object.keys(userState.sentenceProgress)),
    [userState.sentenceProgress]
  );

  const triggerFirstFunMilestone = () => {
    setUserState((prev) => {
      if (!prev.iosInstallPromptShown) {
        setShowFirstMilestoneInstallBanner(true);
        return { ...prev, iosInstallPromptShown: true };
      }
      return prev;
    });
  };

  const handleCompleteIpaTest = (score: number, passed: boolean) => {
    setSessionTestTaken(true);
    setSessionTestScore(score);

    if (passed) {
      setUserState((prev) => {
        const nextPassCount = Math.min(3, prev.ipaPassCount + 1);
        const nextMastered = nextPassCount >= 3;
        return {
          ...prev,
          ipaPassCount: nextPassCount,
          ipaMastered: nextMastered,
          credits: prev.credits + 15,
        };
      });
      triggerFirstFunMilestone();
    }
  };

  const handleStep2Pass = (sentenceId: string) => {
    setUserState((prev) => {
      const existing = prev.sentenceProgress[sentenceId];
      if (existing?.step2Awarded) return prev;

      const updated: UserState = {
        ...prev,
        points: prev.points + 10,
        credits: prev.credits + 5,
        sentenceProgress: {
          ...prev.sentenceProgress,
          [sentenceId]: existing
            ? { ...existing, step2Awarded: true }
            : {
                sentenceId,
                episodeId: currentEpisode.id,
                completedDate: '',
                nextReviewDate: '',
                reviewCount: 0,
                graduated: false,
                step2Awarded: true,
                step3Awarded: false,
              },
        },
      };
      return updated;
    });
  };

  const handleStep3Pass = (sentence: Sentence, usedHint: boolean) => {
    const today = getTodayStr();
    const tomorrow = addDays(today, 1);

    setUserState((prev) => {
      const existing = prev.sentenceProgress[sentence.id];
      const alreadyRewarded = Boolean(existing?.step3Awarded);
      const earnedPoints = alreadyRewarded ? 0 : usedHint ? 20 : 30;
      const earnedCredits = alreadyRewarded ? 0 : 10;

      const nextProgress = {
        sentenceId: sentence.id,
        episodeId: currentEpisode.id,
        completedDate: existing?.completedDate || today,
        nextReviewDate: existing?.nextReviewDate || tomorrow,
        reviewCount: existing?.reviewCount ?? 0,
        graduated: existing?.graduated ?? false,
        step2Awarded: existing?.step2Awarded ?? true,
        step3Awarded: true,
      };

      const withProgress: UserState = {
        ...prev,
        points: prev.points + earnedPoints,
        credits: prev.credits + earnedCredits,
        sentenceProgress: {
          ...prev.sentenceProgress,
          [sentence.id]: nextProgress,
        },
      };
      return recordStudyToday(withProgress);
    });

    triggerFirstFunMilestone();
  };

  const handleEpisodeComplete = () => {
    setUserState((prev) => {
      if (prev.completedEpisodeIds.includes(currentEpisode.id)) return prev;
      return {
        ...prev,
        completedEpisodeIds: [...prev.completedEpisodeIds, currentEpisode.id],
      };
    });
  };

  const handleReviewPass = (sentenceId: string, usedHint: boolean) => {
    const today = getTodayStr();
    setUserState((prev) => {
      const existing = prev.sentenceProgress[sentenceId];
      if (!existing) return prev;

      const nextInterval = getNextReviewIntervalDays(existing.reviewCount);
      const graduated = nextInterval === null;
      const nextReviewDate = graduated ? '' : addDays(today, nextInterval);

      const earnedPoints = usedHint ? 20 : 30;
      const withReview: UserState = {
        ...prev,
        points: prev.points + earnedPoints,
        credits: prev.credits + 5,
        sentenceProgress: {
          ...prev.sentenceProgress,
          [sentenceId]: {
            ...existing,
            reviewCount: existing.reviewCount + 1,
            graduated,
            nextReviewDate,
          },
        },
      };
      return recordStudyToday(withReview);
    });
  };

  const handleReviewPostponeTomorrow = (sentenceId: string) => {
    const tomorrow = addDays(getTodayStr(), 1);
    setUserState((prev) => {
      const existing = prev.sentenceProgress[sentenceId];
      if (!existing) return prev;
      return {
        ...prev,
        sentenceProgress: {
          ...prev.sentenceProgress,
          [sentenceId]: {
            ...existing,
            nextReviewDate: tomorrow,
          },
        },
      };
    });
  };

  const handleStartDepositPledge = (durationDays: 7 | 14) => {
    const required = durationDays === 7 ? 70 : 140;
    const bonus = durationDays === 7 ? 20 : 40;
    const today = getTodayStr();

    setUserState((prev) => {
      if (prev.credits < required || prev.depositPledge?.active) return prev;
      const newPledge: DepositPledge = {
        active: true,
        durationDays,
        startDate: today,
        lockedAmount: required,
        remainingAmount: required,
        bonusAmount: bonus,
        lastCheckedDate: addDays(today, -1),
        deductions: [],
        completedCount: prev.depositPledge?.completedCount ?? 0,
      };
      return {
        ...prev,
        credits: prev.credits - required,
        depositPledge: newPledge,
      };
    });
  };

  const episodeDoneCount = currentEpisode.sentences.filter(
    (s) => userState.sentenceProgress[s.id]?.step3Awarded
  ).length;

  const canEnterShadowing = userState.ipaMastered || sessionTestTaken;

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#1F1D1A] flex flex-col">
      <OfflineIndicator />

      {/* Compact Sticky Top Header (Mobile-safe height <= 56px) */}
      <header className="sticky top-0 z-30 h-14 bg-[#FAF8F5]/92 backdrop-blur-md border-b border-[#E6E0D4]">
        <div className="max-w-5xl mx-auto h-full px-4 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setActiveTab('learn')}
            className="text-base font-bold tracking-tight text-[#1F1D1A] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Cider English
          </button>

          {/* Desktop Inline Navigation */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#5C564D]">
            <button
              type="button"
              onClick={() => setActiveTab('learn')}
              className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeTab === 'learn'
                  ? 'text-[#1F1D1A] font-semibold underline decoration-[#B8621B] decoration-2 underline-offset-4'
                  : 'hover:text-[#1F1D1A]'
              }`}
            >
              오늘의 학습
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('ipa')}
              className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeTab === 'ipa'
                  ? 'text-[#1F1D1A] font-semibold underline decoration-[#B8621B] decoration-2 underline-offset-4'
                  : 'hover:text-[#1F1D1A]'
              }`}
            >
              발음기호 연습
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('progress')}
              className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeTab === 'progress'
                  ? 'text-[#1F1D1A] font-semibold underline decoration-[#B8621B] decoration-2 underline-offset-4'
                  : 'hover:text-[#1F1D1A]'
              }`}
            >
              기록 · 보증금
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <span className="font-mono-num text-xs font-semibold text-[#5C564D] whitespace-nowrap">
              {userState.points}점 · {currentStreak}일째
            </span>
            <PWAInstallButton compact />
          </div>
        </div>
      </header>

      {/* Main Content Area: Mobile-first max-w-md centered, Desktop 2-column balanced */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 pt-4 pb-24 md:pb-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Primary Learning Deck (max-w-md ergonomic width on mobile, 7 cols on desktop) */}
          <div className="lg:col-span-7 w-full max-w-md mx-auto lg:max-w-none space-y-4">
            <OneTimeIOSMilestoneBanner
              visible={showFirstMilestoneInstallBanner}
              onDismiss={() => setShowFirstMilestoneInstallBanner(false)}
            />

            {activeTab === 'learn' && (
              <>
                {/* Session Flow Selector (Only shown clearly as today's roadmap) */}
                <div className="flex items-center justify-between gap-2 text-xs text-[#5C564D] px-1">
                  <div className="flex items-center gap-1.5 overflow-x-auto">
                    {!userState.ipaMastered && (
                      <>
                        <button
                          type="button"
                          onClick={() => setLearnStage('ipa-gate')}
                          className={`whitespace-nowrap shrink-0 cursor-pointer ${
                            learnStage === 'ipa-gate'
                              ? 'font-bold text-[#B8621B]'
                              : 'hover:text-[#1F1D1A]'
                          }`}
                        >
                          1. 발음기호 관문
                        </button>
                        <span aria-hidden="true">·</span>
                      </>
                    )}
                    <button
                      type="button"
                      disabled={!canEnterShadowing}
                      onClick={() => {
                        if (canEnterShadowing) setLearnStage('shadowing');
                      }}
                      className={`whitespace-nowrap shrink-0 flex items-center gap-1 ${
                        !canEnterShadowing
                          ? 'text-[#B0A89C] cursor-not-allowed'
                          : learnStage === 'shadowing'
                          ? 'font-bold text-[#B8621B] cursor-pointer'
                          : 'hover:text-[#1F1D1A] cursor-pointer'
                      }`}
                    >
                      {!canEnterShadowing && <Lock className="w-3 h-3" />}
                      {userState.ipaMastered ? '1. 새 영상 5문장' : '2. 새 영상 5문장'}
                    </button>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      disabled={!canEnterShadowing}
                      onClick={() => {
                        if (canEnterShadowing) setLearnStage('review');
                      }}
                      className={`whitespace-nowrap shrink-0 flex items-center gap-1 ${
                        !canEnterShadowing
                          ? 'text-[#B0A89C] cursor-not-allowed'
                          : learnStage === 'review'
                          ? 'font-bold text-[#B8621B] cursor-pointer'
                          : 'hover:text-[#1F1D1A] cursor-pointer'
                      }`}
                    >
                      {!canEnterShadowing && <Lock className="w-3 h-3" />}
                      {userState.ipaMastered
                        ? `2. 복습 (${dueReviews.length})`
                        : `3. 복습 (${dueReviews.length})`}
                    </button>
                  </div>
                </div>

                {learnStage === 'ipa-gate' && (
                  <IpaGate
                    ipaPassCount={userState.ipaPassCount}
                    ipaMastered={userState.ipaMastered}
                    sessionTestTaken={sessionTestTaken}
                    sessionTestScore={sessionTestScore}
                    onCompleteTest={handleCompleteIpaTest}
                    onStartShadowing={() => setLearnStage('shadowing')}
                  />
                )}

                {learnStage === 'shadowing' && (
                  <div className="space-y-4">
                    {/* Episode switcher */}
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                      {EPISODES.map((ep, idx) => {
                        const isDone = userState.completedEpisodeIds.includes(ep.id);
                        const isCurrent = idx === episodeIndex;
                        return (
                          <button
                            key={ep.id}
                            type="button"
                            onClick={() => setEpisodeIndex(idx)}
                            className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-semibold border whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-colors cursor-pointer ${
                              isCurrent
                                ? 'bg-[#1F1D1A] text-white border-[#1F1D1A]'
                                : isDone
                                ? 'bg-[#E9F3EF] text-[#256852] border-[#B8D9CD]'
                                : 'bg-white text-[#5C564D] border-[#E6E0D4] hover:text-[#1F1D1A]'
                            }`}
                          >
                            {isDone && <CheckCircle2 className="w-3.5 h-3.5" />}
                            {ep.dayNumber === 1
                              ? 'Day 1 · 라푼젤'
                              : `Day ${ep.dayNumber} (임시테스트)`}
                          </button>
                        );
                      })}
                    </div>

                    <ShadowingSession
                      key={currentEpisode.id}
                      episode={currentEpisode}
                      completedSentenceIds={completedSentenceIds}
                      onStep2Pass={handleStep2Pass}
                      onStep3Pass={handleStep3Pass}
                      onEpisodeComplete={handleEpisodeComplete}
                      dueReviewCount={dueReviews.length}
                      onStartReviews={() => setLearnStage('review')}
                    />
                  </div>
                )}

                {learnStage === 'review' && (
                  <ReviewSession
                    dueReviews={dueReviews}
                    onReviewPass={handleReviewPass}
                    onReviewPostponeTomorrow={handleReviewPostponeTomorrow}
                    onFinishAllReviews={() => setLearnStage('shadowing')}
                  />
                )}
              </>
            )}

            {activeTab === 'ipa' && (
              <IpaGate
                ipaPassCount={userState.ipaPassCount}
                ipaMastered={userState.ipaMastered}
                sessionTestTaken={sessionTestTaken}
                sessionTestScore={sessionTestScore}
                onCompleteTest={handleCompleteIpaTest}
                onStartShadowing={() => {
                  setActiveTab('learn');
                  setLearnStage(canEnterShadowing ? 'shadowing' : 'ipa-gate');
                }}
              />
            )}

            {activeTab === 'progress' && (
              <ProgressDepositView
                state={userState}
                onStartDepositPledge={handleStartDepositPledge}
              />
            )}
          </div>

          {/* Desktop Context Sidebar (Visible on lg+ so desktop feels complete and purposeful) */}
          <aside className="hidden lg:block lg:col-span-5 space-y-4 sticky top-20">
            <div className="bg-white rounded-2xl border border-[#E6E0D4] p-5 space-y-4">
              <div>
                <p className="text-xs font-semibold text-[#B8621B]">오늘의 학습 흐름</p>
                <h2 className="text-base font-bold text-[#1F1D1A] mt-0.5">
                  소리부터 문장까지 하루 루틴
                </h2>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('learn');
                    setLearnStage('ipa-gate');
                  }}
                  className="w-full p-3.5 rounded-xl bg-[#FAF8F5] border border-[#E6E0D4] hover:border-[#B8621B] text-left flex items-center justify-between transition-colors cursor-pointer"
                >
                  <div>
                    <div className="text-sm font-semibold text-[#1F1D1A]">
                      발음기호(IPA) 관문
                    </div>
                    <div className="text-xs text-[#5C564D] mt-0.5">
                      {userState.ipaMastered
                        ? '마스터 완료 (3/3회 통과)'
                        : sessionTestTaken
                        ? `${userState.ipaPassCount}/3회 통과 · 오늘 관문 테스트 완료`
                        : `${userState.ipaPassCount}/3회 통과 · 5문제 테스트 먼저 풀기`}
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#847C70]" />
                </button>

                <button
                  type="button"
                  disabled={!canEnterShadowing}
                  onClick={() => {
                    if (!canEnterShadowing) return;
                    setActiveTab('learn');
                    setLearnStage('shadowing');
                  }}
                  className={`w-full p-3.5 rounded-xl bg-[#FAF8F5] border border-[#E6E0D4] text-left flex items-center justify-between transition-colors ${
                    canEnterShadowing
                      ? 'hover:border-[#B8621B] cursor-pointer'
                      : 'opacity-60 cursor-not-allowed'
                  }`}
                >
                  <div>
                    <div className="text-sm font-semibold text-[#1F1D1A]">
                      새 영상 섀도잉 (Day {currentEpisode.dayNumber})
                    </div>
                    <div className="text-xs text-[#5C564D] mt-0.5">
                      {canEnterShadowing
                        ? `${episodeDoneCount} / ${currentEpisode.sentences.length} 문장 완료`
                        : '관문 테스트 완료 후 열립니다'}
                    </div>
                  </div>
                  {canEnterShadowing ? (
                    <ArrowRight className="w-4 h-4 text-[#847C70]" />
                  ) : (
                    <Lock className="w-4 h-4 text-[#847C70]" />
                  )}
                </button>

                <button
                  type="button"
                  disabled={!canEnterShadowing}
                  onClick={() => {
                    if (!canEnterShadowing) return;
                    setActiveTab('learn');
                    setLearnStage('review');
                  }}
                  className={`w-full p-3.5 rounded-xl bg-[#FAF8F5] border border-[#E6E0D4] text-left flex items-center justify-between transition-colors ${
                    canEnterShadowing
                      ? 'hover:border-[#B8621B] cursor-pointer'
                      : 'opacity-60 cursor-not-allowed'
                  }`}
                >
                  <div>
                    <div className="text-sm font-semibold text-[#1F1D1A]">
                      오늘 예정된 복습 (말하기)
                    </div>
                    <div className="text-xs text-[#5C564D] mt-0.5">
                      {!canEnterShadowing
                        ? '관문 테스트 완료 후 열립니다'
                        : dueReviews.length > 0
                        ? `오늘 복습할 문장 ${dueReviews.length}개`
                        : '오늘 예정된 복습이 없어요'}
                    </div>
                  </div>
                  {canEnterShadowing ? (
                    <ArrowRight className="w-4 h-4 text-[#847C70]" />
                  ) : (
                    <Lock className="w-4 h-4 text-[#847C70]" />
                  )}
                </button>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-[#E6E0D4] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#5C564D]">진도 요약</span>
                <button
                  type="button"
                  onClick={() => setActiveTab('progress')}
                  className="text-xs font-semibold text-[#B8621B] hover:underline cursor-pointer"
                >
                  보증금 · 기록 보기
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-[#FAF8F5] p-2.5">
                  <div className="text-[11px] text-[#847C70]">점수</div>
                  <div className="font-mono-num text-base font-bold text-[#1F1D1A]">
                    {userState.points}
                  </div>
                </div>
                <div className="rounded-xl bg-[#FAF8F5] p-2.5">
                  <div className="text-[11px] text-[#847C70]">연속</div>
                  <div className="font-mono-num text-base font-bold text-[#1F1D1A]">
                    {currentStreak}일
                  </div>
                </div>
                <div className="rounded-xl bg-[#FAF8F5] p-2.5">
                  <div className="text-[11px] text-[#847C70]">크레딧</div>
                  <div className="font-mono-num text-base font-bold text-[#B8621B]">
                    {userState.credits}
                  </div>
                </div>
              </div>
            </div>
          </aside>
        </div>
      </main>

      {/* Mobile Bottom Tab Bar (Compact 58px height to obey 15% mobile sticky cap) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E6E0D4] pb-safe">
        <div className="max-w-md mx-auto grid grid-cols-3 h-14 items-center">
          <button
            type="button"
            onClick={() => setActiveTab('learn')}
            className={`h-full flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
              activeTab === 'learn' ? 'text-[#B8621B]' : 'text-[#847C70]'
            }`}
          >
            <BookOpen className="w-5 h-5" />
            <span className="text-[11px] font-semibold">오늘의 학습</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('ipa')}
            className={`h-full flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
              activeTab === 'ipa' ? 'text-[#B8621B]' : 'text-[#847C70]'
            }`}
          >
            <Volume2 className="w-5 h-5" />
            <span className="text-[11px] font-semibold">발음기호</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('progress')}
            className={`h-full flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
              activeTab === 'progress' ? 'text-[#B8621B]' : 'text-[#847C70]'
            }`}
          >
            <Award className="w-5 h-5" />
            <span className="text-[11px] font-semibold">기록 · 보증금</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
