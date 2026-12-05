"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { captureFrame } from "@/lib/capture";
import { copy, languageOptions, type Copy } from "@/lib/i18n";
import { WARN_GLARE_PERCENT, type QualityReport } from "@/lib/quality";
import {
  getSpeechRecognition,
  speak,
  speechForResult,
  stopSpeech,
  unlockSpeech,
  vibrate,
  VIBRATE_ALERT,
  VIBRATE_CAPTURE,
  type SpeechRecognizer,
} from "@/lib/speech";
import { isAnalyzeResponse, type AnalyzeResponse, type ApiErrorCode, type Language, type Mode } from "@/lib/types";

type Banner = {
  tone: "alert" | "info";
  message: string;
  detail?: string;
};

type ResultView = AnalyzeResponse & {
  id: number;
  mode: Mode;
  metrics: string;
  latencySec: string;
  spokenText: string;
  lang: Language;
};

type FacingPreference = "environment" | "user";

const MAX_HISTORY = 3;

function metricsLine(text: Copy, quality: QualityReport, passed: boolean) {
  const parts = [`${text.sharpness} ${quality.blurScore}`, `${text.brightness} ${quality.brightness}`];
  if (quality.glare >= WARN_GLARE_PERCENT) {
    parts.push(`${text.glare} ${quality.glare}%`);
  }
  if (passed) {
    parts.push(text.passedCheck);
  }
  return parts.join(" · ");
}

function IconText() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-6 w-6">
      <path fill="currentColor" d="M4 5h16v2.4H13.2V19h-2.4V7.4H4V5Z" />
    </svg>
  );
}

function IconAround() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-6 w-6">
      <circle cx="12" cy="12" r="3" fill="currentColor" />
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4 18 18M18 6l-1.6 1.6M7.6 16.4 6 18"
      />
    </svg>
  );
}

function IconSearch() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-6 w-6">
      <circle cx="10.5" cy="10.5" r="5.5" fill="none" stroke="currentColor" strokeWidth="2.2" />
      <path stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" d="M15 15.2 20 20" />
    </svg>
  );
}

function IconMic() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-6 w-6">
      <rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" />
      <path fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" d="M6.5 11a5.5 5.5 0 0 0 11 0M12 16.5V21" />
    </svg>
  );
}

function IconSpeaker() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-6 w-6">
      <path fill="currentColor" d="M4 9h3.2L12 5.2v13.6L7.2 15H4V9Z" />
      <path fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" d="M15.2 9.2a3.4 3.4 0 0 1 0 5.6M17.6 7a6.2 6.2 0 0 1 0 10" />
    </svg>
  );
}

function IconMenu({ open }: { open: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5">
      {open ? (
        <path stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" d="M6 6l12 12M18 6L6 18" />
      ) : (
        <path stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" d="M4 7h16M4 12h16M4 17h16" />
      )}
    </svg>
  );
}

function IconFlipCamera() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4">
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M4 7h3l2-2h6l2 2h3v11H4V7Zm4 6a4 4 0 0 0 6.8 2.8M16 12a4 4 0 0 0-6.8-2.8"
      />
    </svg>
  );
}

export function AssistApp() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const startId = useRef(0);
  const requestId = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const recognitionRef = useRef<SpeechRecognizer | null>(null);
  const targetRef = useRef("");
  const languageRef = useRef<Language>("ru-RU");
  const autoSpeakRef = useRef(true);
  const objectInputRef = useRef<HTMLInputElement>(null);
  const cameraAnnouncedRef = useRef(false);
  const lastCameraErrorRef = useRef<string>("");

  const [language, setLanguage] = useState<Language>("ru-RU");
  const [mode, setMode] = useState<Mode | null>(null);
  const [target, setTarget] = useState("");
  const [cameraReady, setCameraReady] = useState(false);
  const [startingCamera, setStartingCamera] = useState(false);
  const [preferredFacing, setPreferredFacing] = useState<FacingPreference>("environment");
  const [facing, setFacing] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [flash, setFlash] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [resultCollapsed, setResultCollapsed] = useState(false);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [history, setHistory] = useState<ResultView[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [lastSpoken, setLastSpoken] = useState("");
  const [lastLang, setLastLang] = useState<Language>("ru-RU");

  languageRef.current = language;
  targetRef.current = target;
  autoSpeakRef.current = autoSpeak;
  const text = copy[language];
  const currentResult = history[activeIndex] ?? null;

  const speakIfEnabled = useCallback((phrase: string, lang: Language, force = false) => {
    if (!force && !autoSpeakRef.current) return;
    speak(phrase, lang);
  }, []);

  const stopStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  const reportCameraError = useCallback(
    (message: string, lang: Language, announce: boolean) => {
      setCameraReady(false);
      setBanner({ tone: "alert", message });
      if (announce && lastCameraErrorRef.current !== message) {
        lastCameraErrorRef.current = message;
        speakIfEnabled(message, lang);
        vibrate(VIBRATE_ALERT);
      }
    },
    [speakIfEnabled],
  );

  const startCamera = useCallback(
    async (facingChoice: FacingPreference, announce = true) => {
      const id = ++startId.current;
      const lang = languageRef.current;
      const textNow = copy[lang];
      setStartingCamera(true);
      setCameraReady(false);

      if (!window.isSecureContext) {
        setStartingCamera(false);
        reportCameraError(textNow.cameraInsecure, lang, announce);
        return;
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        setStartingCamera(false);
        reportCameraError(textNow.cameraMissing, lang, announce);
        return;
      }

      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: false,
            video: {
              facingMode: { ideal: facingChoice },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
          });
        } catch (error) {
          const name = error instanceof DOMException ? error.name : "";
          if (name !== "OverconstrainedError" && name !== "NotFoundError") throw error;
          stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: true });
        }

        if (id !== startId.current) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        const video = videoRef.current;
        if (!video) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        stopStream();
        streamRef.current = stream;
        video.srcObject = stream;
        await video.play();

        const facingMode = stream.getVideoTracks()[0]?.getSettings().facingMode ?? facingChoice;
        lastCameraErrorRef.current = "";
        setFacing(facingMode);
        setCameraReady(true);
        setBanner(null);
        if (!cameraAnnouncedRef.current) {
          cameraAnnouncedRef.current = true;
          speakIfEnabled(textNow.cameraReady, lang);
        }
      } catch (error) {
        if (id !== startId.current) return;
        const name = error instanceof DOMException ? error.name : "";
        const message =
          name === "NotAllowedError" || name === "SecurityError"
            ? textNow.cameraDenied
            : name === "NotFoundError"
              ? textNow.cameraMissing
              : textNow.cameraFailed;
        reportCameraError(message, lang, announce);
      } finally {
        if (id === startId.current) setStartingCamera(false);
      }
    },
    [reportCameraError, speakIfEnabled, stopStream],
  );

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const sync = () => {
      document.documentElement.style.setProperty("--app-height", `${viewport.height}px`);
    };
    sync();
    viewport.addEventListener("resize", sync);
    viewport.addEventListener("scroll", sync);
    return () => {
      viewport.removeEventListener("resize", sync);
      viewport.removeEventListener("scroll", sync);
    };
  }, []);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    void startCamera(preferredFacing, true);
    return () => {
      startId.current += 1;
      abortRef.current?.abort();
      recognitionRef.current?.abort();
      stopStream();
    };
  }, [preferredFacing, startCamera, stopStream]);

  const stopListening = useCallback(() => {
    recognitionRef.current?.abort();
    recognitionRef.current = null;
    setListening(false);
  }, []);

  const runCapture = useCallback(
    async (nextMode: Mode, targetOverride?: string) => {
      unlockSpeech();
      setMenuOpen(false);
      const lang = languageRef.current;
      const textNow = copy[lang];
      const objectName = (targetOverride ?? targetRef.current).trim();
      setMode(nextMode);

      if (nextMode === "find_object" && !objectName) {
        speakIfEnabled(textNow.needTarget, lang);
        window.setTimeout(() => objectInputRef.current?.focus(), 0);
        return;
      }

      const video = videoRef.current;
      if (!video || video.readyState < 2 || video.videoWidth === 0) {
        setBanner({ tone: "alert", message: textNow.notReady });
        speakIfEnabled(textNow.notReady, lang);
        vibrate(VIBRATE_ALERT);
        return;
      }

      const id = ++requestId.current;
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      stopListening();
      setBusy(true);
      setBanner(null);
      vibrate(VIBRATE_CAPTURE);
      setFlash(true);
      window.setTimeout(() => setFlash(false), 140);

      let captured: ReturnType<typeof captureFrame>;
      try {
        captured = captureFrame(video);
      } catch {
        if (id !== requestId.current) return;
        setBusy(false);
        setBanner({ tone: "alert", message: textNow.notReady });
        speakIfEnabled(textNow.notReady, lang);
        vibrate(VIBRATE_ALERT);
        return;
      }

      if (captured.quality.blocked) {
        if (id !== requestId.current) return;
        const message =
          captured.quality.reason === "both"
            ? textNow.tooBoth
            : captured.quality.reason === "dark"
              ? textNow.tooDark
              : textNow.tooBlurry;
        setBusy(false);
        setBanner({ tone: "alert", message, detail: metricsLine(textNow, captured.quality, false) });
        speakIfEnabled(message, lang);
        vibrate(VIBRATE_ALERT);
        return;
      }

      const startedAt = performance.now();

      try {
        const response = await fetch("/api/analyze", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            image: captured.image,
            mode: nextMode,
            language: lang,
            targetObject: nextMode === "find_object" ? objectName : undefined,
            clientQualityWarning: captured.quality.clientQualityWarning,
          }),
        });

        const payload: unknown = await response.json().catch(() => null);
        if (id !== requestId.current) return;

        if (!response.ok || !isAnalyzeResponse(payload)) {
          const code =
            payload && typeof payload === "object" && "code" in payload
              ? (payload as { code?: ApiErrorCode }).code
              : undefined;
          const message =
            code === "config"
              ? textNow.configError
              : code === "bad_request"
                ? textNow.badRequest
                : code === "overloaded"
                  ? textNow.overloadedError
                  : textNow.upstreamError;
          setBanner({ tone: "alert", message });
          speakIfEnabled(message, lang);
          vibrate(VIBRATE_ALERT);
          return;
        }

        const elapsedSec = ((performance.now() - startedAt) / 1000).toFixed(1);
        const spoken = speechForResult(payload.spoken_response, payload.camera_tip, payload.confidence);
        const entry: ResultView = {
          ...payload,
          id,
          mode: nextMode,
          metrics: metricsLine(textNow, captured.quality, true),
          latencySec: `${elapsedSec}s`,
          spokenText: spoken,
          lang,
        };
        setHistory((prev) => [entry, ...prev].slice(0, MAX_HISTORY));
        setActiveIndex(0);
        setResultCollapsed(false);
        setLastSpoken(spoken);
        setLastLang(lang);
        speakIfEnabled(spoken, lang);
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
        if (id !== requestId.current) return;
        setBanner({ tone: "alert", message: textNow.networkError });
        speakIfEnabled(textNow.networkError, lang);
        vibrate(VIBRATE_ALERT);
      } finally {
        if (id === requestId.current) setBusy(false);
      }
    },
    [speakIfEnabled, stopListening],
  );

  const startVoice = useCallback(() => {
    unlockSpeech();
    setMenuOpen(false);
    const lang = languageRef.current;
    const textNow = copy[lang];
    const Recognition = getSpeechRecognition();
    if (!Recognition) {
      setBanner({ tone: "info", message: textNow.voiceUnsupported });
      speakIfEnabled(textNow.voiceUnsupported, lang);
      objectInputRef.current?.focus();
      return;
    }

    stopListening();
    const recognition = new Recognition();
    recognition.lang = lang;
    recognition.interimResults = false;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = (event) => {
      const said = event.results[0]?.[0]?.transcript?.trim() ?? "";
      setListening(false);
      if (!said) return;
      setTarget(said);
      targetRef.current = said;
      void runCapture("find_object", said);
    };
    recognition.onerror = (event) => {
      setListening(false);
      if (event.error === "no-speech" || event.error === "aborted") return;
      const latest = copy[languageRef.current];
      setBanner({ tone: "info", message: latest.voiceFailed });
      speakIfEnabled(latest.voiceFailed, languageRef.current);
      objectInputRef.current?.focus();
    };
    recognition.onend = () => setListening(false);
    recognitionRef.current = recognition;

    try {
      recognition.start();
      setListening(true);
      setMode("find_object");
      vibrate(VIBRATE_CAPTURE);
    } catch {
      setBanner({ tone: "info", message: textNow.voiceFailed });
      speakIfEnabled(textNow.voiceFailed, lang);
      objectInputRef.current?.focus();
    }
  }, [runCapture, speakIfEnabled, stopListening]);

  function repeatAudio() {
    unlockSpeech();
    setMenuOpen(false);
    const activeSpoken = currentResult?.spokenText || lastSpoken;
    const activeLang = currentResult?.lang || lastLang || language;
    if (!activeSpoken) {
      speakIfEnabled(text.nothingToRepeat, language, true);
      return;
    }
    speakIfEnabled(activeSpoken, activeLang, true);
  }

  function toggleAutoSpeak() {
    unlockSpeech();
    setAutoSpeak((prev) => {
      const next = !prev;
      if (!next) {
        stopSpeech();
      }
      return next;
    });
  }

  function flipCamera() {
    setMenuOpen(false);
    setPreferredFacing((prev) => (prev === "environment" ? "user" : "environment"));
  }

  const facingLabel = facing === "user" ? text.frontCamera : facing === "environment" ? text.rearCamera : text.cameraOn;
  const confidenceLabel = currentResult ? text[currentResult.confidence] : "";
  const showResultCard = Boolean(currentResult) && !(mode === "find_object" && !busy && !target.trim());

  return (
    <div className="min-h-[var(--app-height,100dvh)] bg-zinc-950 md:flex md:items-center md:justify-center md:p-4">
      <div className="relative flex h-[var(--app-height,100dvh)] w-full flex-col overflow-hidden bg-black text-white md:h-[min(860px,calc(var(--app-height,100dvh)-2rem))] md:max-w-[430px] md:rounded-[2.25rem] md:border md:border-white/15 md:shadow-[0_24px_80px_rgba(0,0,0,0.75)]">
        <header className="relative z-40 flex shrink-0 items-center justify-between gap-2 border-b border-white/15 bg-zinc-950/95 px-3 pb-2 pt-[max(0.65rem,env(safe-area-inset-top))]">
          <div className="flex min-w-0 items-center gap-2">
            <span
              aria-hidden="true"
              className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                busy ? "animate-pulse bg-sun" : cameraReady ? "bg-emerald-400" : "bg-zinc-500"
              }`}
            />
            <div className="min-w-0">
              <h1 className="truncate text-base font-bold leading-none tracking-tight">Vision Assist</h1>
              <p className="mt-0.5 truncate text-[11px] font-medium text-white/60">
                {cameraReady ? facingLabel : startingCamera ? text.cameraStarting : text.cameraOn}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <label className="sr-only" htmlFor="language">
              {text.languageLabel}
            </label>
            <select
              id="language"
              value={language}
              onChange={(event) => {
                unlockSpeech();
                stopListening();
                setLanguage(event.target.value as Language);
              }}
              className="h-10 min-w-[7.75rem] rounded-xl border border-white/20 bg-white px-2.5 text-xs font-bold text-black sm:text-sm"
              style={{ colorScheme: "light" }}
            >
              {languageOptions.map((option) => (
                <option key={option.value} value={option.value} lang={option.value}>
                  {option.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              aria-expanded={menuOpen}
              aria-label={text.menuLabel}
              onClick={() => setMenuOpen((prev) => !prev)}
              className={`flex h-10 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-bold transition ${
                menuOpen
                  ? "border-sun bg-sun text-black"
                  : "border-white/20 bg-zinc-900 text-white hover:bg-zinc-800"
              }`}
            >
              <IconMenu open={menuOpen} />
              <span className="hidden sm:inline">{text.menuLabel}</span>
            </button>
          </div>
        </header>

        {menuOpen ? (
          <div
            role="menu"
            className="absolute inset-x-3 top-[4.15rem] z-50 rounded-2xl border border-white/20 bg-zinc-900/98 p-3 shadow-2xl backdrop-blur-md"
          >
            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                role="menuitem"
                onClick={flipCamera}
                className="flex min-h-11 w-full items-center justify-between rounded-xl bg-zinc-800 px-3.5 text-left text-sm font-bold text-white hover:bg-zinc-700"
              >
                <span className="flex items-center gap-2">
                  <IconFlipCamera />
                  {text.switchCamera}
                </span>
                <span className="rounded-lg bg-white/10 px-2 py-0.5 text-xs text-sun">
                  {facing === "user" ? text.frontCamera : text.rearCamera}
                </span>
              </button>

              <button
                type="button"
                role="menuitemcheckbox"
                aria-checked={autoSpeak}
                onClick={toggleAutoSpeak}
                className="flex min-h-11 w-full items-center justify-between rounded-xl bg-zinc-800 px-3.5 text-left text-sm font-bold text-white hover:bg-zinc-700"
              >
                <span>{text.autoSpeakLabel}</span>
                <span
                  className={`rounded-lg px-2.5 py-0.5 text-xs font-extrabold ${
                    autoSpeak ? "bg-emerald-400 text-black" : "bg-zinc-700 text-white/75"
                  }`}
                >
                  {autoSpeak
                    ? language === "ru-RU"
                      ? "ВКЛ"
                      : language === "kk-KZ"
                        ? "ҚОСУЛЫ"
                        : "ON"
                    : language === "ru-RU"
                      ? "ВЫКЛ"
                      : language === "kk-KZ"
                        ? "ӨШІРУЛІ"
                        : "OFF"}
                </span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  void startCamera(preferredFacing, false);
                }}
                className="flex min-h-11 w-full items-center justify-between rounded-xl bg-zinc-800 px-3.5 text-left text-sm font-bold text-white hover:bg-zinc-700"
              >
                <span>{text.restartCamera}</span>
                <span className="text-xs text-white/60">↻</span>
              </button>
            </div>
          </div>
        ) : null}

        <main
          className="relative min-h-0 flex-1 bg-black"
          onClick={() => {
            if (menuOpen) setMenuOpen(false);
          }}
        >
          <video
            ref={videoRef}
            className="h-full w-full object-cover"
            autoPlay
            muted
            playsInline
            aria-label={facingLabel}
          />

          {cameraReady ? (
            <div className="pointer-events-none absolute inset-6 z-10" aria-hidden="true">
              <div className="relative h-full w-full rounded-2xl">
                <span className="absolute left-0 top-0 h-5 w-5 rounded-tl-lg border-l-2 border-t-2 border-sun/80" />
                <span className="absolute right-0 top-0 h-5 w-5 rounded-tr-lg border-r-2 border-t-2 border-sun/80" />
                <span className="absolute bottom-0 left-0 h-5 w-5 rounded-bl-lg border-b-2 border-l-2 border-sun/80" />
                <span className="absolute bottom-0 right-0 h-5 w-5 rounded-br-lg border-b-2 border-r-2 border-sun/80" />
              </div>
            </div>
          ) : null}

          {flash ? <div className="pointer-events-none absolute inset-0 z-20 bg-white/75" aria-hidden="true" /> : null}

          {banner ? (
            <div
              role={banner.tone === "alert" ? "alert" : "status"}
              className={`absolute inset-x-3 top-3 z-30 rounded-2xl border-2 border-white px-4 py-3 shadow-xl backdrop-blur-md ${
                banner.tone === "alert" ? "bg-[#7f1d1d]/95" : "bg-[#3f3200]/95"
              }`}
            >
              <p className="text-sm font-bold leading-snug sm:text-base">{banner.message}</p>
              {banner.detail ? <p className="mt-1 text-xs font-semibold text-white/90">{banner.detail}</p> : null}
              <div className="mt-2.5 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setBanner(null)}
                  className="min-h-10 rounded-xl bg-white px-3.5 text-xs font-bold text-black sm:text-sm"
                >
                  {text.dismiss}
                </button>
                {mode && !busy && cameraReady ? (
                  <button
                    type="button"
                    onClick={() => void runCapture(mode)}
                    className="min-h-10 rounded-xl bg-sun px-3.5 text-xs font-bold text-black sm:text-sm"
                  >
                    {text.retry}
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}

          {busy ? (
            <div className="absolute inset-x-4 top-1/2 z-20 -translate-y-1/2 text-center" aria-live="polite">
              <p className="inline-block rounded-2xl border border-white/20 bg-black/90 px-5 py-3 text-base font-bold shadow-xl backdrop-blur-md sm:text-lg">
                {text.analyzing}
              </p>
            </div>
          ) : null}

          {!cameraReady ? (
            <div className="absolute inset-0 z-30 flex items-center justify-center bg-black px-6">
              <div className="w-full max-w-sm text-center">
                <p className="mb-5 text-base font-bold leading-snug sm:text-lg">
                  {startingCamera ? text.cameraStarting : banner?.message || text.cameraStart}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    unlockSpeech();
                    void startCamera(preferredFacing, false);
                  }}
                  disabled={startingCamera}
                  className="min-h-13 w-full rounded-2xl bg-sun px-5 py-3.5 text-base font-bold text-black disabled:opacity-60 sm:text-lg"
                >
                  {text.cameraStart}
                </button>
              </div>
            </div>
          ) : null}

          <p className="sr-only" aria-live="polite">
            {cameraReady ? facingLabel : startingCamera ? text.cameraStarting : ""}
          </p>
        </main>

        {showResultCard && currentResult ? (
          <section aria-live="polite" className="shrink-0 border-t border-white/15 bg-zinc-950 px-3 py-2">
            <div className="mb-1 flex items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <h2 className="text-xs font-bold uppercase tracking-wider text-white/75">{text.transcriptLabel}</h2>
                <button
                  type="button"
                  onClick={() => setResultCollapsed((prev) => !prev)}
                  className="rounded-md bg-white/10 px-2 py-0.5 text-[11px] font-semibold text-white/80 hover:bg-white/20"
                >
                  {resultCollapsed ? text.expand : text.collapse}
                </button>
                {history.length > 1 ? (
                  <div className="flex items-center gap-1" role="group" aria-label="History">
                    {history.map((item, idx) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setActiveIndex(idx);
                          setResultCollapsed(false);
                        }}
                        className={`h-5 min-w-5 rounded-md px-1.5 text-[11px] font-bold transition ${
                          idx === activeIndex ? "bg-sun text-black" : "bg-white/10 text-white/75 hover:bg-white/20"
                        }`}
                      >
                        {idx + 1}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-semibold text-white/60">{currentResult.latencySec}</span>
                <p
                  className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                    currentResult.confidence === "low"
                      ? "bg-[#7f1d1d] text-white"
                      : currentResult.confidence === "medium"
                        ? "bg-sun text-black"
                        : "bg-white text-black"
                  }`}
                >
                  {text.confidenceLabel}: {confidenceLabel}
                </p>
              </div>
            </div>

            {!resultCollapsed ? (
              <>
                <p className="transcript-scroll max-h-24 overflow-y-auto pr-1 text-sm font-semibold leading-snug sm:text-base">
                  {currentResult.spoken_response}
                </p>
                {currentResult.quality_issue ? (
                  <p className="mt-1 text-xs leading-snug text-sun">
                    <span className="font-bold">{text.qualityLabel}: </span>
                    {currentResult.quality_issue}
                  </p>
                ) : null}
                {currentResult.camera_tip ? (
                  <p className="mt-1 text-xs leading-snug text-sun">
                    <span className="font-bold">{text.tipLabel}: </span>
                    {currentResult.camera_tip}
                  </p>
                ) : null}
                <div className="mt-1.5 flex items-center justify-between gap-2">
                  <p className="truncate text-xs font-semibold text-white/65">{currentResult.metrics}</p>
                  <button
                    type="button"
                    onClick={() => {
                      setHistory([]);
                      setActiveIndex(0);
                    }}
                    className="shrink-0 rounded-md bg-white/10 px-2 py-0.5 text-[11px] font-semibold text-white/80 hover:bg-white/20"
                  >
                    {text.clearResult}
                  </button>
                </div>
              </>
            ) : null}
          </section>
        ) : mode !== "find_object" ? (
          <p className="shrink-0 border-t border-white/15 bg-zinc-950 px-3 py-2 text-xs font-semibold leading-snug text-white/85 sm:text-sm">
            {text.hint}
          </p>
        ) : null}

        <footer className="shrink-0 border-t border-white/15 bg-zinc-950 px-3 pt-2 pb-[max(0.6rem,env(safe-area-inset-bottom))]">
          {mode === "find_object" ? (
            <form
              className="mb-2 rounded-2xl border border-white/15 bg-zinc-900/90 p-2"
              onSubmit={(event) => {
                event.preventDefault();
                void runCapture("find_object");
              }}
            >
              <label htmlFor="target-object" className="mb-1 block text-xs font-bold uppercase tracking-wide text-white/80">
                {text.objectLabel}
              </label>
              <div className="flex gap-2">
                <input
                  ref={objectInputRef}
                  id="target-object"
                  value={target}
                  onChange={(event) => setTarget(event.target.value)}
                  placeholder={text.objectPlaceholder}
                  autoComplete="off"
                  enterKeyHint="search"
                  className="h-11 min-w-0 flex-1 rounded-xl border-2 border-white bg-white px-3 text-base font-semibold text-black placeholder:text-black/50"
                  style={{ colorScheme: "light" }}
                />
                <button
                  type="button"
                  onClick={() => (listening ? stopListening() : startVoice())}
                  aria-pressed={listening}
                  aria-label={listening ? text.stopListening : text.voiceInput}
                  className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl text-black ${listening ? "bg-sun" : "bg-white"}`}
                >
                  <IconMic />
                </button>
                <button
                  type="submit"
                  disabled={busy || !cameraReady}
                  className="min-h-11 shrink-0 rounded-xl bg-sun px-4 text-sm font-bold text-black disabled:opacity-60"
                >
                  {text.lookForIt}
                </button>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {text.quickObjects.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    disabled={busy || !cameraReady}
                    onClick={() => {
                      setTarget(preset);
                      targetRef.current = preset;
                      void runCapture("find_object", preset);
                    }}
                    className="rounded-lg border border-white/15 bg-zinc-800 px-2.5 py-1 text-xs font-semibold text-white/90 transition hover:border-sun hover:text-sun disabled:opacity-50"
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <p className="sr-only" aria-live="polite">
                {listening ? text.listening : ""}
              </p>
            </form>
          ) : null}

          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ["read_text", text.readText, IconText],
                ["surroundings", text.surroundings, IconAround],
                ["find_object", text.findObject, IconSearch],
              ] as const
            ).map(([value, label, Icon]) => {
              const selected = mode === value;
              return (
                <button
                  key={value}
                  type="button"
                  data-mode={value}
                  aria-pressed={selected}
                  disabled={busy || !cameraReady}
                  onClick={() => {
                    unlockSpeech();
                    if (value === "find_object") {
                      setMode("find_object");
                      if (!targetRef.current.trim()) {
                        speakIfEnabled(text.needTarget, language);
                        window.setTimeout(() => objectInputRef.current?.focus(), 0);
                        return;
                      }
                    }
                    void runCapture(value);
                  }}
                  className={`flex min-h-[4rem] touch-manipulation flex-col items-center justify-center gap-1 rounded-2xl px-1 text-center text-xs font-bold leading-tight text-black transition disabled:opacity-50 ${
                    selected ? "bg-sun ring-2 ring-white" : "bg-white hover:bg-zinc-100"
                  }`}
                >
                  <Icon />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={repeatAudio}
            className="mt-2 flex min-h-11 w-full touch-manipulation items-center justify-center gap-2 rounded-2xl border-2 border-sun bg-white text-sm font-bold text-black transition hover:bg-zinc-100 sm:text-base"
          >
            <IconSpeaker />
            {text.repeat}
          </button>
        </footer>
      </div>
    </div>
  );
}