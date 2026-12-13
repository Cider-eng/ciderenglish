import React, { useEffect, useRef, useState } from 'react';
import { Mic, Square, Keyboard, CheckCircle2, Eye, HelpCircle } from 'lucide-react';
import { Sentence } from '../types/app';
import {
  evaluateSpeakingAccuracy,
  isSpeechRecognitionSupported,
  SpeakingEvalResult,
} from '../utils/speech';

interface SpeechRecognitionAlternative {
  transcript: string;
}

interface SpeechRecognitionResult {
  0: SpeechRecognitionAlternative;
  isFinal: boolean;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResult>;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  onstart: (() => void) | null;
  onaudiostart: (() => void) | null;
  onspeechstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
}

type MicPhase = 'idle' | 'connecting' | 'listening' | 'hearing' | 'analyzing';

function playMicCue(type: 'start' | 'stop'): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const now = ctx.currentTime;
    if (type === 'start') {
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(760, now + 0.08);
    } else {
      osc.frequency.setValueAtTime(620, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.08);
    }
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
    osc.onended = () => {
      ctx.close().catch(() => {});
    };
  } catch {
    // ignore audio cue failure
  }
}

interface SpeakingTesterProps {
  sentence: Sentence;
  onPass: (usedHint: boolean) => void;
  onFailAttempt?: () => void;
  onBeforeStartMic?: () => void;
  passLabel?: string;
}

export const SpeakingTester: React.FC<SpeakingTesterProps> = ({
  sentence,
  onPass,
  onFailAttempt,
  onBeforeStartMic,
  passLabel = '다음으로',
}) => {
  const speechSupported = isSpeechRecognitionSupported();
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const flashTimerRef = useRef<number | null>(null);
  const elapsedTimerRef = useRef<number | null>(null);
  const analyzeTimeoutRef = useRef<number | null>(null);
  const resultBoxRef = useRef<HTMLDivElement | null>(null);

  const latestTranscriptRef = useRef('');
  const evaluatedCurrentRunRef = useRef(false);
  const hadErrorInRunRef = useRef(false);

  const [inputMode, setInputMode] = useState<'mic' | 'typing'>(
    speechSupported ? 'mic' : 'typing'
  );
  const [micPhase, setMicPhase] = useState<MicPhase>('idle');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [micError, setMicError] = useState<string | null>(null);
  const [transcript, setTranscript] = useState('');
  const [typedText, setTypedText] = useState('');
  const [evalResult, setEvalResult] = useState<SpeakingEvalResult | null>(null);

  // Progressive 3-stage hints: 1=IPA, 2=Korean, 3=English flash (2.5s only)
  const [hintLevel, setHintLevel] = useState<0 | 1 | 2 | 3>(0);
  const [englishFlashVisible, setEnglishFlashVisible] = useState(false);

  const clearTimers = () => {
    if (elapsedTimerRef.current !== null) {
      window.clearInterval(elapsedTimerRef.current);
      elapsedTimerRef.current = null;
    }
    if (analyzeTimeoutRef.current !== null) {
      window.clearTimeout(analyzeTimeoutRef.current);
      analyzeTimeoutRef.current = null;
    }
  };

  useEffect(() => {
    setMicPhase('idle');
    setElapsedSec(0);
    setLiveTranscript('');
    latestTranscriptRef.current = '';
    evaluatedCurrentRunRef.current = false;
    hadErrorInRunRef.current = false;
    setMicError(null);
    setTranscript('');
    setTypedText('');
    setEvalResult(null);
    setHintLevel(0);
    setEnglishFlashVisible(false);
    clearTimers();

    return () => {
      clearTimers();
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
    };
  }, [sentence.id]);

  const revealNextHint = () => {
    if (hintLevel < 3) {
      const next = (hintLevel + 1) as 1 | 2 | 3;
      setHintLevel(next);
      if (next === 3) {
        setEnglishFlashVisible(true);
        if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
        flashTimerRef.current = window.setTimeout(() => {
          setEnglishFlashVisible(false);
        }, 2500);
      }
    } else {
      setEnglishFlashVisible(true);
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
      flashTimerRef.current = window.setTimeout(() => {
        setEnglishFlashVisible(false);
      }, 2500);
    }
  };

  const evaluateText = (text: string) => {
    const res = evaluateSpeakingAccuracy(text, sentence.en);
    setEvalResult(res);
    if (!res.passed && onFailAttempt) {
      onFailAttempt();
    }
    window.setTimeout(() => {
      resultBoxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 60);
  };

  const finalizeRun = () => {
    clearTimers();
    setMicPhase('idle');
    if (evaluatedCurrentRunRef.current) return;

    const captured = latestTranscriptRef.current.trim();
    if (captured) {
      evaluatedCurrentRunRef.current = true;
      setTranscript(captured);
      evaluateText(captured);
    } else if (!hadErrorInRunRef.current) {
      setMicError(
        '인식된 영어 단어가 없어요. 마이크가 켜진 뒤 영어로 말씀하시거나, 아래 "직접 입력" 또는 "통과 처리"를 이용해 주세요.'
      );
    }
  };

  const startListening = () => {
    if (onBeforeStartMic) {
      onBeforeStartMic();
    }

    setMicError(null);
    setEvalResult(null);
    setTranscript('');
    setLiveTranscript('');
    latestTranscriptRef.current = '';
    evaluatedCurrentRunRef.current = false;
    hadErrorInRunRef.current = false;

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setMicError('이 브라우저에서는 음성인식을 지원하지 않아요. 직접 입력을 이용해 주세요.');
      setInputMode('typing');
      return;
    }

    try {
      const recognition = new SpeechRec();
      recognition.lang = 'en-US';
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognition.continuous = false;

      recognition.onstart = () => {
        setMicPhase('listening');
        playMicCue('start');
        setElapsedSec(0);
        clearTimers();
        elapsedTimerRef.current = window.setInterval(() => {
          setElapsedSec((prev) => +(prev + 0.1).toFixed(1));
        }, 100);
      };

      recognition.onaudiostart = () => {
        setMicPhase((prev) => (prev === 'idle' || prev === 'connecting' ? 'listening' : prev));
      };

      recognition.onspeechstart = () => {
        setMicPhase('hearing');
      };

      recognition.onresult = (event) => {
        let combined = '';
        let hasFinal = false;
        for (let i = 0; i < event.results.length; i += 1) {
          const r = event.results[i];
          combined += (r?.[0]?.transcript ?? '') + ' ';
          if (r?.isFinal) hasFinal = true;
        }
        const cleaned = combined.trim();
        latestTranscriptRef.current = cleaned;
        setLiveTranscript(cleaned);
        setMicPhase('hearing');

        if (hasFinal && cleaned) {
          evaluatedCurrentRunRef.current = true;
          clearTimers();
          setMicPhase('idle');
          setTranscript(cleaned);
          evaluateText(cleaned);
        }
      };

      recognition.onerror = (event) => {
        hadErrorInRunRef.current = true;
        clearTimers();
        setMicPhase('idle');
        if (event.error === 'not-allowed') {
          setMicError(
            '마이크 권한이 차단되어 있어요. 브라우저 주소창 옆 권한 설정에서 마이크를 허용하거나 "직접 입력"을 사용해 주세요.'
          );
        } else if (event.error === 'no-speech') {
          setMicError(
            '목소리가 들리지 않았어요. 마이크가 켜진 상태에서 영어로 크게 말씀해 주세요.'
          );
        } else if (event.error === 'network') {
          setMicError(
            '음성인식 서버에 연결할 수 없어요. 인터넷 연결을 확인하거나 "직접 입력" / "통과 처리"를 이용해 주세요.'
          );
        } else if (event.error === 'service-not-allowed') {
          setMicError(
            '현재 브라우저 환경에서는 음성인식이 제한돼요. 아래 "직접 입력" 또는 "통과 처리"를 이용해 주세요.'
          );
        } else if (event.error !== 'aborted') {
          setMicError(
            '음성인식에 잠시 문제가 생겼어요. 다시 말하거나 "직접 입력"을 사용해 주세요.'
          );
        }
      };

      recognition.onend = () => {
        finalizeRun();
      };

      recognitionRef.current = recognition;
      setMicPhase('connecting');
      recognition.start();
    } catch {
      clearTimers();
      setMicPhase('idle');
      setMicError('마이크를 시작할 수 없어요. 직접 입력이나 통과 처리를 이용해 주세요.');
    }
  };

  const stopListening = () => {
    playMicCue('stop');
    setMicPhase('analyzing');
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    // Wait briefly for Chrome/browser to flush final onresult/onend; otherwise finalize
    if (analyzeTimeoutRef.current !== null) {
      window.clearTimeout(analyzeTimeoutRef.current);
    }
    analyzeTimeoutRef.current = window.setTimeout(() => {
      finalizeRun();
    }, 1500);
  };

  const handleTypingSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!typedText.trim()) return;
    setMicError(null);
    setTranscript(typedText.trim());
    evaluateText(typedText.trim());
  };

  const isListening = micPhase !== 'idle';
  const usedHint = hintLevel > 0;

  return (
    <div className="space-y-4">
      {/* Mode toggle: Mic vs Typing fallback */}
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex p-1 bg-[#F3EFE8] rounded-xl">
          <button
            type="button"
            onClick={() => setInputMode('mic')}
            className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              inputMode === 'mic'
                ? 'bg-white text-[#1F1D1A] shadow-xs'
                : 'text-[#5C564D] hover:text-[#1F1D1A]'
            }`}
          >
            <Mic className="w-3.5 h-3.5" />
            마이크로 말하기
          </button>
          <button
            type="button"
            onClick={() => setInputMode('typing')}
            className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              inputMode === 'typing'
                ? 'bg-white text-[#1F1D1A] shadow-xs'
                : 'text-[#5C564D] hover:text-[#1F1D1A]'
            }`}
          >
            <Keyboard className="w-3.5 h-3.5" />
            직접 입력
          </button>
        </div>

        <button
          type="button"
          onClick={revealNextHint}
          className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#E6E0D4] bg-white hover:bg-[#FAF8F5] text-xs font-semibold text-[#5C564D] flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <HelpCircle className="w-3.5 h-3.5 text-[#B8621B]" />
          {hintLevel === 0 && '힌트 보기 (1/3)'}
          {hintLevel === 1 && '힌트 더 보기 (2/3)'}
          {hintLevel === 2 && '영어 잠깐 보기 (3/3)'}
          {hintLevel === 3 && '영어 2.5초 다시 보기'}
        </button>
      </div>

      {/* Progressive Hints Box */}
      {hintLevel > 0 && (
        <div className="rounded-xl bg-[#FAF8F5] border border-[#E6E0D4] p-3.5 space-y-2">
          {hintLevel >= 1 && (
            <div>
              <span className="text-[11px] font-semibold text-[#847C70]">① 발음기호</span>
              <p className="font-ipa text-sm text-[#1F1D1A] mt-0.5">{sentence.ipa}</p>
            </div>
          )}
          {hintLevel >= 2 && (
            <div className="pt-2 border-t border-[#E6E0D4]">
              <span className="text-[11px] font-semibold text-[#847C70]">② 한국어 뜻</span>
              <p className="text-sm text-[#1F1D1A] mt-0.5">{sentence.ko}</p>
            </div>
          )}
          {hintLevel >= 3 && (
            <div className="pt-2 border-t border-[#E6E0D4]">
              <span className="text-[11px] font-semibold text-[#B8621B] flex items-center gap-1">
                <Eye className="w-3 h-3" />
                ③ 영어 문장 (2.5초만 표시)
              </span>
              {englishFlashVisible ? (
                <p className="text-base font-semibold text-[#1F1D1A] mt-0.5">
                  {sentence.en}
                </p>
              ) : (
                <p className="text-xs text-[#847C70] mt-0.5">
                  2.5초가 지나 문장이 숨겨졌어요. 기억을 떠올려 말해보세요.
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* Input Area */}
      {inputMode === 'mic' ? (
        <div className="space-y-3">
          {!speechSupported && (
            <p className="text-xs text-[#847C70] bg-[#F3EFE8] rounded-xl p-3">
              현재 브라우저(예: iOS Safari 일부 환경)에서는 음성인식이 제한될 수 있어요. 아래 <strong>직접 입력</strong> 또는 <strong>통과 처리</strong>를 이용해 주세요.
            </p>
          )}
          {micError && (
            <p className="text-xs text-[#9C5114] bg-[#F9EFE4] border border-[#E8CEB0] rounded-xl p-3 leading-relaxed">
              {micError}
            </p>
          )}

          {/* Live Microphone Feedback Panel while Recording */}
          {isListening && (
            <div className="rounded-xl bg-[#FAF8F5] border-2 border-[#B8621B] p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="relative flex h-3 w-3">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#B8621B] opacity-75" />
                    <span className="relative inline-flex rounded-full h-3 w-3 bg-[#B8621B]" />
                  </span>
                  <span className="text-xs font-bold text-[#9C5114]">
                    {micPhase === 'connecting' && '마이크 켜는 중...'}
                    {micPhase === 'listening' && '마이크 켜짐 · 지금 영어로 말씀하세요'}
                    {micPhase === 'hearing' && '목소리 인식 중 · 계속 말씀하세요'}
                    {micPhase === 'analyzing' && '단어 정확도를 계산하고 있어요...'}
                  </span>
                </div>
                <span className="font-mono-num text-xs font-semibold text-[#5C564D]">
                  {elapsedSec.toFixed(1)}s
                </span>
              </div>

              <div className="rounded-lg bg-white border border-[#E6E0D4] px-3 py-2.5 min-h-[42px] flex items-center">
                {liveTranscript ? (
                  <p className="text-sm font-medium text-[#1F1D1A]">"{liveTranscript}"</p>
                ) : (
                  <p className="text-xs text-[#847C70]">
                    소리를 듣고 있어요... 영어로 한 문장을 말씀해 주세요.
                  </p>
                )}
              </div>
            </div>
          )}

          <button
            type="button"
            disabled={micPhase === 'analyzing'}
            onClick={isListening ? stopListening : startListening}
            className={`w-full min-h-[52px] px-5 py-3 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60 ${
              isListening
                ? 'bg-[#1F1D1A] hover:bg-[#332F2A] text-white ring-2 ring-[#B8621B]/30'
                : 'bg-[#B8621B] hover:bg-[#9C5114] text-white'
            }`}
          >
            {micPhase === 'analyzing' ? (
              '단어 정확도 분석 중...'
            ) : isListening ? (
              <>
                <Square className="w-4 h-4 fill-current" />
                말하기 마침 (정확도 확인)
              </>
            ) : (
              <>
                <Mic className="w-4 h-4" />
                누르고 영어로 말하기
              </>
            )}
          </button>
        </div>
      ) : (
        <form onSubmit={handleTypingSubmit} className="space-y-2.5">
          <input
            type="text"
            value={typedText}
            onChange={(e) => setTypedText(e.target.value)}
            placeholder="들은 영어 문장을 그대로 입력해 보세요"
            className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-white border border-[#E6E0D4] focus:border-[#B8621B] focus:outline-none text-sm text-[#1F1D1A]"
            autoComplete="off"
            autoCapitalize="none"
          />
          <button
            type="submit"
            disabled={!typedText.trim()}
            className="w-full min-h-[48px] px-5 py-2.5 rounded-xl bg-[#B8621B] hover:bg-[#9C5114] disabled:opacity-45 text-white font-semibold text-sm transition-colors cursor-pointer"
          >
            입력 확인하기
          </button>
        </form>
      )}

      {/* Evaluation Result */}
      {evalResult && (
        <div
          ref={resultBoxRef}
          className={`rounded-xl p-4 border space-y-2.5 ${
            evalResult.passed
              ? 'bg-[#E9F3EF] border-[#B8D9CD]'
              : 'bg-[#F9EFE4] border-[#E8CEB0]'
          }`}
        >
          <div className="flex items-center justify-between">
            <span
              className={`text-sm font-bold flex items-center gap-1.5 ${
                evalResult.passed ? 'text-[#256852]' : 'text-[#9C5114]'
              }`}
            >
              {evalResult.passed ? (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  통과했어요!
                </>
              ) : (
                '조금만 더 맞춰볼까요? (80% 이상 통과)'
              )}
            </span>
            <span className="font-mono-num text-sm font-bold text-[#1F1D1A]">
              정확도 {evalResult.accuracyPercent}%
            </span>
          </div>

          {transcript && (
            <p className="text-xs text-[#5C564D]">
              인식된 문장: <span className="font-medium text-[#1F1D1A]">"{transcript}"</span>
            </p>
          )}

          {evalResult.passed ? (
            <div className="pt-1">
              <p className="text-sm font-semibold text-[#1F1D1A] mb-3">{sentence.en}</p>
              <button
                type="button"
                onClick={() => onPass(usedHint)}
                className="w-full min-h-[48px] px-5 py-2.5 rounded-xl bg-[#256852] hover:bg-[#1D5442] text-white font-semibold text-sm transition-colors cursor-pointer"
              >
                {passLabel}
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {evalResult.wordMatches.map((wm, idx) => (
                <span
                  key={`${wm.word}-${idx}`}
                  className={`text-xs px-2 py-0.5 rounded-md font-medium ${
                    wm.matched
                      ? 'bg-white text-[#256852] border border-[#B8D9CD]'
                      : 'bg-white/70 text-[#847C70] border border-[#E6E0D4]'
                  }`}
                >
                  {wm.matched ? wm.word : '___'}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Manual pass-through fallback for unsupported Safari/mic issues (counts as hint used: +20pt) */}
      {!evalResult?.passed && (
        <div className="pt-2 border-t border-[#E6E0D4] flex items-center justify-between gap-2">
          <span className="text-xs text-[#847C70]">
            음성인식이 어렵다면 소리 내어 따라 말한 뒤 넘길 수 있어요.
          </span>
          <button
            type="button"
            onClick={() => onPass(true)}
            className="min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold text-[#5C564D] hover:text-[#1F1D1A] hover:bg-[#F3EFE8] whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            통과 처리 (+20점)
          </button>
        </div>
      )}
    </div>
  );
};
