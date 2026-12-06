import type { Language } from "@/lib/types";

export const VIBRATE_CAPTURE = 35;
export const VIBRATE_ALERT = [90, 55, 90];

type RecognitionResultEvent = {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
};

type RecognitionErrorEvent = {
  error: string;
};

export type SpeechRecognizer = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: RecognitionResultEvent) => void) | null;
  onerror: ((event: RecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
};

type SpeechWindow = Window & {
  SpeechRecognition?: new () => SpeechRecognizer;
  webkitSpeechRecognition?: new () => SpeechRecognizer;
};

export function getSpeechRecognition(): (new () => SpeechRecognizer) | null {
  if (typeof window === "undefined") return null;
  const host = window as SpeechWindow;
  return host.SpeechRecognition ?? host.webkitSpeechRecognition ?? null;
}

export function vibrate(pattern: number | number[]) {
  try {
    if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return;
    navigator.vibrate(pattern);
  } catch {
    // Optional haptic feedback
  }
}

function getSynth(): SpeechSynthesis | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  return window.speechSynthesis ?? null;
}

let cachedVoices: SpeechSynthesisVoice[] = [];
let voicesListenerAttached = false;
const speakingListeners = new Set<(speaking: boolean) => void>();

function notifySpeaking(active: boolean) {
  speakingListeners.forEach((cb) => {
    try {
      cb(active);
    } catch {
      // ignore
    }
  });
}

export function subscribeSpeaking(listener: (speaking: boolean) => void) {
  speakingListeners.add(listener);
  return () => {
    speakingListeners.delete(listener);
  };
}

function normalizeLang(value: string) {
  return value.toLowerCase().replace(/_/g, "-");
}

function loadVoices(): SpeechSynthesisVoice[] {
  const synth = getSynth();
  if (!synth) return [];
  try {
    const list = synth.getVoices();
    if (list.length > 0) cachedVoices = list;
  } catch {
    // ignore
  }
  if (!voicesListenerAttached) {
    voicesListenerAttached = true;
    try {
      synth.addEventListener("voiceschanged", () => {
        try {
          const list = synth.getVoices();
          if (list.length > 0) cachedVoices = list;
        } catch {
          // ignore
        }
      });
    } catch {
      // ignore
    }
  }
  return cachedVoices;
}

const VOICE_FALLBACKS: Record<Language, string[]> = {
  "en-US": ["en-us", "en-gb", "en"],
  "ru-RU": ["ru-ru", "ru"],
  "kk-KZ": ["kk-kz", "kk", "ru-ru", "ru"],
};

function voiceQualityRank(voice: SpeechSynthesisVoice): number {
  const name = voice.name.toLowerCase();
  let score = 0;
  if (/natural|neural|enhanced|premium|siri|google|microsoft/.test(name)) score += 4;
  if (voice.localService) score += 2;
  if (voice.default) score += 1;
  return score;
}

function findVoice(voices: SpeechSynthesisVoice[], wanted: string) {
  const matches = voices.filter((voice) => {
    const lang = normalizeLang(voice.lang);
    return wanted.includes("-") ? lang === wanted : lang === wanted || lang.startsWith(`${wanted}-`);
  });
  if (matches.length === 0) return null;
  return [...matches].sort((a, b) => voiceQualityRank(b) - voiceQualityRank(a))[0];
}

export type ResolvedVoice = {
  voice: SpeechSynthesisVoice | null;
  lang: string;
  native: boolean;
};

export function resolveVoice(lang: Language): ResolvedVoice {
  const voices = loadVoices();
  for (const candidate of VOICE_FALLBACKS[lang]) {
    const voice = findVoice(voices, candidate);
    if (voice) {
      const native = normalizeLang(voice.lang).startsWith(lang.slice(0, 2).toLowerCase());
      return { voice, lang: native ? lang : voice.lang, native };
    }
  }
  if (lang === "kk-KZ" && voices.length > 0) return { voice: null, lang: "ru-RU", native: false };
  return { voice: null, lang, native: voices.length === 0 };
}

let unlocked = false;
let speakToken = 0;
let activeAudio: HTMLAudioElement | null = null;
let activeAudioUrl: string | null = null;
let activeAbort: AbortController | null = null;

function cleanupAudio() {
  if (activeAbort) {
    activeAbort.abort();
    activeAbort = null;
  }
  if (activeAudio) {
    try {
      activeAudio.pause();
      activeAudio.src = "";
    } catch {
      // ignore
    }
    activeAudio = null;
  }
  if (activeAudioUrl) {
    try {
      URL.revokeObjectURL(activeAudioUrl);
    } catch {
      // ignore
    }
    activeAudioUrl = null;
  }
}

export function unlockSpeech() {
  const synth = getSynth();
  if (!synth || unlocked) return;
  unlocked = true;
  loadVoices();
  try {
    const silent = new SpeechSynthesisUtterance(" ");
    silent.volume = 0;
    synth.speak(silent);
  } catch {
    // ignore
  }
}

export function stopSpeech() {
  speakToken += 1;
  cleanupAudio();
  notifySpeaking(false);
  const synth = getSynth();
  if (!synth) return;
  try {
    synth.cancel();
  } catch {
    // ignore
  }
}

export function cleanForSpeech(text: string) {
  return text
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[*_`#>~|[\]{}<>^=\\]/g, " ")
    .replace(/[\u2022\u25CF\u25AA\u2023\u2043]/g, " ")
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function speakWithBrowser(cleaned: string, lang: Language, token: number) {
  const synth = getSynth();
  if (!synth) {
    notifySpeaking(false);
    return;
  }

  const resolved = resolveVoice(lang);
  const utterance = new SpeechSynthesisUtterance(cleaned);
  utterance.lang = resolved.lang;
  if (resolved.voice) utterance.voice = resolved.voice;
  utterance.rate = lang === "kk-KZ" ? 0.94 : 1.0;
  utterance.pitch = resolved.voice ? 1.02 : 1.0;
  utterance.volume = 1;

  utterance.onstart = () => {
    if (token === speakToken) notifySpeaking(true);
  };
  utterance.onend = () => {
    if (token === speakToken) notifySpeaking(false);
  };
  utterance.onerror = () => {
    if (token === speakToken) notifySpeaking(false);
  };

  const start = () => {
    if (token !== speakToken) return;
    try {
      if (synth.paused) synth.resume();
      synth.speak(utterance);
    } catch {
      notifySpeaking(false);
    }
  };

  if (synth.speaking || synth.pending) {
    try {
      synth.cancel();
    } catch {
      // ignore
    }
    window.setTimeout(start, 45);
    return;
  }
  start();
}

export function speak(text: string, lang: Language) {
  const cleaned = cleanForSpeech(text);
  if (!cleaned) return;

  const token = ++speakToken;
  cleanupAudio();

  const synth = getSynth();
  if (synth) {
    try {
      synth.cancel();
    } catch {
      // ignore
    }
  }

  const controller = new AbortController();
  activeAbort = controller;

  void (async () => {
    try {
      const response = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({ text: cleaned, lang }),
      });

      if (token !== speakToken) return;
      if (!response.ok) {
        speakWithBrowser(cleaned, lang, token);
        return;
      }

      const blob = await response.blob();
      if (token !== speakToken || blob.size === 0) {
        speakWithBrowser(cleaned, lang, token);
        return;
      }

      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      activeAudio = audio;
      activeAudioUrl = url;

      audio.onplay = () => {
        if (token === speakToken) notifySpeaking(true);
      };
      audio.onended = () => {
        if (activeAudioUrl === url) {
          try {
            URL.revokeObjectURL(url);
          } catch {
            // ignore
          }
          activeAudioUrl = null;
        }
        if (activeAudio === audio) activeAudio = null;
        if (token === speakToken) notifySpeaking(false);
      };
      audio.onerror = () => {
        cleanupAudio();
        if (token === speakToken) speakWithBrowser(cleaned, lang, token);
      };

      await audio.play();
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      if (token === speakToken) speakWithBrowser(cleaned, lang, token);
    }
  })();
}

export function speechForResult(spokenResponse: string, cameraTip: string, confidence: string) {
  const spoken = cleanForSpeech(spokenResponse);
  const tip = cleanForSpeech(cameraTip);
  if (confidence === "low" && tip && !spoken.includes(tip)) return `${spoken} ${tip}`;
  return spoken;
}