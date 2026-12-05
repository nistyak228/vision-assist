import type { Language } from "@/lib/types";

export const VIBRATE_CAPTURE = 40;
export const VIBRATE_ALERT = [100, 60, 100];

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

/** Safe on iOS Safari and desktop browsers where navigator.vibrate is missing. */
export function vibrate(pattern: number | number[]) {
  try {
    if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return;
    navigator.vibrate(pattern);
  } catch {
    // Vibration is optional feedback. A missing or blocked API should not stop the flow.
  }
}

function getSynth(): SpeechSynthesis | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  return window.speechSynthesis ?? null;
}

/* ---------- Voice resolution ---------- */

let cachedVoices: SpeechSynthesisVoice[] = [];
let voicesListenerAttached = false;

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
    // Some embedded browsers throw here; keep the last known list.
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
      // Older WebKit has no addEventListener on speechSynthesis.
    }
  }
  return cachedVoices;
}

/**
 * Many phones ship without a Kazakh TTS voice. Kazakh is written in Cyrillic, so a Russian
 * voice pronounces it far better than an English one (which often stays silent on Cyrillic).
 */
const VOICE_FALLBACKS: Record<Language, string[]> = {
  "en-US": ["en-us", "en"],
  "ru-RU": ["ru-ru", "ru"],
  "kk-KZ": ["kk-kz", "kk", "ru-ru", "ru"],
};

function findVoice(voices: SpeechSynthesisVoice[], wanted: string) {
  const matches = voices.filter((voice) => {
    const lang = normalizeLang(voice.lang);
    return wanted.includes("-") ? lang === wanted : lang === wanted || lang.startsWith(`${wanted}-`);
  });
  if (matches.length === 0) return null;
  // Prefer on-device voices: network voices can stall on weak mobile connections.
  return matches.find((voice) => voice.localService) ?? matches.find((voice) => voice.default) ?? matches[0];
}

export type ResolvedVoice = {
  voice: SpeechSynthesisVoice | null;
  /** BCP-47 tag to put on the utterance. Matches the voice when we had to fall back. */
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
  // Voices not loaded yet (common on first call in Chrome) or nothing matched:
  // let the engine pick its default voice. For Kazakh, ask for Russian so iOS does not stay silent.
  if (lang === "kk-KZ" && voices.length > 0) return { voice: null, lang: "ru-RU", native: false };
  return { voice: null, lang, native: voices.length === 0 };
}

/* ---------- Unlock and speak ---------- */

let unlocked = false;
let speakToken = 0;

/**
 * iOS Safari and some Android builds only allow speech that starts inside a user gesture.
 * Call this from the first tap; a silent utterance unlocks later async speech.
 */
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

/** Cancel anything queued or playing. */
export function stopSpeech() {
  speakToken += 1;
  const synth = getSynth();
  if (!synth) return;
  try {
    synth.cancel();
  } catch {
    // ignore
  }
}

/** Remove characters that speech engines read aloud literally or that break prosody. */
export function cleanForSpeech(text: string) {
  return text
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[*_`#>~|[\]{}<>^=\\]/g, " ")
    .replace(/[\u2022\u25CF\u25AA\u2023\u2043]/g, " ")
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function speak(text: string, lang: Language) {
  const synth = getSynth();
  const cleaned = cleanForSpeech(text);
  if (!synth || !cleaned) return;

  const token = ++speakToken;
  const resolved = resolveVoice(lang);
  const utterance = new SpeechSynthesisUtterance(cleaned);
  utterance.lang = resolved.lang;
  if (resolved.voice) utterance.voice = resolved.voice;
  utterance.rate = 0.95;
  utterance.pitch = 1;
  utterance.volume = 1;

  const start = () => {
    // A newer speak() or stopSpeech() call superseded this one.
    if (token !== speakToken) return;
    try {
      if (synth.paused) synth.resume();
      synth.speak(utterance);
    } catch {
      // Ignore speech engine failures; the transcript stays on screen.
    }
  };

  // Chromium drops an utterance spoken in the same turn as cancel().
  // Speak immediately when idle so a tap still counts as the user gesture on iOS.
  if (synth.speaking || synth.pending) {
    try {
      synth.cancel();
    } catch {
      // ignore
    }
    window.setTimeout(start, 80);
    return;
  }
  start();
}

export function speechForResult(spokenResponse: string, cameraTip: string, confidence: string) {
  const spoken = cleanForSpeech(spokenResponse);
  const tip = cleanForSpeech(cameraTip);
  if (confidence === "low" && tip && !spoken.includes(tip)) return `${spoken} ${tip}`;
  return spoken;
}
