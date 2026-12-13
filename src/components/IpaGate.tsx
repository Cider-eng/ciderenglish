import React, { useMemo, useState } from 'react';
import { Volume2, CheckCircle2, XCircle, ArrowRight, RotateCw, Ear } from 'lucide-react';
import { IPA_ITEMS } from '../data/ipaData';
import { IpaCategory, IpaItem } from '../types/app';
import { speakEnglish } from '../utils/speech';

interface IpaGateProps {
  ipaPassCount: number;
  ipaMastered: boolean;
  sessionTestTaken: boolean;
  onCompleteTest: (score: number, passed: boolean) => void;
  onStartShadowing: () => void;
}

interface TestQuestion {
  id: string;
  type: 'A' | 'B';
  target: IpaItem;
  choices: IpaItem[];
}

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function generateIpaQuiz(): TestQuestion[] {
  // Exclude stress mark from single-phoneme word quiz or keep clear phoneme items (44 phonemes)
  const pool = IPA_ITEMS.filter((item) => item.category !== 'stress');
  const selectedTargets = shuffleArray(pool).slice(0, 5);

  return selectedTargets.map((target, idx) => {
    const distractors = shuffleArray(
      pool.filter((p) => p.id !== target.id && p.exampleWord !== target.exampleWord)
    ).slice(0, 3);
    const choices = shuffleArray([target, ...distractors]);
    const type: 'A' | 'B' = Math.random() < 0.5 ? 'A' : 'B';

    return {
      id: `q-${idx}-${target.id}`,
      type,
      target,
      choices,
    };
  });
}

export const IpaGate: React.FC<IpaGateProps> = ({
  ipaPassCount,
  ipaMastered,
  sessionTestTaken,
  onCompleteTest,
  onStartShadowing,
}) => {
  const [activeTab, setActiveTab] = useState<'practice' | 'test'>('practice');
  const [categoryFilter, setCategoryFilter] = useState<'all' | IpaCategory>('all');
  const [selectedIpa, setSelectedIpa] = useState<IpaItem>(IPA_ITEMS[0]);

  // Quiz state (retakeable freely)
  const [questions, setQuestions] = useState<TestQuestion[]>(() => generateIpaQuiz());
  const [currentQIndex, setCurrentQIndex] = useState(0);
  const [selectedChoiceId, setSelectedChoiceId] = useState<string | null>(null);
  const [answersCorrect, setAnswersCorrect] = useState<boolean[]>([]);
  const [quizResult, setQuizResult] = useState<{ score: number; passed: boolean } | null>(null);

  const filteredItems = useMemo(() => {
    if (categoryFilter === 'all') return IPA_ITEMS;
    return IPA_ITEMS.filter((item) => item.category === categoryFilter);
  }, [categoryFilter]);

  const remainingPasses = Math.max(0, 3 - ipaPassCount);

  const handleSelectPhoneme = (item: IpaItem) => {
    setSelectedIpa(item);
    speakEnglish(item.exampleWord, 0.85);
  };

  const handleRetakeTest = () => {
    setQuestions(generateIpaQuiz());
    setCurrentQIndex(0);
    setSelectedChoiceId(null);
    setAnswersCorrect([]);
    setQuizResult(null);
  };

  const handleOpenTestTab = () => {
    if (quizResult === null && answersCorrect.length === 0 && currentQIndex === 0) {
      setQuestions(generateIpaQuiz());
    }
    setActiveTab('test');
  };

  const currentQuestion = questions[currentQIndex];

  const handleAnswerChoice = (choice: IpaItem) => {
    if (selectedChoiceId !== null || quizResult !== null) return;
    setSelectedChoiceId(choice.id);
  };

  const handleNextQuestion = () => {
    if (selectedChoiceId === null || quizResult !== null) return;
    const isCorrect = selectedChoiceId === currentQuestion.target.id;
    const nextCorrect = [...answersCorrect, isCorrect];

    if (currentQIndex < questions.length - 1) {
      setAnswersCorrect(nextCorrect);
      setCurrentQIndex((prev) => prev + 1);
      setSelectedChoiceId(null);
    } else {
      const finalScore = nextCorrect.filter(Boolean).length;
      const passed = finalScore === 5;
      setAnswersCorrect(nextCorrect);
      setSelectedChoiceId(null);
      setQuizResult({ score: finalScore, passed });
      onCompleteTest(finalScore, passed);
    }
  };

  return (
    <div className="space-y-5">
      {/* Gate Header & Rationale */}
      <section className="bg-white rounded-2xl border border-[#E6E0D4] p-5 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-[#B8621B]">
              {ipaMastered
                ? '발음기호 마스터 완료 (3/3회 통과)'
                : `발음기호 관문 · 마스터까지 ${remainingPasses}회 남음 (${ipaPassCount}/3)`}
            </p>
            <h1 className="text-xl font-bold text-[#1F1D1A] mt-1">
              소리로 먼저 익히는 영어 발음기호
            </h1>
          </div>
          <div className="font-mono-num text-xs font-semibold text-[#5C564D] whitespace-nowrap pt-0.5">
            {ipaPassCount} / 3
          </div>
        </div>

        <p className="text-sm text-[#5C564D] leading-relaxed">
          소리를 알아야 따라 말할 수 있어요. 그래서 발음기호부터 시작해요.
        </p>

        {/* Progress dots (3 passes) */}
        <div className="flex items-center gap-2 pt-1">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className={`h-2 flex-1 rounded-full transition-colors ${
                idx < ipaPassCount ? 'bg-[#256852]' : 'bg-[#EFEAE0]'
              }`}
            />
          ))}
        </div>

        {/* Require completing the 5-question gate test before entering shadowing (unless already mastered) */}
        <div className="pt-2 space-y-2">
          {ipaMastered || sessionTestTaken ? (
            <button
              type="button"
              onClick={onStartShadowing}
              className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#1F1D1A] hover:bg-[#332F2A] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              오늘의 섀도잉 학습 시작하기
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={handleOpenTestTab}
                className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#B8621B] hover:bg-[#9C5114] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                관문 테스트(5문제) 먼저 풀기
                <ArrowRight className="w-4 h-4" />
              </button>
              <p className="text-xs text-[#847C70] text-center">
                관문 테스트 5문제를 마쳐야 오늘의 섀도잉이 열려요. (5/5 통과 못 해도 입장 가능)
              </p>
            </>
          )}
        </div>
      </section>

      {/* Practice / Test Tab Switcher */}
      <div className="grid grid-cols-2 gap-1 p-1 bg-[#EFEAE0] rounded-xl">
        <button
          type="button"
          onClick={() => setActiveTab('practice')}
          className={`min-h-[44px] rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
            activeTab === 'practice'
              ? 'bg-white text-[#1F1D1A] shadow-xs'
              : 'text-[#5C564D] hover:text-[#1F1D1A]'
          }`}
        >
          연습하기 (45개)
        </button>
        <button
          type="button"
          onClick={handleOpenTestTab}
          className={`min-h-[44px] rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
            activeTab === 'test'
              ? 'bg-white text-[#1F1D1A] shadow-xs'
              : 'text-[#5C564D] hover:text-[#1F1D1A]'
          }`}
        >
          관문 테스트 (5문제)
        </button>
      </div>

      {/* PRACTICE TAB */}
      {activeTab === 'practice' && (
        <div className="space-y-4">
          {/* Selected Phoneme Mouth Tip Card */}
          <div className="bg-white rounded-2xl border border-[#E6E0D4] p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3.5">
                <div className="w-14 h-14 rounded-xl bg-[#F9EFE4] border border-[#E8CEB0] flex items-center justify-center text-2xl font-bold text-[#9C5114]">
                  {selectedIpa.symbol}
                </div>
                <div>
                  <div className="flex items-baseline gap-2">
                    <span className="text-lg font-bold text-[#1F1D1A]">
                      {selectedIpa.exampleWord}
                    </span>
                    <span className="font-ipa text-sm text-[#5C564D]">
                      {selectedIpa.exampleIpa}
                    </span>
                  </div>
                  <p className="text-xs text-[#847C70] mt-0.5">{selectedIpa.exampleKo}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => speakEnglish(selectedIpa.exampleWord, 0.85)}
                aria-label="발음 듣기"
                className="min-h-[44px] min-w-[44px] px-3.5 rounded-xl bg-[#B8621B] hover:bg-[#9C5114] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Volume2 className="w-4 h-4" />
                듣기
              </button>
            </div>
            <div className="rounded-xl bg-[#FAF8F5] p-3 text-xs text-[#1F1D1A] leading-relaxed">
              <span className="font-semibold text-[#B8621B] mr-1.5">입 모양 팁</span>
              {selectedIpa.mouthTip}
            </div>
          </div>

          {/* Category Filter */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {(
              [
                { key: 'all', label: '전체 45' },
                { key: 'consonant', label: '자음 24' },
                { key: 'vowel', label: '모음 12' },
                { key: 'diphthong', label: '이중모음 8' },
                { key: 'stress', label: '강세 1' },
              ] as const
            ).map((cat) => (
              <button
                key={cat.key}
                type="button"
                onClick={() => setCategoryFilter(cat.key)}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                  categoryFilter === cat.key
                    ? 'bg-[#1F1D1A] text-white border-[#1F1D1A]'
                    : 'bg-white text-[#5C564D] border-[#E6E0D4] hover:text-[#1F1D1A]'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          {/* Phoneme Cards Grid */}
          <div className="grid grid-cols-4 sm:grid-cols-5 gap-2">
            {filteredItems.map((item) => {
              const active = selectedIpa.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectPhoneme(item)}
                  className={`min-h-[68px] p-2 rounded-xl border flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer ${
                    active
                      ? 'bg-[#F9EFE4] border-[#B8621B] text-[#9C5114]'
                      : 'bg-white border-[#E6E0D4] text-[#1F1D1A] hover:border-[#C9BFA9]'
                  }`}
                >
                  <span className="text-lg font-bold leading-tight">{item.symbol}</span>
                  <span className="text-[11px] text-[#847C70] truncate max-w-full">
                    {item.exampleWord}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* TEST TAB */}
      {activeTab === 'test' && (
        <div className="bg-white rounded-2xl border border-[#E6E0D4] p-5 space-y-4">
          {quizResult !== null ? (
            <div className="text-center py-4 space-y-3">
              <div
                className={`w-12 h-12 rounded-full mx-auto flex items-center justify-center ${
                  quizResult.score === 5
                    ? 'bg-[#E9F3EF] text-[#256852]'
                    : 'bg-[#F9EFE4] text-[#9C5114]'
                }`}
              >
                {quizResult.score === 5 ? (
                  <CheckCircle2 className="w-6 h-6" />
                ) : (
                  <RotateCw className="w-5 h-5" />
                )}
              </div>
              <div>
                <h2 className="text-lg font-bold text-[#1F1D1A]">
                  테스트 결과: {quizResult.score} / 5점
                </h2>
                <p className="text-sm text-[#5C564D] mt-1.5 leading-relaxed">
                  {quizResult.score === 5
                    ? ipaMastered
                      ? '누적 3회를 모두 통과해 발음기호를 마스터했어요! 다음부터는 바로 오늘의 학습으로 시작합니다.'
                      : `5문제 만점으로 통과했어요! 마스터까지 ${remainingPasses}회 남았습니다.`
                    : '5문제 만점(5/5)을 받아야 통과로 인정돼요. 다시 테스트를 풀거나, 바로 오늘의 섀도잉 학습을 시작할 수 있어요.'}
                </p>
              </div>
              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  onClick={onStartShadowing}
                  className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#B8621B] hover:bg-[#9C5114] text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  오늘의 섀도잉 학습으로 이동
                </button>
                <button
                  type="button"
                  onClick={handleRetakeTest}
                  className="w-full min-h-[44px] px-5 py-2.5 rounded-xl bg-[#FAF8F5] hover:bg-[#EFEAE0] border border-[#E6E0D4] text-[#1F1D1A] text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <RotateCw className="w-4 h-4" />
                  다시 테스트 풀기
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between text-xs text-[#847C70]">
                <span>5/5 만점 시 통과 인정</span>
                <span className="font-mono-num font-semibold text-[#1F1D1A]">
                  문제 {currentQIndex + 1} / 5
                </span>
              </div>

              {/* Question Prompt */}
              {currentQuestion.type === 'A' ? (
                <div className="rounded-xl bg-[#FAF8F5] border border-[#E6E0D4] p-4 space-y-2">
                  <span className="text-xs font-semibold text-[#B8621B]">
                    유형 A · 발음기호와 입 모양 팁에 맞는 단어를 고르세요
                  </span>
                  <div className="flex items-center gap-3 pt-1">
                    <span className="px-3 py-1.5 rounded-lg bg-white border border-[#E6E0D4] text-xl font-bold text-[#1F1D1A]">
                      /{currentQuestion.target.symbol}/
                    </span>
                    <p className="text-xs text-[#5C564D] leading-relaxed">
                      {currentQuestion.target.mouthTip}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl bg-[#FAF8F5] border border-[#E6E0D4] p-4 space-y-3">
                  <span className="text-xs font-semibold text-[#B8621B]">
                    유형 B · 소리를 듣고 알맞은 발음기호를 고르세요
                  </span>
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-xs text-[#5C564D]">
                      재생 버튼을 눌러 단어를 들어보세요
                    </p>
                    <button
                      type="button"
                      onClick={() => speakEnglish(currentQuestion.target.exampleWord, 0.85)}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-[#B8621B] hover:bg-[#9C5114] text-white text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      <Ear className="w-4 h-4" />
                      다시 듣기
                    </button>
                  </div>
                </div>
              )}

              {/* 4 Choices */}
              <div className="grid grid-cols-2 gap-2.5">
                {currentQuestion.choices.map((choice) => {
                  const isPicked = selectedChoiceId === choice.id;
                  const isTarget = choice.id === currentQuestion.target.id;
                  let style =
                    'bg-white border-[#E6E0D4] text-[#1F1D1A] hover:border-[#B8621B]';
                  if (selectedChoiceId !== null) {
                    if (isTarget) {
                      style = 'bg-[#E9F3EF] border-[#256852] text-[#256852]';
                    } else if (isPicked) {
                      style = 'bg-[#F9EFE4] border-[#B8621B] text-[#9C5114]';
                    }
                  }

                  return (
                    <button
                      key={choice.id}
                      type="button"
                      disabled={selectedChoiceId !== null}
                      onClick={() => handleAnswerChoice(choice)}
                      className={`min-h-[56px] p-3 rounded-xl border text-center transition-colors cursor-pointer ${style}`}
                    >
                      {currentQuestion.type === 'A' ? (
                        <div>
                          <div className="text-base font-bold">{choice.exampleWord}</div>
                          <div className="text-[11px] text-[#847C70] mt-0.5">
                            {choice.exampleKo}
                            {selectedChoiceId !== null && isTarget ? ' · 정답' : ''}
                            {selectedChoiceId !== null && isPicked && !isTarget ? ' · 오답' : ''}
                          </div>
                        </div>
                      ) : (
                        <div>
                          <div className="text-lg font-bold">/{choice.symbol}/</div>
                          <div className="text-[11px] text-[#847C70] mt-0.5">
                            {choice.category === 'consonant'
                              ? '자음'
                              : choice.category === 'vowel'
                              ? '모음'
                              : '이중모음'}
                            {selectedChoiceId !== null && isTarget ? ' · 정답' : ''}
                            {selectedChoiceId !== null && isPicked && !isTarget ? ' · 오답' : ''}
                          </div>
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Immediate Per-Question Feedback & Correct Answer */}
              {selectedChoiceId !== null && (
                <div
                  className={`rounded-xl border p-4 space-y-3 ${
                    selectedChoiceId === currentQuestion.target.id
                      ? 'bg-[#E9F3EF] border-[#B8D9CD]'
                      : 'bg-[#F9EFE4] border-[#E8CEB0]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-sm font-bold flex items-center gap-1.5 ${
                        selectedChoiceId === currentQuestion.target.id
                          ? 'text-[#256852]'
                          : 'text-[#9C5114]'
                      }`}
                    >
                      {selectedChoiceId === currentQuestion.target.id ? (
                        <>
                          <CheckCircle2 className="w-4 h-4" />
                          정답이에요!
                        </>
                      ) : (
                        <>
                          <XCircle className="w-4 h-4" />
                          틀렸어요!
                        </>
                      )}
                    </span>

                    <button
                      type="button"
                      onClick={() => speakEnglish(currentQuestion.target.exampleWord, 0.85)}
                      className="min-h-[36px] px-3 py-1 rounded-lg bg-white border border-[#E6E0D4] text-xs font-semibold text-[#1F1D1A] flex items-center gap-1 cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5 text-[#B8621B]" />
                      정답 듣기
                    </button>
                  </div>

                  <div className="text-xs text-[#1F1D1A] space-y-1">
                    <p>
                      <span className="font-semibold">정답:</span>{' '}
                      <span className="font-bold">/{currentQuestion.target.symbol}/</span> ·{' '}
                      <span className="font-bold">{currentQuestion.target.exampleWord}</span>{' '}
                      ({currentQuestion.target.exampleKo})
                    </p>
                    <p className="text-[#5C564D] leading-relaxed">
                      {currentQuestion.target.mouthTip}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleNextQuestion}
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#1F1D1A] hover:bg-[#332F2A] text-white text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    {currentQIndex < questions.length - 1 ? '다음 문제로' : '테스트 결과 보기'}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
