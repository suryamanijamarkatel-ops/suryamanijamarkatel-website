import { useEffect, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

interface ScreenProtectionGuardProps {
  children: React.ReactNode;
}

export function ScreenProtectionGuard({ children }: ScreenProtectionGuardProps) {
  const { isAdmin } = useAuth();
  const [shieldActive, setShieldActive] = useState(false);
  const [shieldReason, setShieldReason] = useState<string>(
    'स्क्रिनसट वा स्क्रिन रेकर्डिङ सुरक्षा प्रणाली सक्रिय छ।',
  );

  useEffect(() => {
    // Admin is completely exempt from screen-capture / screenshot restrictions
    if (isAdmin) {
      setShieldActive(false);
      return;
    }

    const engageShield = (reason: string) => {
      setShieldReason(reason);
      setShieldActive(true);
      // Pause any HTML5 video tags currently playing
      document.querySelectorAll('video').forEach((v) => {
        if (!v.paused) {
          v.pause();
        }
      });
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const isPrintScreen = e.key === 'PrintScreen' || e.code === 'PrintScreen';
      const isMacScreenshot =
        e.metaKey && e.shiftKey && (key === '3' || key === '4' || key === '5' || key === '6');
      const isWinSnip = (e.metaKey || e.ctrlKey) && e.shiftKey && key === 's';
      const isPrintOrSave = (e.ctrlKey || e.metaKey) && (key === 'p' || key === 's' || key === 'u');
      const isDevTools =
        e.key === 'F12' ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && (key === 'i' || key === 'j' || key === 'c'));

      if (isPrintScreen || isMacScreenshot || isWinSnip || isPrintOrSave || isDevTools) {
        e.preventDefault();
        e.stopPropagation();
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          void navigator.clipboard.writeText('').catch(() => {});
        }
        engageShield(
          'Admin बाहेक अन्य प्रयोगकर्तालाई Screenshot, Print वा Screen Capture निषेध गरिएको छ।',
        );
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'PrintScreen' || e.code === 'PrintScreen') {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          void navigator.clipboard.writeText('').catch(() => {});
        }
        engageShield(
          'PrintScreen पत्ता लाग्यो — Admin बाहेक अन्य प्रयोगकर्तालाई Screenshot निषेध गरिएको छ।',
        );
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        engageShield('ट्याब वा विन्डो परिवर्तन हुँदा सुरक्षा पर्दा सक्रिय गरिएको छ।');
      }
    };

    const handleWindowBlur = () => {
      // Allow legitimate clicks inside embedded YouTube player iframes without false lockouts
      window.setTimeout(() => {
        if (document.activeElement?.tagName !== 'IFRAME') {
          engageShield(
            'बाह्य स्क्रिन टुल वा अर्को विन्डो खुलेकाले कक्षा सामग्री सुरक्षित राखिएको छ।',
          );
        }
      }, 60);
    };

    const handleWindowFocus = () => {
      if (document.visibilityState === 'visible') {
        window.setTimeout(() => {
          setShieldActive(false);
        }, 250);
      }
    };

    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    const handleDragStart = (e: DragEvent) => {
      e.preventDefault();
    };

    // Guard navigator.mediaDevices.getDisplayMedia against browser tab screen recording
    const mediaDevices = navigator.mediaDevices as
      | (MediaDevices & { __originalGetDisplayMedia?: MediaDevices['getDisplayMedia'] })
      | undefined;

    if (mediaDevices && typeof mediaDevices.getDisplayMedia === 'function') {
      if (!mediaDevices.__originalGetDisplayMedia) {
        mediaDevices.__originalGetDisplayMedia = mediaDevices.getDisplayMedia.bind(mediaDevices);
      }
      mediaDevices.getDisplayMedia = async () => {
        engageShield('Admin बाहेक अन्य प्रयोगकर्तालाई Screen Recording निषेध गरिएको छ।');
        throw new DOMException('Screen recording is disabled for non-admin users.', 'NotAllowedError');
      };
    }

    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('keyup', handleKeyUp, true);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('focus', handleWindowFocus);
    document.addEventListener('contextmenu', handleContextMenu);
    document.addEventListener('dragstart', handleDragStart);

    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('keyup', handleKeyUp, true);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('focus', handleWindowFocus);
      document.removeEventListener('contextmenu', handleContextMenu);
      document.removeEventListener('dragstart', handleDragStart);
      if (mediaDevices && mediaDevices.__originalGetDisplayMedia) {
        mediaDevices.getDisplayMedia = mediaDevices.__originalGetDisplayMedia;
      }
    };
  }, [isAdmin]);

  if (isAdmin) {
    return <>{children}</>;
  }

  return (
    <div className="non-admin-protected select-none">
      {children}

      {/* Privacy Shield Curtain on focus loss / screenshot shortcut / recording attempt */}
      {shieldActive && (
        <div className="fixed inset-0 z-50 bg-slate-950/98 backdrop-blur-xl flex items-center justify-center p-6 text-center">
          <div className="max-w-md bg-slate-900 border border-slate-700 rounded-xl p-8 space-y-4 text-white">
            <ShieldAlert className="w-10 h-10 text-amber-400 mx-auto" />
            <h2 className="font-display text-xl font-semibold">
              सामग्री सुरक्षित राखिएको छ
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">{shieldReason}</p>
            <button
              type="button"
              onClick={() => setShieldActive(false)}
              className="px-5 py-2.5 text-sm font-medium bg-indigo-700 hover:bg-indigo-600 text-white rounded-lg transition-colors cursor-pointer"
            >
              कक्षामा फर्कनुहोस्
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function SecurityWatermark() {
  const { isAdmin, firebaseUser, userProfile } = useAuth();
  if (isAdmin) return null;

  const label = userProfile?.displayName
    ? `${userProfile.displayName} · ${firebaseUser?.uid.slice(0, 8) || 'STUDENT'}`
    : 'संस्कृत विद्यापीठ · संरक्षित कक्षा';

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none absolute inset-0 z-20 overflow-hidden flex flex-col justify-between p-4 opacity-25"
    >
      <div className="flex justify-between text-[11px] font-mono-tabular text-white/80">
        <span>{label}</span>
        <span>निजी अध्ययन मात्र</span>
      </div>
      <div className="self-center -rotate-12 text-xs sm:text-sm font-mono-tabular text-white/70 tracking-wider">
        {label} · NO SCREENSHOT / RECORDING
      </div>
      <div className="flex justify-between text-[11px] font-mono-tabular text-white/80">
        <span>संस्कृत विद्यापीठ</span>
        <span>{label}</span>
      </div>
    </div>
  );
}
