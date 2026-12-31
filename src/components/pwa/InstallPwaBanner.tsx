"use client";

import React, { useEffect, useState, useSyncExternalStore } from "react";
import { Download, Share, X, Smartphone } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

const DISMISS_KEY = "escala7_pwa_install_dismissed";

function subscribeNoop() {
  return () => {};
}

function getPlatformSnapshot(): string {
  if (typeof window === "undefined") return "server";
  const nav = window.navigator as Navigator & { standalone?: boolean };
  const isStandalone =
    window.matchMedia("(display-mode: standalone)").matches || nav.standalone === true;
  if (isStandalone) return "standalone";

  const ua = window.navigator.userAgent || "";
  const isIOS = /iPad|iPhone|iPod/.test(ua) && !("MSStream" in window);
  const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);

  let dismissed = false;
  try {
    dismissed = window.sessionStorage.getItem(DISMISS_KEY) === "1";
  } catch {
    dismissed = false;
  }

  if (dismissed) return "dismissed";
  if (isIOS && isSafari) return "ios-safari";
  return "browser";
}

function getServerSnapshot(): string {
  return "server";
}

export function InstallPwaBanner() {
  const platform = useSyncExternalStore(
    subscribeNoop,
    getPlatformSnapshot,
    getServerSnapshot
  );

  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [dismissedLocally, setDismissedLocally] = useState(false);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    const handleBeforeInstall = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };

    const handleInstalled = () => {
      setDeferredPrompt(null);
      setDismissedLocally(true);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  const handleDismiss = () => {
    setDismissedLocally(true);
    try {
      window.sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // ignora em contextos sem sessionStorage
    }
  };

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    setInstalling(true);
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setDismissedLocally(true);
      }
    } catch {
      // ignora cancelamento do navegador
    } finally {
      setDeferredPrompt(null);
      setInstalling(false);
    }
  };

  if (
    dismissedLocally ||
    platform === "server" ||
    platform === "standalone" ||
    platform === "dismissed"
  ) {
    return null;
  }

  const showAndroidPrompt = Boolean(deferredPrompt);
  const showIosTip = !showAndroidPrompt && platform === "ios-safari";

  if (!showAndroidPrompt && !showIosTip) {
    return null;
  }

  return (
    <aside
      role="region"
      aria-label="Instalar aplicativo Escala7 IASD"
      className="fixed inset-x-0 bottom-0 z-40 pointer-events-none px-3 sm:px-6 pwa-safe-bottom"
    >
      <div className="pointer-events-auto mx-auto max-w-xl rounded-2xl border border-slate-200/90 bg-white/95 backdrop-blur-md shadow-xl shadow-slate-900/10 p-3.5 sm:p-4 flex items-center gap-3">
        <div className="w-11 h-11 rounded-xl bg-[#002F6C] text-white flex items-center justify-center shrink-0 shadow-xs">
          <Smartphone className="w-5 h-5" aria-hidden="true" />
        </div>

        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-slate-900 leading-tight">
            Instale o Escala7 no seu celular
          </p>
          {showAndroidPrompt ? (
            <p className="text-xs text-slate-600 mt-0.5 leading-snug">
              Acesse as escalas direto da tela inicial como um aplicativo.
            </p>
          ) : (
            <p className="text-xs text-slate-600 mt-0.5 leading-snug">
              Toque em{" "}
              <span className="inline-flex items-center gap-0.5 font-semibold text-[#002F6C]">
                <Share className="w-3.5 h-3.5 inline" aria-hidden="true" />
                Compartilhar
              </span>{" "}
              e depois em <strong>Adicionar à Tela de Início</strong>.
            </p>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {showAndroidPrompt && (
            <button
              type="button"
              onClick={handleInstallClick}
              disabled={installing}
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 rounded-xl bg-[#002F6C] hover:bg-[#002454] text-white text-xs font-bold transition shadow-xs cursor-pointer disabled:opacity-60"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>{installing ? "Abrindo..." : "Instalar"}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Dispensar aviso de instalação"
            className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </aside>
  );
}
