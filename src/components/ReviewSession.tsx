import React, { useMemo, useState } from 'react';
import { CheckCircle2, RotateCcw, ArrowRight } from 'lucide-react';
import { EPISODES } from '../data/episodesData';
import { Sentence, SentenceProgress } from '../types/app';
import { getReviewStageLabel } from '../utils/storage';
import { YouTubeShadowPlayer } from './YouTubeShadowPlayer';
import { SpeakingTester } from './SpeakingTester';

interface ReviewSessionProps {
  dueReviews: SentenceProgress[];
  onReviewPass: (sentenceId: string, usedHint: boolean) => void;
  onReviewPostponeTomorrow: (sentenceId: string) => void;
  onFinishAllReviews: () => void;
}

interface ReviewQueueItem {
  progress: SentenceProgress;
  sentence: Sentence;
  youtubeId: string;
  attemptInSession: 1 | 2;
}

export const ReviewSession: React.FC<ReviewSessionProps> = ({
  dueReviews,
  onReviewPass,
  onReviewPostponeTomorrow,
  onFinishAllReviews,
}) => {
  const initialQueue = useMemo<ReviewQueueItem[]>(() => {
    const map = new Map<string, { sentence: Sentence; youtubeId: string }>();
    for (const ep of EPISODES) {
      for (const s of ep.sentences) {
        map.set(s.id, { sentence: s, youtubeId: ep.youtubeId });
      }
    }
    return dueReviews
      .map<ReviewQueueItem | null>((p) => {
        const found = map.get(p.sentenceId);
        if (!found) return null;
        return {
          progress: p,
          sentence: found.sentence,
          youtubeId: found.youtubeId,
          attemptInSession: 1,
        };
      })
      .filter((item): item is ReviewQueueItem => item !== null);
  }, [dueReviews.map((d) => d.sentenceId).join(',')]);

  const [queue, setQueue] = useState<ReviewQueueItem[]>(initialQueue);
  const [completedCount, setCompletedCount] = useState(0);
  const [postponedCount, setPostponedCount] = useState(0);
  const [failNotice, setFailNotice] = useState<string | null>(null);
  const [stopSignal, setStopSignal] = useState(0);

  const currentItem = queue[0];

  const handlePassCurrent = (usedHint: boolean) => {
    if (!currentItem) return;
    setFailNotice(null);
    onReviewPass(currentItem.progress.sentenceId, usedHint);
    setCompletedCount((prev) => prev + 1);
    setQueue((prev) => prev.slice(1));
  };

  const handleFailCurrentAttempt = () => {
    if (!currentItem) return;
    if (currentItem.attemptInSession === 1) {
      // First miss today -> allow a second attempt later in the same session
      setFailNotice(
        '이번 시도는 아쉽게 놓쳤어요. 오늘 복습에서 한 번 더 다시 도전할 수 있어요.'
      );
    } else {
      setFailNotice(
        '두 번째 시도에서도 아쉽게 놓쳤어요. 내일 복습으로 넘겨 다시 만나요.'
      );
    }
  };

  const handleMoveOnAfterMiss = () => {
    if (!currentItem) return;
    setFailNotice(null);
    if (currentItem.attemptInSession === 1) {
      // Re-queue once for same-day 2nd attempt
      const requeued: ReviewQueueItem = {
        ...currentItem,
        attemptInSession: 2,
      };
      setQueue((prev) => [...prev.slice(1), requeued]);
    } else {
      // Failed 2nd attempt -> postpone to tomorrow
      onReviewPostponeTomorrow(currentItem.progress.sentenceId);
      setPostponedCount((prev) => prev + 1);
      setQueue((prev) => prev.slice(1));
    }
  };

  if (!currentItem) {
    return (
      <div className="bg-white rounded-2xl border border-[#E6E0D4] p-6 text-center space-y-4">
        <div className="w-12 h-12 rounded-full bg-[#E9F3EF] text-[#256852] mx-auto flex items-center justify-center">
          <CheckCircle2 className="w-6 h-6" />
        </div>
        <div>
          <p className="text-xs font-semibold text-[#256852]">오늘의 복습 완료</p>
          <h2 className="text-xl font-bold text-[#1F1D1A] mt-1">
            예정된 복습을 모두 마쳤어요
          </h2>
          <p className="text-sm text-[#5C564D] mt-2 leading-relaxed">
            완료한 문장 {completedCount}개
            {postponedCount > 0 ? ` · 내일 다시 복습할 문장 ${postponedCount}개` : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={onFinishAllReviews}
          className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#1F1D1A] hover:bg-[#332F2A] text-white text-sm font-semibold transition-colors cursor-pointer"
        >
          오늘의 학습 화면으로 돌아가기
        </button>
      </div>
    );
  }

  const stageLabel = getReviewStageLabel(
    currentItem.progress.reviewCount,
    currentItem.progress.graduated
  );

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-[#E6E0D4] p-4 flex items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-[#B8621B]">
            복습 말하기 · {stageLabel}
            {currentItem.attemptInSession === 2 ? ' (오늘 마지막 재도전)' : ''}
          </p>
          <h2 className="text-base font-bold text-[#1F1D1A] mt-0.5">
            가림막 상태에서 소리 듣고 영어로 말하기
          </h2>
        </div>
        <span className="font-mono-num text-xs font-semibold text-[#5C564D] whitespace-nowrap">
          남은 {queue.length}개
        </span>
      </div>

      <div className="bg-white rounded-2xl border border-[#E6E0D4] p-4 space-y-4">
        <YouTubeShadowPlayer
          youtubeId={currentItem.youtubeId}
          sentenceText={currentItem.sentence.en}
          startSec={currentItem.sentence.startSec}
          endSec={currentItem.sentence.endSec}
          veilActive={true}
          stopSignal={stopSignal}
          veilLabel="복습 가림막 · 소리 듣기를 눌러 영어로 따라 말해보세요"
        />

        {failNotice && (
          <div className="rounded-xl bg-[#F9EFE4] border border-[#E8CEB0] p-3.5 space-y-2.5">
            <p className="text-xs text-[#9C5114] leading-relaxed">{failNotice}</p>
            <button
              type="button"
              onClick={handleMoveOnAfterMiss}
              className="min-h-[40px] px-4 py-2 rounded-lg bg-white border border-[#E8CEB0] text-xs font-semibold text-[#9C5114] hover:bg-[#FAF8F5] flex items-center gap-1.5 cursor-pointer"
            >
              {currentItem.attemptInSession === 1 ? (
                <>
                  <RotateCcw className="w-3.5 h-3.5" />
                  오늘 한 번 더 풀기 (뒤로 넘기기)
                </>
              ) : (
                <>
                  <ArrowRight className="w-3.5 h-3.5" />
                  내일 다시 복습하기
                </>
              )}
            </button>
          </div>
        )}

        <SpeakingTester
          sentence={currentItem.sentence}
          onBeforeStartMic={() => setStopSignal((n) => n + 1)}
          onPass={handlePassCurrent}
          onFailAttempt={handleFailCurrentAttempt}
          passLabel={
            queue.length > 1 ? '복습 통과! 다음 문장으로' : '복습 통과! 오늘 복습 마치기'
          }
        />
      </div>
    </div>
  );
};
