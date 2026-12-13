import React, { useMemo, useState } from 'react';
import { CheckCircle2, HelpCircle, ArrowRight, RotateCcw } from 'lucide-react';
import { Episode, Sentence } from '../types/app';
import { YouTubeShadowPlayer } from './YouTubeShadowPlayer';
import { SpeakingTester } from './SpeakingTester';

interface ShadowingSessionProps {
  episode: Episode;
  completedSentenceIds: Set<string>;
  onStep2Pass: (sentenceId: string) => void;
  onStep3Pass: (sentence: Sentence, usedHint: boolean) => void;
  onEpisodeComplete: () => void;
  dueReviewCount: number;
  onStartReviews: () => void;
}

function shuffleWithSeed<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export const ShadowingSession: React.FC<ShadowingSessionProps> = ({
  episode,
  completedSentenceIds,
  onStep2Pass,
  onStep3Pass,
  onEpisodeComplete,
  dueReviewCount,
  onStartReviews,
}) => {
  const initialIdx = useMemo(() => {
    const idx = episode.sentences.findIndex((s) => !completedSentenceIds.has(s.id));
    return idx >= 0 ? idx : 0;
  }, [episode.id]);

  const [sentenceIdx, setSentenceIdx] = useState(initialIdx);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [sessionDone, setSessionDone] = useState(
    episode.sentences.every((s) => completedSentenceIds.has(s.id))
  );

  // Step 2 state
  const [showStep2Hint, setShowStep2Hint] = useState(false);
  const [selectedChoiceId, setSelectedChoiceId] = useState<string | null>(null);
  const [step2WrongId, setStep2WrongId] = useState<string | null>(null);
  const [stopSignal, setStopSignal] = useState(0);

  const sentence = episode.sentences[sentenceIdx];

  // Build 4 Korean choices: 1 correct + 3 distractors from other sentences in same video
  const step2Choices = useMemo(() => {
    const others = episode.sentences.filter((s) => s.id !== sentence.id);
    const distractors = shuffleWithSeed(others).slice(0, 3);
    return shuffleWithSeed([sentence, ...distractors]);
  }, [episode.id, sentence.id]);

  const handleSelectStep2Choice = (choice: Sentence) => {
    if (choice.id === sentence.id) {
      setSelectedChoiceId(choice.id);
      setStep2WrongId(null);
      onStep2Pass(sentence.id);
      window.setTimeout(() => {
        setSelectedChoiceId(null);
        setShowStep2Hint(false);
        setStopSignal((n) => n + 1);
        setStep(3);
      }, 650);
    } else {
      setStep2WrongId(choice.id);
    }
  };

  const handleCompleteStep3 = (usedHint: boolean) => {
    onStep3Pass(sentence, usedHint);

    if (sentenceIdx < episode.sentences.length - 1) {
      setSentenceIdx((prev) => prev + 1);
      setStep(1);
      setShowStep2Hint(false);
      setSelectedChoiceId(null);
      setStep2WrongId(null);
    } else {
      setSessionDone(true);
      onEpisodeComplete();
    }
  };

  const handleReplayEpisode = () => {
    setSentenceIdx(0);
    setStep(1);
    setSessionDone(false);
    setShowStep2Hint(false);
    setSelectedChoiceId(null);
    setStep2WrongId(null);
  };

  if (sessionDone) {
    return (
      <div className="bg-white rounded-2xl border border-[#E6E0D4] p-6 text-center space-y-4">
        <div className="w-12 h-12 rounded-full bg-[#E9F3EF] text-[#256852] mx-auto flex items-center justify-center">
          <CheckCircle2 className="w-6 h-6" />
        </div>
        <div>
          <p className="text-xs font-semibold text-[#256852]">
            Day {episode.dayNumber} · 5문장 완료
          </p>
          <h2 className="text-xl font-bold text-[#1F1D1A] mt-1">{episode.title}</h2>
          <p className="text-sm text-[#5C564D] mt-2 leading-relaxed">
            오늘의 새 영상 5문장을 모두 따라 말했어요.
            {dueReviewCount > 0
              ? ` 이제 예정된 복습 ${dueReviewCount}문장을 이어서 확인해 볼까요?`
              : ' 학습한 문장은 1일 · 7일 · 14일 · 30일 간격으로 자동 복습에 등장합니다.'}
          </p>
        </div>

        <div className="space-y-2.5 pt-2">
          {dueReviewCount > 0 && (
            <button
              type="button"
              onClick={onStartReviews}
              className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#B8621B] hover:bg-[#9C5114] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              예정된 복습 {dueReviewCount}문장 시작하기
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={handleReplayEpisode}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#F3EFE8] hover:bg-[#E8E1D5] text-[#1F1D1A] text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            이 영상 처음부터 다시 연습하기
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Episode Header & Sentence Step Progress */}
      <div className="bg-white rounded-2xl border border-[#E6E0D4] p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-semibold text-[#B8621B]">
              Day {episode.dayNumber} · 오늘의 애니메이션
            </p>
            <h2 className="text-base font-bold text-[#1F1D1A] mt-0.5">{episode.title}</h2>
          </div>
          <span className="font-mono-num text-xs font-semibold text-[#5C564D] whitespace-nowrap">
            문장 {sentenceIdx + 1} / {episode.sentences.length}
          </span>
        </div>

        {/* 5 sentence progress bars */}
        <div className="grid grid-cols-5 gap-1.5">
          {episode.sentences.map((s, idx) => {
            const done = idx < sentenceIdx || completedSentenceIds.has(s.id);
            const current = idx === sentenceIdx;
            return (
              <div
                key={s.id}
                className={`h-1.5 rounded-full transition-colors ${
                  current
                    ? 'bg-[#B8621B]'
                    : done
                    ? 'bg-[#256852]'
                    : 'bg-[#EFEAE0]'
                }`}
              />
            );
          })}
        </div>

        {/* 3-Step indicator */}
        <div className="grid grid-cols-3 gap-1.5 pt-1 text-center">
          {[
            { num: 1, label: '1. 보고 듣기' },
            { num: 2, label: '2. 뜻 고르기' },
            { num: 3, label: '3. 말하기' },
          ].map((item) => (
            <div
              key={item.num}
              className={`py-1.5 px-2 rounded-lg text-xs font-semibold ${
                step === item.num
                  ? 'bg-[#F9EFE4] text-[#9C5114]'
                  : step > item.num
                  ? 'bg-[#E9F3EF] text-[#256852]'
                  : 'bg-[#FAF8F5] text-[#847C70]'
              }`}
            >
              {item.label}
            </div>
          ))}
        </div>
      </div>

      {/* Video Player (Veil OFF in Step 1, Veil ON in Step 2 & Step 3) */}
      <div className="bg-white rounded-2xl border border-[#E6E0D4] p-4 space-y-4">
        <YouTubeShadowPlayer
          youtubeId={episode.youtubeId}
          sentenceText={sentence.en}
          startSec={sentence.startSec}
          endSec={sentence.endSec}
          veilActive={step !== 1}
          stopSignal={stopSignal}
          veilLabel={
            step === 2
              ? '가림막 상태 · 재생 버튼을 눌러 소리만 듣고 뜻을 맞혀보세요'
              : '가림막 상태 · 소리를 듣고 영어로 직접 말해보세요'
          }
        />

        {/* STEP 1: Watch, Read IPA + EN + KO, Listen */}
        {step === 1 && (
          <div className="space-y-4 pt-1">
            <div className="rounded-xl bg-[#FAF8F5] border border-[#E6E0D4] p-4 space-y-2">
              <p className="text-lg font-bold text-[#1F1D1A] leading-snug">
                {sentence.en}
              </p>
              <p className="font-ipa text-sm font-medium text-[#B8621B]">
                {sentence.ipa}
              </p>
              <p className="text-sm text-[#5C564D] pt-1 border-t border-[#E6E0D4]">
                {sentence.ko}
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setStopSignal((n) => n + 1);
                setStep(2);
              }}
              className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#1F1D1A] hover:bg-[#332F2A] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              충분히 들었어요 · 2단계 뜻 테스트
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* STEP 2: Korean Meaning Test (+10pt, Veil ON, 4 choices from same episode, hint) */}
        {step === 2 && (
          <div className="space-y-3 pt-1">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#1F1D1A]">
                방금 들은 문장의 한국어 뜻은? (+10점)
              </h3>
              <button
                type="button"
                onClick={() => setShowStep2Hint((prev) => !prev)}
                className="min-h-[38px] px-3 py-1 rounded-lg border border-[#E6E0D4] text-xs font-semibold text-[#5C564D] hover:text-[#1F1D1A] flex items-center gap-1 cursor-pointer"
              >
                <HelpCircle className="w-3.5 h-3.5 text-[#B8621B]" />
                핵심 어휘 힌트
              </button>
            </div>

            {showStep2Hint && (
              <div className="rounded-xl bg-[#FAF8F5] border border-[#E6E0D4] p-3 text-xs text-[#1F1D1A]">
                <span className="font-semibold text-[#B8621B] mr-1.5">어휘 힌트</span>
                {sentence.hint}
              </div>
            )}

            <div className="space-y-2">
              {step2Choices.map((choice) => {
                const isCorrectSelected = selectedChoiceId === choice.id;
                const isWrong = step2WrongId === choice.id;
                return (
                  <button
                    key={choice.id}
                    type="button"
                    disabled={selectedChoiceId !== null}
                    onClick={() => handleSelectStep2Choice(choice)}
                    className={`w-full min-h-[50px] px-4 py-3 rounded-xl border text-left text-sm font-medium transition-colors cursor-pointer ${
                      isCorrectSelected
                        ? 'bg-[#E9F3EF] border-[#256852] text-[#256852] font-semibold'
                        : isWrong
                        ? 'bg-[#F9EFE4] border-[#B8621B] text-[#9C5114]'
                        : 'bg-white border-[#E6E0D4] text-[#1F1D1A] hover:border-[#B8621B]'
                    }`}
                  >
                    {choice.ko}
                  </button>
                );
              })}
            </div>

            {step2WrongId && (
              <p className="text-xs text-[#9C5114]">
                아쉬워요! 위 가림막의 소리 듣기를 다시 눌러 확인해 보세요.
              </p>
            )}
          </div>
        )}

        {/* STEP 3: English Speaking Test (+30pt / +20pt with hint) */}
        {step === 3 && (
          <div className="space-y-3 pt-1">
            <div>
              <h3 className="text-sm font-bold text-[#1F1D1A]">
                3단계 · 이제 영어로 직접 말해보세요 (+30점 · 힌트 시 +20점)
              </h3>
              <p className="text-xs text-[#847C70] mt-0.5">
                구두점·대소문자는 무시하며, 단어 정확도 80% 이상이면 통과합니다.
              </p>
            </div>

            <SpeakingTester
              sentence={sentence}
              onBeforeStartMic={() => setStopSignal((n) => n + 1)}
              onPass={handleCompleteStep3}
              passLabel={
                sentenceIdx < episode.sentences.length - 1
                  ? '통과! 다음 문장으로'
                  : '통과! 오늘의 5문장 완료하기'
              }
            />
          </div>
        )}
      </div>
    </div>
  );
};
