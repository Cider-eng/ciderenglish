import React, { useEffect, useId, useRef, useState } from 'react';
import { Volume2, Play, RotateCcw, Repeat } from 'lucide-react';
import { speakEnglish } from '../utils/speech';

interface YTPlayerInstance {
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  getCurrentTime: () => number;
  getPlayerState: () => number;
  setPlaybackRate: (rate: number) => void;
  destroy: () => void;
}

interface YTGlobal {
  PlayerState?: {
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
    BUFFERING: number;
  };
  Player: new (
    elementId: string,
    options: {
      videoId: string;
      playerVars?: Record<string, number | string>;
      events?: {
        onReady?: () => void;
        onError?: () => void;
        onStateChange?: (event: { data: number }) => void;
      };
    }
  ) => YTPlayerInstance;
}

declare global {
  interface Window {
    YT?: YTGlobal;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiLoadingPromise: Promise<void> | null = null;

function loadYouTubeAPI(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.YT && window.YT.Player) return Promise.resolve();
  if (ytApiLoadingPromise) return ytApiLoadingPromise;

  ytApiLoadingPromise = new Promise((resolve) => {
    const existingScript = document.querySelector(
      'script[src="https://www.youtube.com/iframe_api"]'
    );
    if (!existingScript) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      document.head.appendChild(tag);
    }

    const prevCallback = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (prevCallback) prevCallback();
      resolve();
    };

    setTimeout(() => resolve(), 3500);
  });

  return ytApiLoadingPromise;
}

function formatSec(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

interface YouTubeShadowPlayerProps {
  youtubeId: string;
  sentenceText: string;
  startSec: number;
  endSec: number;
  veilActive: boolean;
  veilLabel?: string;
  stopSignal?: number;
}

export const YouTubeShadowPlayer: React.FC<YouTubeShadowPlayerProps> = ({
  youtubeId,
  sentenceText,
  startSec,
  endSec,
  veilActive,
  veilLabel = '가림막 상태 · 재생 버튼을 눌러 해당 문장 구간 소리만 들어보세요',
  stopSignal = 0,
}) => {
  const playerId = useId().replace(/:/g, '_');
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const pollTimerRef = useRef<number | null>(null);
  const boundsRef = useRef({ startSec, endSec });
  boundsRef.current = { startSec, endSec };

  const [ytReady, setYtReady] = useState(false);
  const [ytFailed, setYtFailed] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [hasPlayedOnce, setHasPlayedOnce] = useState(false);
  const [slowMode, setSlowMode] = useState(false);

  const clearSegmentMonitor = () => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  };

  const stopAllPlayback = () => {
    clearSegmentMonitor();
    setIsPlaying(false);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    if (playerRef.current) {
      try {
        playerRef.current.pauseVideo();
      } catch {
        // ignore
      }
    }
  };

  // Stop playback whenever parent issues a stopSignal (step transition or mic opened)
  useEffect(() => {
    if (stopSignal > 0) {
      stopAllPlayback();
    }
  }, [stopSignal]);

  // Stop playback whenever sentence bounds change
  useEffect(() => {
    stopAllPlayback();
    setHasPlayedOnce(false);
    if (playerRef.current && ytReady && !ytFailed) {
      try {
        playerRef.current.seekTo(startSec, true);
      } catch {
        // ignore
      }
    }
  }, [startSec, endSec, ytReady, ytFailed]);

  useEffect(() => {
    let mounted = true;
    setYtReady(false);
    setYtFailed(false);

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setYtFailed(true);
      return;
    }

    loadYouTubeAPI().then(() => {
      if (!mounted) return;
      if (!window.YT || !window.YT.Player) {
        setYtFailed(true);
        return;
      }

      try {
        playerRef.current = new window.YT.Player(`yt_${playerId}`, {
          videoId: youtubeId,
          playerVars: {
            playsinline: 1,
            rel: 0,
            modestbranding: 1,
            controls: 1,
            cc_load_policy: 0,
            start: boundsRef.current.startSec,
          },
          events: {
            onReady: () => {
              if (mounted) setYtReady(true);
            },
            onError: () => {
              if (mounted) setYtFailed(true);
            },
            onStateChange: (event) => {
              if (!mounted) return;
              // 1 = PLAYING, 2 = PAUSED, 0 = ENDED
              if (event.data === 1) {
                setIsPlaying(true);
                clearSegmentMonitor();
                pollTimerRef.current = window.setInterval(() => {
                  const p = playerRef.current;
                  if (!p || typeof p.getCurrentTime !== 'function') return;
                  const current = p.getCurrentTime();
                  if (current >= boundsRef.current.endSec) {
                    clearSegmentMonitor();
                    try {
                      p.pauseVideo();
                      p.seekTo(boundsRef.current.startSec, true);
                    } catch {
                      // ignore
                    }
                    setIsPlaying(false);
                  }
                }, 100);
              } else if (event.data === 2 || event.data === 0) {
                clearSegmentMonitor();
                setIsPlaying(false);
              }
            },
          },
        });
      } catch {
        if (mounted) setYtFailed(true);
      }
    });

    return () => {
      mounted = false;
      clearSegmentMonitor();
      if (playerRef.current) {
        try {
          playerRef.current.destroy();
        } catch {
          // ignore
        }
        playerRef.current = null;
      }
    };
  }, [youtubeId, playerId]);

  const handlePlaySegment = async () => {
    if (isPlaying) {
      stopAllPlayback();
      return;
    }

    clearSegmentMonitor();
    setHasPlayedOnce(true);
    setIsPlaying(true);
    const rate = slowMode ? 0.78 : 0.94;

    if (ytFailed || !ytReady || !playerRef.current) {
      await speakEnglish(sentenceText, rate);
      setIsPlaying(false);
      return;
    }

    try {
      playerRef.current.setPlaybackRate(slowMode ? 0.75 : 1);
      playerRef.current.seekTo(startSec, true);
      playerRef.current.playVideo();

      // Monitor currentTime to strictly stop at endSec
      pollTimerRef.current = window.setInterval(() => {
        const p = playerRef.current;
        if (!p || typeof p.getCurrentTime !== 'function') return;
        const current = p.getCurrentTime();
        if (current >= endSec) {
          clearSegmentMonitor();
          try {
            p.pauseVideo();
            p.seekTo(boundsRef.current.startSec, true);
          } catch {
            // ignore
          }
          setIsPlaying(false);
        }
      }, 100);
    } catch {
      await speakEnglish(sentenceText, rate);
      setIsPlaying(false);
    }
  };

  const handleSpeakClearVoice = async () => {
    stopAllPlayback();
    setHasPlayedOnce(true);
    setIsPlaying(true);
    await speakEnglish(sentenceText, slowMode ? 0.78 : 0.94);
    setIsPlaying(false);
  };

  return (
    <div className="space-y-2.5">
      <div className="relative w-full aspect-video rounded-2xl overflow-hidden bg-[#221F1B] border border-[#E6E0D4]">
        {/* YouTube IFrame mount point */}
        {!ytFailed ? (
          <div id={`yt_${playerId}`} className="w-full h-full" />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-[#2B2722] to-[#1C1917] text-[#FAF8F5]">
            <Volume2 className="w-8 h-8 text-[#FDE6C4] mb-2" />
            <p className="text-sm font-medium text-[#FAF8F5]">
              음성 학습 모드로 재생해요
            </p>
            <p className="text-xs text-[#C7BFB3] mt-1">
              오프라인이거나 영상 임베드가 제한된 환경에서는 또렷한 원어민 음성이 재생됩니다.
            </p>
          </div>
        )}

        {/* Opaque Veil Overlay for Step 2, Step 3, and Review */}
        {veilActive && (
          <div className="absolute inset-0 z-10 bg-[#1F1D1A] flex flex-col items-center justify-center p-5 text-center">
            <p className="font-mono-num text-[11px] font-semibold text-[#FDE6C4] mb-1.5">
              구간 {formatSec(startSec)} – {formatSec(endSec)}
            </p>
            <p className="text-xs font-medium text-[#D6CEC2] mb-4 max-w-[260px] leading-relaxed">
              {veilLabel}
            </p>
            <button
              type="button"
              onClick={handlePlaySegment}
              className={`min-h-[48px] px-6 py-3 rounded-xl active:scale-[0.98] text-white font-semibold text-sm flex items-center gap-2 transition-all cursor-pointer ${
                isPlaying
                  ? 'bg-[#3A352E] hover:bg-[#4B453C] border border-[#6E6558]'
                  : 'bg-[#B8621B] hover:bg-[#9C5114]'
              }`}
            >
              {isPlaying ? (
                '구간 멈추기'
              ) : hasPlayedOnce ? (
                <>
                  <Repeat className="w-4 h-4" />
                  구간 다시 듣기
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-current" />
                  구간 재생
                </>
              )}
            </button>
          </div>
        )}
      </div>

      {/* Controls row below player */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handlePlaySegment}
            className={`min-h-[44px] px-4 py-2 rounded-xl text-white text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
              isPlaying
                ? 'bg-[#1F1D1A] hover:bg-[#332F2A]'
                : 'bg-[#B8621B] hover:bg-[#9C5114]'
            }`}
          >
            {isPlaying ? (
              '구간 멈추기'
            ) : hasPlayedOnce ? (
              <>
                <Repeat className="w-4 h-4" />
                구간 다시 듣기
              </>
            ) : (
              <>
                <Play className="w-4 h-4 fill-current" />
                {`구간 재생 (${formatSec(startSec)}–${formatSec(endSec)})`}
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleSpeakClearVoice}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#F3EFE8] hover:bg-[#E8E1D5] text-[#1F1D1A] text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Volume2 className="w-4 h-4 text-[#B8621B]" />
            또렷한 발음 듣기
          </button>
        </div>

        <button
          type="button"
          onClick={() => setSlowMode((prev) => !prev)}
          className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer flex items-center gap-1.5 ${
            slowMode
              ? 'bg-[#F9EFE4] border-[#B8621B] text-[#9C5114]'
              : 'bg-white border-[#E6E0D4] text-[#5C564D] hover:text-[#1F1D1A]'
          }`}
        >
          <RotateCcw className="w-3.5 h-3.5" />
          {slowMode ? '천천히 0.8x 켜짐' : '보통 속도 1.0x'}
        </button>
      </div>
    </div>
  );
};
