import React, { useState } from 'react';
import { ShieldCheck, CalendarCheck2, Coins, ArrowUpRight, CheckCircle2 } from 'lucide-react';
import { EPISODES } from '../data/episodesData';
import { UserState } from '../types/app';
import {
  calculateCurrentStreak,
  diffDays,
  getReviewStageLabel,
  getTodayStr,
} from '../utils/storage';

interface ProgressDepositViewProps {
  state: UserState;
  onStartDepositPledge: (durationDays: 7 | 14) => void;
}

export const ProgressDepositView: React.FC<ProgressDepositViewProps> = ({
  state,
  onStartDepositPledge,
}) => {
  const [selectedDuration, setSelectedDuration] = useState<7 | 14>(
    state.completed7DayPledge ? 14 : 7
  );

  const currentStreak = calculateCurrentStreak(state.studyDates);
  const today = getTodayStr();
  const studiedList = Object.values(state.sentenceProgress).sort((a, b) =>
    a.nextReviewDate.localeCompare(b.nextReviewDate)
  );

  const sentenceMap = new Map<string, { en: string; ko: string }>();
  for (const ep of EPISODES) {
    for (const s of ep.sentences) {
      sentenceMap.set(s.id, { en: s.en, ko: s.ko });
    }
  }

  const pledge = state.depositPledge;
  const requiredCredits = selectedDuration === 7 ? 70 : 140;
  const bonusCredits = selectedDuration === 7 ? 20 : 40;
  const canAfford = state.credits >= requiredCredits;

  const pledgeDayNum =
    pledge && pledge.active
      ? Math.min(pledge.durationDays, diffDays(pledge.startDate, today) + 1)
      : 0;

  return (
    <div className="space-y-5">
      {/* Progress Feedback Overview (No broken-streak shaming) */}
      <section className="bg-white rounded-2xl border border-[#E6E0D4] p-5 space-y-4">
        <div>
          <p className="text-xs font-semibold text-[#B8621B]">나의 학습 기록</p>
          <h2 className="text-lg font-bold text-[#1F1D1A] mt-0.5">
            꾸준함이 쌓이는 진도 피드백
          </h2>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-xl bg-[#FAF8F5] border border-[#E6E0D4] p-3">
            <span className="text-[11px] text-[#847C70] block">누적 진도 점수</span>
            <span className="font-mono-num text-lg font-bold text-[#1F1D1A] mt-1 block">
              {state.points.toLocaleString()}점
            </span>
          </div>
          <div className="rounded-xl bg-[#FAF8F5] border border-[#E6E0D4] p-3">
            <span className="text-[11px] text-[#847C70] block">연속 · 최고 기록</span>
            <span className="font-mono-num text-lg font-bold text-[#1F1D1A] mt-1 block">
              {currentStreak}일{' '}
              <span className="text-xs font-normal text-[#847C70]">
                / 최고 {state.bestStreak}일
              </span>
            </span>
          </div>
          <div className="rounded-xl bg-[#FAF8F5] border border-[#E6E0D4] p-3">
            <span className="text-[11px] text-[#847C70] block">학습 크레딧</span>
            <span className="font-mono-num text-lg font-bold text-[#B8621B] mt-1 block">
              {state.credits}
            </span>
          </div>
        </div>

        <p className="text-xs text-[#5C564D] leading-relaxed">
          점수와 크레딧은 2단계 뜻 테스트(+10점/+5크레딧), 3단계 말하기(+30점/+10크레딧), 복습 통과 시 자동으로 쌓여요.
        </p>
      </section>

      {/* Voluntary Deposit Mode */}
      <section className="bg-white rounded-2xl border border-[#E6E0D4] p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-[#5C564D] flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-[#256852]" />
              선택 옵션 · 실제 돈이 아닌 앱 크레딧
            </p>
            <h2 className="text-lg font-bold text-[#1F1D1A] mt-0.5">
              보증금 약속 모드
            </h2>
          </div>
          <span className="font-mono-num text-xs font-semibold text-[#5C564D] pt-0.5">
            보유 {state.credits} 크레딧
          </span>
        </div>

        {pledge && pledge.active ? (
          <div className="space-y-3">
            <div className="rounded-xl bg-[#E9F3EF] border border-[#B8D9CD] p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#256852]">
                  {pledge.durationDays}일 약속 진행 중
                </span>
                <span className="font-mono-num text-xs font-bold text-[#256852]">
                  {pledgeDayNum}일차 / {pledge.durationDays}일
                </span>
              </div>
              <p className="text-sm text-[#1F1D1A]">
                걸어둔 크레딧 <strong>{pledge.lockedAmount}</strong> 중 현재{' '}
                <strong>{pledge.remainingAmount} 크레딧</strong> 유지 중
              </p>
              <p className="text-xs text-[#5C564D]">
                하루라도 빠지지 않고 완주하면 전액 반환 + 보너스 {pledge.bonusAmount} 크레딧을 드려요.
              </p>
            </div>

            {pledge.deductions.length > 0 && (
              <div className="rounded-xl bg-[#FAF8F5] border border-[#E6E0D4] p-3.5 space-y-2">
                <span className="text-xs font-semibold text-[#5C564D]">차감 내역</span>
                <ul className="space-y-1.5">
                  {pledge.deductions.map((d, i) => (
                    <li
                      key={`${d.date}-${i}`}
                      className="flex items-center justify-between text-xs text-[#5C564D]"
                    >
                      <span>{d.date}</span>
                      <span className="font-mono-num font-semibold text-[#9C5114]">
                        -{d.amount} 크레딧
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {pledge && !pledge.active && pledge.completedCount > 0 && (
              <div className="rounded-xl bg-[#E9F3EF] border border-[#B8D9CD] p-3.5 flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#256852] shrink-0 mt-0.5" />
                <p className="text-xs text-[#1F1D1A] leading-relaxed">
                  이전 약속을 완주해 보너스를 받았어요! 이번에는{' '}
                  <strong>14일 약속</strong>에 도전해 볼까요?
                </p>
              </div>
            )}

            <p className="text-xs text-[#5C564D] leading-relaxed">
              원하는 분만 켜는 자율 약속이에요. 시작할 때 크레딧을 걸어두고, 하루 빠지면 10 크레딧이 차감되며, 기간을 완주하면 전액 반환과 보너스를 받아요.
            </p>

            {/* Duration selector (7 days default, 14 days suggested after completing 7 days) */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setSelectedDuration(7)}
                className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                  selectedDuration === 7
                    ? 'bg-[#F9EFE4] border-[#B8621B]'
                    : 'bg-[#FAF8F5] border-[#E6E0D4]'
                }`}
              >
                <div className="text-sm font-bold text-[#1F1D1A]">7일 약속 (기본)</div>
                <div className="text-[11px] text-[#5C564D] mt-0.5">
                  70 걸기 · 완주 시 +20 보너스
                </div>
              </button>

              <button
                type="button"
                onClick={() => setSelectedDuration(14)}
                className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                  selectedDuration === 14
                    ? 'bg-[#F9EFE4] border-[#B8621B]'
                    : 'bg-[#FAF8F5] border-[#E6E0D4]'
                }`}
              >
                <div className="text-sm font-bold text-[#1F1D1A]">
                  14일 약속 {state.completed7DayPledge ? '(추천)' : ''}
                </div>
                <div className="text-[11px] text-[#5C564D] mt-0.5">
                  140 걸기 · 완주 시 +40 보너스
                </div>
              </button>
            </div>

            <button
              type="button"
              disabled={!canAfford}
              onClick={() => onStartDepositPledge(selectedDuration)}
              className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-[#1F1D1A] hover:bg-[#332F2A] disabled:opacity-45 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Coins className="w-4 h-4" />
              {canAfford
                ? `${requiredCredits} 크레딧 걸고 ${selectedDuration}일 약속 시작 (보너스 +${bonusCredits})`
                : `${requiredCredits} 크레딧 필요 (학습으로 ${requiredCredits - state.credits} 더 모으기)`}
            </button>
          </div>
        )}
      </section>

      {/* Studied Sentences & SRS Schedule */}
      <section className="bg-white rounded-2xl border border-[#E6E0D4] p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[#1F1D1A] flex items-center gap-1.5">
            <CalendarCheck2 className="w-4 h-4 text-[#B8621B]" />
            복습 일정 ({studiedList.length}문장)
          </h2>
          <span className="text-xs text-[#847C70]">1일 → 7일 → 14일 → 30일</span>
        </div>

        {studiedList.length === 0 ? (
          <p className="text-xs text-[#847C70] py-3">
            아직 완료한 문장이 없어요. 오늘의 섀도잉 첫 문장을 완료하면 복습 일정이 자동으로 잡힙니다.
          </p>
        ) : (
          <div className="divide-y divide-[#EFEAE0]">
            {studiedList.map((item) => {
              const info = sentenceMap.get(item.sentenceId);
              if (!info) return null;
              return (
                <div key={item.sentenceId} className="py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#1F1D1A] truncate">
                      {info.en}
                    </p>
                    <p className="text-xs text-[#847C70] mt-0.5 truncate">{info.ko}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <span
                      className={`text-xs font-semibold block ${
                        item.graduated ? 'text-[#256852]' : 'text-[#B8621B]'
                      }`}
                    >
                      {getReviewStageLabel(item.reviewCount, item.graduated)}
                    </span>
                    <span className="font-mono-num text-[11px] text-[#847C70] flex items-center justify-end gap-0.5 mt-0.5">
                      {item.graduated ? (
                        '완료'
                      ) : (
                        <>
                          {item.nextReviewDate <= today ? '오늘 복습' : item.nextReviewDate}
                          <ArrowUpRight className="w-3 h-3" />
                        </>
                      )}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
