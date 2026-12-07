import React, { useState, useEffect } from 'react';
import { Download, X, Camera, Mic, Bell, ShieldCheck, CheckCircle2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { isPushSupported, getPushPermission, subscribeToPush } from '../utils/pushNotifications';

const PERMISSIONS_PROMPTED_KEY = 'metrivita_permissions_prompted';

export default function InstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [isVisible, setIsVisible] = useState(false);
  const [isInstalled, setIsInstalled] = useState(false);
  const [showPermissionsCard, setShowPermissionsCard] = useState(false);
  const [requesting, setRequesting] = useState(false);
  const [permState, setPermState] = useState({
    camera: 'default',
    mic: 'default',
    notifications: getPushPermission(),
  });

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true;

    const alreadyPrompted = Boolean(localStorage.getItem(PERMISSIONS_PROMPTED_KEY));

    if (isStandalone) {
      setIsInstalled(true);
      if (!alreadyPrompted) {
        const timer = setTimeout(() => setShowPermissionsCard(true), 1200);
        return () => clearTimeout(timer);
      }
      return;
    }

    const dismissedAt = localStorage.getItem('metrivita_pwa_dismissed_at');
    const recentlyDismissed = dismissedAt
      ? (Date.now() - parseInt(dismissedAt, 10)) / (1000 * 60 * 60 * 24) < 7
      : false;

    const handleBeforeInstallPrompt = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
      if (!recentlyDismissed) {
        setTimeout(() => setIsVisible(true), 2000);
      }
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setIsVisible(false);
      setDeferredPrompt(null);
      localStorage.removeItem('metrivita_pwa_dismissed_at');
      if (!localStorage.getItem(PERMISSIONS_PROMPTED_KEY)) {
        setShowPermissionsCard(true);
      }
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;

    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;

    if (outcome === 'accepted') {
      setIsVisible(false);
    }
    setDeferredPrompt(null);
  };

  const handleDismissInstall = () => {
    setIsVisible(false);
    localStorage.setItem('metrivita_pwa_dismissed_at', Date.now().toString());
  };

  const handleAllowPermissions = async () => {
    setRequesting(true);
    const nextState = { ...permState };

    // 1. Camera & Microphone access (stops tracks immediately after permission check)
    if (navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        stream.getTracks().forEach((track) => track.stop());
        nextState.camera = 'granted';
        nextState.mic = 'granted';
      } catch {
        // Fallback: try separately in case one hardware device is missing or denied
        try {
          const camStream = await navigator.mediaDevices.getUserMedia({ video: true });
          camStream.getTracks().forEach((t) => t.stop());
          nextState.camera = 'granted';
        } catch {
          nextState.camera = 'denied';
        }
        try {
          const micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
          micStream.getTracks().forEach((t) => t.stop());
          nextState.mic = 'granted';
        } catch {
          nextState.mic = 'denied';
        }
      }
    } else {
      nextState.camera = 'unsupported';
      nextState.mic = 'unsupported';
    }

    // 2. Notification & Web Push subscription
    if (isPushSupported()) {
      try {
        const hasToken = Boolean(localStorage.getItem('token') || localStorage.getItem('auth_token'));
        if (hasToken) {
          const res = await subscribeToPush();
          nextState.notifications = res.ok ? 'granted' : getPushPermission();
        } else {
          nextState.notifications = await Notification.requestPermission();
        }
      } catch {
        nextState.notifications = getPushPermission();
      }
    }

    setPermState(nextState);
    localStorage.setItem(PERMISSIONS_PROMPTED_KEY, '1');
    setRequesting(false);

    if (nextState.camera === 'granted' || nextState.mic === 'granted' || nextState.notifications === 'granted') {
      toast.success('App permissions updated!');
    } else {
      toast('You can enable permissions anytime in your browser or Profile settings.');
    }
    setTimeout(() => setShowPermissionsCard(false), 900);
  };

  const handleDismissPermissions = () => {
    localStorage.setItem(PERMISSIONS_PROMPTED_KEY, '1');
    setShowPermissionsCard(false);
  };

  if (showPermissionsCard) {
    return (
      <div className="fixed bottom-6 left-4 right-4 md:left-auto md:right-6 md:max-w-sm z-50 animate-bounce-in">
        <div className="bg-[#0E1B16] border border-emerald-500/30 rounded-2xl p-4 shadow-2xl backdrop-blur-xl text-white space-y-3.5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5 text-emerald-400" />
              </div>
              <div>
                <h4 className="font-bold text-sm text-white">Enable App Permissions</h4>
                <p className="text-[11px] text-slate-300 leading-snug mt-0.5">
                  For barcode scanning, voice coach/chat, and meal reminders
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleDismissPermissions}
              aria-label="Close permissions prompt"
              className="p-1 text-slate-400 hover:text-white rounded-lg hover:bg-white/10 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2 text-[11px] font-semibold">
            <div className="flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-white/5 border border-white/10">
              {permState.camera === 'granted' ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              ) : (
                <Camera className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              )}
              <span className="truncate">Camera</span>
            </div>
            <div className="flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-white/5 border border-white/10">
              {permState.mic === 'granted' ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              ) : (
                <Mic className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              )}
              <span className="truncate">Audio</span>
            </div>
            <div className="flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-white/5 border border-white/10">
              {permState.notifications === 'granted' ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              ) : (
                <Bell className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              )}
              <span className="truncate">Alerts</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleAllowPermissions}
              disabled={requesting}
              className="flex-1 py-2 px-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-gray-950 font-bold text-xs transition-all disabled:opacity-50"
            >
              {requesting ? 'Requesting...' : 'Allow Access'}
            </button>
            <button
              type="button"
              onClick={handleDismissPermissions}
              className="py-2 px-3 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 font-semibold text-xs transition-colors"
            >
              Not now
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (isInstalled || !isVisible) {
    return null;
  }

  return (
    <div className="fixed bottom-6 left-4 right-4 md:left-auto md:right-6 md:max-w-sm z-50 animate-bounce-in">
      <div className="bg-[#0E1B16] border border-emerald-500/30 rounded-xl p-4 shadow-2xl backdrop-blur-xl flex items-center gap-3.5 text-white">
        {/* App Icon */}
        <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center flex-shrink-0 shadow-inner">
          <img src="/favicon.svg" alt="Metrivita Icon" className="w-8 h-8" />
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <h4 className="font-bold text-sm text-white tracking-wide truncate">Install Metrivita</h4>
            <span className="text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
              App
            </span>
          </div>
          <p className="text-xs text-gray-300 truncate mt-0.5">
            Get instant offline access from your home screen
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-1.5 flex-shrink-0">
          <button
            onClick={handleInstallClick}
            id="pwa-install-banner-btn"
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-gray-950 font-bold text-xs shadow-lg shadow-emerald-500/20 active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Install
          </button>
          <button
            onClick={handleDismissInstall}
            aria-label="Dismiss install prompt"
            className="p-1.5 text-gray-400 hover:text-white hover:bg-white/10 rounded-xl transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
