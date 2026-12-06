"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { captureFrame } from "@/lib/capture";
import { copy, languageOptions, type Copy } from "@/lib/i18n";
import { WARN_GLARE_PERCENT, type QualityReport } from "@/lib/quality";
import {
  getSpeechRecognition,
  resolveVoice,
  speak,
  speechForResult,
  stopSpeech,
  subscribeSpeaking,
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
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5">
      <path fill="currentColor" d="M4 5h16v2.2H13.1V19h-2.2V7.2H4V5Z" />
    </svg>
  );
}

function IconAround() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5">
      <circle cx="12" cy="12" r="2.8" fill="currentColor" />
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4 18 18M18 6l-1.6 1.6M7.6 16.4 6 18"
      />
    </svg>
  );
}

function IconSearch() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5">
      <circle cx="10.5" cy="10.5" r="5.5" fill="none" stroke="currentColor" strokeWidth="2.1" />
      <path stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" d="M15 15.2 20 20" />
    </svg>
  );
}

function IconMic() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5">
      <rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" />
      <path fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" d="M6.5 11a5.5 5.5 0 0 0 11 0M12 16.5V21" />
    </svg>
  );
}

function IconSpeaker() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5">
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

function SpeakingBars() {
  return (
    <span className="inline-flex h-3.5 items-center gap-0.5" aria-hidden="true">
      <span className="h-3 w-1 rounded-full bg-sun animate-ios-wave" style={{ animationDelay: "0ms" }} />
      <span className="h-3 w-1 rounded-full bg-sun animate-ios-wave" style={{ animationDelay: "160ms" }} />
      <span className="h-3 w-1 rounded-full bg-sun animate-ios-wave" style={{ animationDelay: "320ms" }} />
    </span>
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
  const flashTimerRef = useRef<number | null>(null);
  const focusTimerRef = useRef<number | null>(null);

  const [language, setLanguage] = useState<Language>("ru-RU");
  const [mode, setMode] = useState<Mode | null>(null);
  const [target, setTarget] = useState("");
  const [cameraReady, setCameraReady] = useState(false);
  const [startingCamera, setStartingCamera] = useState(false);
  const [preferredFacing, setPreferredFacing] = useState<FacingPreference>("environment");
  const [facing, setFacing] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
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

  useEffect(() => subscribeSpeaking(setSpeaking), []);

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
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
      if (focusTimerRef.current) window.clearTimeout(focusTimerRef.current);
      stopStream();
    };
  }, [preferredFacing, startCamera, stopStream]);

  const stopListening = useCallback(() => {
    recognitionRef.current?.abort();
    recognitionRef.current = null;
    setListening(false);
  }, []);

  const focusTargetInput = useCallback(() => {
    if (focusTimerRef.current) window.clearTimeout(focusTimerRef.current);
    focusTimerRef.current = window.setTimeout(() => {
      objectInputRef.current?.focus();
    }, 30);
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
        focusTargetInput();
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
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
      flashTimerRef.current = window.setTimeout(() => setFlash(false), 160);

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
    [focusTargetInput, speakIfEnabled, stopListening],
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
      focusTargetInput();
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
      focusTargetInput();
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
      focusTargetInput();
    }
  }, [focusTargetInput, runCapture, speakIfEnabled, stopListening]);

  function repeatAudio() {
    unlockSpeech();
    setMenuOpen(false);
    if (speaking) {
      stopSpeech();
      return;
    }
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
      if (!next) stopSpeech();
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
    <div className="min-h-[var(--app-height,100dvh)] bg-[#050507] md:flex md:items-center md:justify-center md:p-5">
      <div className="relative flex h-[var(--app-height,100dvh)] w-full flex-col overflow-hidden bg-black text-[#f5f5f7] md:h-[min(860px,calc(var(--app-height,100dvh)-2.5rem))] md:max-w-[430px] md:rounded-[40px] md:border md:border-white/15 md:shadow-[0_28px_90px_rgba(0,0,0,0.85)]">
        {/* iOS Glass Header */}
        <header className="relative z-40 flex shrink-0 items-center justify-between gap-2 border-b border-white/10 bg-[#141418]/80 px-3.5 pb-2.5 pt-[max(0.7rem,env(safe-area-inset-top))] backdrop-blur-xl">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              aria-hidden="true"
              className={`h-2.5 w-2.5 shrink-0 rounded-full transition-colors duration-300 ${
                busy
                  ? "animate-pulse bg-[#FBBF24] shadow-[0_0_12px_rgba(245,158,11,0.65)]"
                  : speaking
                    ? "bg-[#FBBF24] shadow-[0_0_12px_rgba(245,158,11,0.65)]"
                    : cameraReady
                      ? "bg-[#FBBF24] shadow-[0_0_12px_rgba(245,158,11,0.65)]"
                      : "bg-zinc-600"
              }`}
            />
            <div className="min-w-0">
              <h1 className="truncate text-[15px] font-semibold leading-none tracking-tight text-white">
                Sholu
              </h1>
              <p className="mt-1 truncate text-[11px] font-medium text-white/55">
                {speaking
                  ? text.speakItem
                  : cameraReady
                    ? facingLabel
                    : startingCamera
                      ? text.cameraStarting
                      : text.cameraOn}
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
                const nextLang = event.target.value as Language;
                unlockSpeech();
                stopListening();
                stopSpeech();
                setLanguage(nextLang);
                if (nextLang === "kk-KZ") {
                  const resolved = resolveVoice("kk-KZ");
                  if (!resolved.native) {
                    setBanner({ tone: "info", message: copy["kk-KZ"].speechVoiceMissing });
                  }
                }
              }}
              className="ios-press h-9 rounded-full border border-white/15 bg-white/10 px-3 text-xs font-semibold text-white backdrop-blur-md hover:bg-white/15"
              style={{ colorScheme: "dark" }}
            >
              {languageOptions.map((option) => (
                <option key={option.value} value={option.value} lang={option.value} className="bg-zinc-900 text-white">
                  {option.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              aria-expanded={menuOpen}
              aria-label={text.menuLabel}
              onClick={() => setMenuOpen((prev) => !prev)}
              className={`ios-press flex h-9 w-9 items-center justify-center rounded-full border backdrop-blur-md ${
                menuOpen
                  ? "border-sun bg-sun text-black"
                  : "border-white/15 bg-white/10 text-white hover:bg-white/15"
              }`}
            >
              <IconMenu open={menuOpen} />
            </button>
          </div>
        </header>

        {/* iOS Action Popover Menu */}
        {menuOpen ? (
          <div
            role="menu"
            className="animate-ios-pop absolute inset-x-3 top-[3.95rem] z-50 rounded-3xl border border-white/15 bg-[#1c1c20]/90 p-2.5 shadow-ios backdrop-blur-2xl"
          >
            <div className="grid grid-cols-1 gap-1.5">
              <button
                type="button"
                role="menuitem"
                onClick={flipCamera}
                className="ios-press flex min-h-11 w-full items-center justify-between rounded-2xl bg-white/[0.06] px-3.5 text-left text-sm font-medium text-white hover:bg-white/[0.11]"
              >
                <span className="flex items-center gap-2.5">
                  <IconFlipCamera />
                  {text.switchCamera}
                </span>
                <span className="rounded-full bg-sun/15 px-2.5 py-0.5 text-xs font-semibold text-sun">
                  {facing === "user" ? text.frontCamera : text.rearCamera}
                </span>
              </button>

              <button
                type="button"
                role="menuitemcheckbox"
                aria-checked={autoSpeak}
                onClick={toggleAutoSpeak}
                className="ios-press flex min-h-11 w-full items-center justify-between rounded-2xl bg-white/[0.06] px-3.5 text-left text-sm font-medium text-white hover:bg-white/[0.11]"
              >
                <span>{text.autoSpeakLabel}</span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                    autoSpeak ? "bg-emerald-400/90 text-black" : "bg-white/10 text-white/65"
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
                className="ios-press flex min-h-11 w-full items-center justify-between rounded-2xl bg-white/[0.06] px-3.5 text-left text-sm font-medium text-white hover:bg-white/[0.11]"
              >
                <span>{text.restartCamera}</span>
                <span className="text-sm text-white/60">↻</span>
              </button>
            </div>
          </div>
        ) : null}

        {/* Camera Viewport */}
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

          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-black/45 to-transparent"
          />

          {cameraReady ? (
            <div className="pointer-events-none absolute inset-7 z-10" aria-hidden="true">
              <div className="relative h-full w-full rounded-3xl">
                <span className="absolute left-0 top-0 h-5 w-5 rounded-tl-xl border-l-2 border-t-2 border-white/55" />
                <span className="absolute right-0 top-0 h-5 w-5 rounded-tr-xl border-r-2 border-t-2 border-white/55" />
                <span className="absolute bottom-0 left-0 h-5 w-5 rounded-bl-xl border-b-2 border-l-2 border-white/55" />
                <span className="absolute bottom-0 right-0 h-5 w-5 rounded-br-xl border-b-2 border-r-2 border-white/55" />
              </div>
            </div>
          ) : null}

          {flash ? (
            <div
              className="pointer-events-none absolute inset-0 z-20 bg-white/60 transition-opacity duration-150"
              aria-hidden="true"
            />
          ) : null}

          {banner ? (
            <div
              role={banner.tone === "alert" ? "alert" : "status"}
              className={`animate-ios-sheet absolute inset-x-3 top-3 z-30 rounded-3xl border px-4 py-3 shadow-ios-card backdrop-blur-xl ${
                banner.tone === "alert"
                  ? "border-red-400/35 bg-red-950/85 text-white"
                  : "border-white/15 bg-[#1c1c20]/88 text-white"
              }`}
            >
              <p className="text-sm font-semibold leading-snug">{banner.message}</p>
              {banner.detail ? <p className="mt-1 text-xs font-medium text-white/75">{banner.detail}</p> : null}
              <div className="mt-2.5 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setBanner(null)}
                  className="ios-press min-h-9 rounded-full bg-white/15 px-3.5 text-xs font-semibold text-white hover:bg-white/25"
                >
                  {text.dismiss}
                </button>
                {mode && !busy && cameraReady ? (
                  <button
                    type="button"
                    onClick={() => void runCapture(mode)}
                    className="ios-press min-h-9 rounded-full bg-sun px-3.5 text-xs font-bold text-black hover:brightness-105"
                  >
                    {text.retry}
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}

          {busy ? (
            <div className="animate-ios-pop absolute inset-x-4 top-1/2 z-20 -translate-y-1/2 text-center" aria-live="polite">
              <div className="inline-flex items-center gap-2.5 rounded-full border border-white/15 bg-[#1c1c20]/85 px-5 py-3 text-sm font-semibold text-white shadow-ios backdrop-blur-xl">
                <span className="h-2.5 w-2.5 animate-ping rounded-full bg-[#FBBF24]" aria-hidden="true" />
                <span>{text.analyzing}</span>
              </div>
            </div>
          ) : null}

          {!cameraReady ? (
            <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#09090b] px-6">
              <div className="animate-ios-sheet w-full max-w-sm rounded-3xl border border-white/10 bg-[#16161a]/90 p-6 text-center shadow-ios backdrop-blur-xl">
                <p className="mb-5 text-base font-semibold leading-snug text-white">
                  {startingCamera ? text.cameraStarting : banner?.message || text.cameraStart}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    unlockSpeech();
                    void startCamera(preferredFacing, false);
                  }}
                  disabled={startingCamera}
                  className="ios-press min-h-12 w-full rounded-2xl bg-sun px-5 py-3 text-base font-bold text-black shadow-lg disabled:opacity-50"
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

        {/* Result Sheet */}
        {showResultCard && currentResult ? (
          <section
            aria-live="polite"
            className="animate-ios-sheet shrink-0 border-t border-white/10 bg-[#141418]/92 px-3.5 py-2.5 backdrop-blur-xl"
          >
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <h2 className="text-[11px] font-semibold uppercase tracking-wider text-white/60">
                  {text.transcriptLabel}
                </h2>
                <button
                  type="button"
                  onClick={() => setResultCollapsed((prev) => !prev)}
                  className="ios-press rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-white/80 hover:bg-white/15"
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
                        className={`ios-press h-5 min-w-5 rounded-full px-1.5 text-[11px] font-bold ${
                          idx === activeIndex ? "bg-sun text-black" : "bg-white/10 text-white/70 hover:bg-white/15"
                        }`}
                      >
                        {idx + 1}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-medium text-white/50">{currentResult.latencySec}</span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    currentResult.confidence === "low"
                      ? "bg-red-500/25 text-red-200 border border-red-400/30"
                      : currentResult.confidence === "medium"
                        ? "bg-sun/20 text-sun border border-sun/35"
                        : "bg-emerald-400/20 text-emerald-200 border border-emerald-400/30"
                  }`}
                >
                  {confidenceLabel}
                </span>
              </div>
            </div>

            {!resultCollapsed ? (
              <>
                <p className="transcript-scroll max-h-24 overflow-y-auto pr-1 text-sm font-medium leading-relaxed text-white sm:text-[15px]">
                  {currentResult.spoken_response}
                </p>
                {currentResult.quality_issue ? (
                  <p className="mt-1.5 text-xs leading-snug text-sun/95">
                    <span className="font-semibold">{text.qualityLabel}: </span>
                    {currentResult.quality_issue}
                  </p>
                ) : null}
                {currentResult.camera_tip ? (
                  <p className="mt-1 text-xs leading-snug text-white/75">
                    <span className="font-semibold text-white/90">{text.tipLabel}: </span>
                    {currentResult.camera_tip}
                  </p>
                ) : null}
                <div className="mt-2 flex items-center justify-between gap-2">
                  <p className="truncate text-[11px] font-medium text-white/50">{currentResult.metrics}</p>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        unlockSpeech();
                        speak(currentResult.spokenText, currentResult.lang);
                      }}
                      className="ios-press rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-white/85 hover:bg-white/15"
                    >
                      {text.speakItem}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setHistory([]);
                        setActiveIndex(0);
                      }}
                      className="ios-press rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-white/70 hover:bg-white/15"
                    >
                      {text.clearResult}
                    </button>
                  </div>
                </div>
              </>
            ) : null}
          </section>
        ) : mode !== "find_object" ? (
          <p className="shrink-0 border-t border-white/10 bg-[#141418]/90 px-3.5 py-2 text-xs font-medium text-white/75 backdrop-blur-xl">
            {text.hint}
          </p>
        ) : null}

        {/* iOS Dock Controls */}
        <footer className="shrink-0 border-t border-white/10 bg-[#141418]/90 px-3.5 pt-2.5 pb-[max(0.7rem,env(safe-area-inset-bottom))] backdrop-blur-xl">
          {mode === "find_object" ? (
            <form
              className="animate-ios-sheet mb-2.5 rounded-3xl border border-white/10 bg-white/[0.06] p-2.5"
              onSubmit={(event) => {
                event.preventDefault();
                void runCapture("find_object", targetRef.current);
              }}
            >
              <label htmlFor="target-object" className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-white/60">
                {text.objectLabel}
              </label>
              <div className="flex gap-2">
                <input
                  ref={objectInputRef}
                  id="target-object"
                  value={target}
                  onChange={(event) => {
                    setTarget(event.target.value);
                    targetRef.current = event.target.value;
                  }}
                  placeholder={text.objectPlaceholder}
                  autoComplete="off"
                  enterKeyHint="search"
                  className="h-10 min-w-0 flex-1 rounded-2xl border border-white/15 bg-black/45 px-3.5 text-sm font-medium text-white placeholder:text-white/40 focus:border-sun"
                />
                <button
                  type="button"
                  onClick={() => (listening ? stopListening() : startVoice())}
                  aria-pressed={listening}
                  aria-label={listening ? text.stopListening : text.voiceInput}
                  className={`ios-press grid h-10 w-10 shrink-0 place-items-center rounded-2xl ${
                    listening ? "bg-sun text-black" : "bg-white/12 text-white hover:bg-white/20"
                  }`}
                >
                  <IconMic />
                </button>
                <button
                  type="submit"
                  disabled={busy || !cameraReady}
                  className="ios-press min-h-10 shrink-0 rounded-2xl bg-sun px-4 text-xs font-bold text-black disabled:opacity-45 sm:text-sm"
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
                    className="ios-press rounded-full border border-white/10 bg-white/[0.07] px-3 py-1 text-xs font-medium text-white/85 hover:border-sun/60 hover:text-sun disabled:opacity-45"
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
                        focusTargetInput();
                        return;
                      }
                    }
                    void runCapture(value);
                  }}
                  className={`ios-press flex min-h-[3.85rem] touch-manipulation flex-col items-center justify-center gap-1 rounded-2xl px-1.5 text-center text-xs font-semibold leading-tight transition disabled:opacity-45 ${
                    selected
                      ? "bg-sun text-black shadow-[0_4px_18px_rgba(255,214,10,0.28)]"
                      : "bg-white/[0.11] text-white hover:bg-white/[0.17]"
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
            className="ios-press mt-2 flex min-h-11 w-full touch-manipulation items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/[0.08] text-sm font-semibold text-white hover:bg-white/[0.14]"
          >
            {speaking ? <SpeakingBars /> : <IconSpeaker />}
            <span>{text.repeat}</span>
          </button>
        </footer>
      </div>
    </div>
  );
}