import React, { useState } from 'react';
import { Download, Share, X, WifiOff } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => install()}
        className={`min-h-[40px] rounded-xl bg-[#B8621B] hover:bg-[#9C5114] text-white font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
          compact ? 'px-3 py-1.5 text-xs' : 'px-4 py-2 text-xs'
        }`}
      >
        <Download className="w-3.5 h-3.5" />
        홈 화면에 추가
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#E6E0D4] bg-white hover:bg-[#FAF8F5] text-xs font-semibold text-[#1F1D1A] flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Share className="w-3.5 h-3.5 text-[#B8621B]" />
          앱 설치
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-sm rounded-2xl bg-white border border-[#E6E0D4] p-5 space-y-3 shadow-xl">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-[#1F1D1A]">
                  iPhone / iPad 홈 화면에 추가하기
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="닫기"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#5C564D] hover:bg-[#F3EFE8] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-sm text-[#5C564D] leading-relaxed">
                1. Safari 하단 메뉴에서 <strong className="text-[#1F1D1A]">공유</strong> 버튼을 누르세요.
                <br />
                2. 아래로 내려 <strong className="text-[#1F1D1A]">홈 화면에 추가</strong>를 누르면 앱처럼 바로 실행할 수 있어요.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full min-h-[44px] rounded-xl bg-[#1F1D1A] text-white text-sm font-semibold cursor-pointer"
              >
                확인했어요
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

interface OneTimeIOSMilestoneBannerProps {
  visible: boolean;
  onDismiss: () => void;
}

export const OneTimeIOSMilestoneBanner: React.FC<OneTimeIOSMilestoneBannerProps> = ({
  visible,
  onDismiss,
}) => {
  const { isInstalled, isInstallable, install } = usePWAInstall();

  if (!visible || isInstalled) return null;

  return (
    <div className="bg-[#F9EFE4] border border-[#E8CEB0] rounded-2xl p-4 space-y-2.5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-bold text-[#9C5114]">
            첫 성취 완료! 홈 화면에 담아두세요
          </p>
          <p className="text-xs text-[#5C564D] mt-1 leading-relaxed">
            {isInstallable ? (
              '버튼 한 번으로 홈 화면에 추가해 내일 복습도 바로 이어갈 수 있어요.'
            ) : (
              <>
                iPhone/iPad는 Safari 하단 <strong>공유</strong> →{' '}
                <strong>홈 화면에 추가</strong>를 누르면 앱처럼 바로 켜져요.
              </>
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="설치 안내 닫기"
          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#5C564D] hover:bg-white/70 cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {isInstallable && (
        <button
          type="button"
          onClick={async () => {
            await install();
            onDismiss();
          }}
          className="w-full min-h-[42px] rounded-xl bg-[#B8621B] hover:bg-[#9C5114] text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          지금 홈 화면에 추가하기
        </button>
      )}
    </div>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="bg-[#1F1D1A] text-[#FAF8F5] text-xs px-4 py-2 flex items-center justify-center gap-2">
      <WifiOff className="w-3.5 h-3.5 text-[#FDE6C4]" />
      <span>오프라인 상태예요. 복습과 직접 입력은 가능하지만 음성인식·유튜브는 인터넷 연결이 필요해요.</span>
    </div>
  );
};
