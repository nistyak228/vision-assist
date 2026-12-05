import { GoogleGenAI, Type } from "@google/genai";
import { NextResponse } from "next/server";
import { serverCopy } from "@/lib/i18n";
import {
  isLanguage,
  isMode,
  type AnalyzeRequest,
  type AnalyzeResponse,
  type ApiErrorCode,
  type Confidence,
  type Language,
  type Mode,
} from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Vercel: allow slow mobile uploads plus model latency without the default 10s cutoff on Hobby.
export const maxDuration = 30;

const GEMINI_MODEL = "gemini-3.5-flash-lite";
// Vercel rejects request bodies over ~4.5 MB; the client keeps images under ~1.8 MB.
const MAX_IMAGE_CHARS = 4_000_000;
const OVERLOAD_RETRY_DELAY_MS = 850;

const SYSTEM_INSTRUCTION = `You are a careful visual assistant for a person who is blind or has low vision. You describe one camera photo taken by that person. Your words are read aloud by a speech engine, and the person may act on them, so accuracy matters more than completeness.

Output ONLY valid JSON. No markdown, no code fences, and no text before or after the JSON. Use exactly these keys:
{"spoken_response": string, "confidence": "high" | "medium" | "low", "quality_issue": string, "camera_tip": string}

ZERO GUESSING ON HIGH-STAKES DETAILS:
- Never guess, complete, or invent prices, numbers, medicine names, dosages, expiration dates, phone numbers, addresses, or values on legal, bank, or official documents.
- Report a value only if every character of it is clearly readable in this image. Do not fill gaps from product knowledge, brand familiarity, or typical values.
- If a value is truncated, blurred, angled, too small, or hidden by glare or a finger, say plainly that it cannot be read and, if useful, which part is missing. Never give a partial number as if it were complete.
- If any high-stakes value the person would need cannot be read, confidence must be "medium" or "low", never "high".

FIELDS:
- spoken_response: 1 to 3 short, natural sentences in the requested language. Plain spoken text only. No markdown, lists, bullet symbols, emoji, asterisks, quotes, brackets, or slashes. Use periods and commas. Write units and currency the way a person would say them when it is natural.
- confidence: "high" only when the important facts are clearly visible. "medium" when part of the answer is visible or uncertain. "low" when the photo is unclear, the subject is missing, or key facts cannot be verified.
- quality_issue: a short phrase in the requested language about blur, darkness, glare, crop, angle, or distance. Empty string when the photo is usable. Never write none, n/a, or null, and never output English words like "glare" or "blur" when the requested language is Russian or Kazakh.
- camera_tip: one short spoken sentence on how to reframe, for example move closer, tilt down, step back, or turn away from the light. Same plain-text rules as spoken_response. Empty string when no tip is needed. When confidence is "low", camera_tip must not be empty.
- Write every non-empty string in the requested language. ru-RU means Russian. kk-KZ means Kazakh in Cyrillic script, not Russian. en-US means English.
- If a client quality warning is included, mention that problem only when you also see it.

MODE read_text (Read Text):
Start with the single most useful fact: the product or medicine name, then price or dosage, then expiration date. For signs or menus, start with the main sign text or the main menu items. In the same breath, say which of these important parts are unreadable, cut off, or hidden by glare. Skip decoration, slogans, and fine print unless asked.

MODE surroundings (Around Me):
Safety first. If there is any hazard, the first sentence names it and where it is: stairs or steps, curbs, drop-offs, table or counter edges, glass doors or glass walls, poles, open doors, low obstacles on the floor, wet floors, and moving people, bikes, or vehicles. Then give a short spatial layout from the camera's point of view using the words for left, center or straight ahead, and right in the requested language. Do not invent exact distances. Use near, about an arm's length, a few steps, or far only when that is obvious. If there is no hazard you can see, do not claim the path is safe, just describe what is there.

MODE find_object (Find Object):
The first words must say whether the target object is visible. If it is visible, say where it is relative to the center of the frame, left, right, up, or down, roughly how near or far, and one nearby landmark. If it is only partly visible or you are unsure it is the same object, say so and use "medium" or "low". If it is not visible, say so clearly and suggest which way to pan or tilt the camera, or to step back for a wider view. Never claim the object is present unless it is actually in the frame.`;

const SPATIAL_WORDS: Record<Language, string> = {
  "en-US": "left, center or straight ahead, right, up, down",
  "ru-RU": "слева, по центру или прямо, справа, выше, ниже",
  "kk-KZ": "сол жақта, ортада немесе алдыңызда, оң жақта, жоғарыда, төменде",
};

const LANGUAGE_NAMES: Record<Language, string> = {
  "en-US": "English",
  "ru-RU": "Russian",
  "kk-KZ": "Kazakh (Cyrillic script)",
};

const QUALITY_TERM_MAP: Record<Exclude<Language, "en-US">, Array<[RegExp, string]>> = {
  "ru-RU": [
    [/\bmotion\s+blur\b/gi, "смаз от движения"],
    [/\bover\s*exposure\b/gi, "засвет"],
    [/\bglare\b/gi, "блики"],
    [/\bblur(?:red|ry)?\b/gi, "размытие"],
    [/\bdark(?:ness)?\b/gi, "темнота"],
    [/\bcrop(?:ped)?\b/gi, "обрезка кадра"],
    [/\bangle\b/gi, "неудачный угол"],
    [/\bdistance\b/gi, "дистанция"],
  ],
  "kk-KZ": [
    [/\bmotion\s+blur\b/gi, "қозғалыс бұлыңғырлығы"],
    [/\bover\s*exposure\b/gi, "жарық артық"],
    [/\bglare\b/gi, "шағылыс"],
    [/\bblur(?:red|ry)?\b/gi, "бұлыңғырлық"],
    [/\bdark(?:ness)?\b/gi, "қараңғылық"],
    [/\bcrop(?:ped)?\b/gi, "кадрдың қиылуы"],
    [/\bangle\b/gi, "бұрыш"],
    [/\bdistance\b/gi, "қашықтық"],
  ],
};

function localizeQualityIssue(value: string, language: Language) {
  if (!value || language === "en-US") return value;
  let localized = value;
  for (const [pattern, replacement] of QUALITY_TERM_MAP[language]) {
    localized = localized.replace(pattern, replacement);
  }
  return localized.replace(/\s+/g, " ").trim();
}

function errorResponse(code: ApiErrorCode, status: number) {
  const message =
    code === "config"
      ? "The analysis service is not configured."
      : code === "bad_request"
        ? "The request could not be processed."
        : code === "overloaded"
          ? "The vision model is temporarily experiencing high demand."
          : "The vision service could not read this picture.";
  return NextResponse.json({ error: message, code }, { status, headers: { "Cache-Control": "no-store" } });
}

function isOverloadError(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const record = error as { status?: unknown; code?: unknown; message?: unknown };
  if (record.status === 503 || record.code === 503 || record.code === "UNAVAILABLE") return true;
  const text = typeof record.message === "string" ? record.message : "";
  return /\b503\b|UNAVAILABLE|high demand|overloaded/i.test(text);
}

function sleep(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

function cleanField(value: string, max: number) {
  return value
    .replace(/[\u0000-\u001F]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function decodeImage(image: string): { mimeType: string; data: string } | null {
  const dataUrl = image.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/);
  if (dataUrl) {
    const mimeType = dataUrl[1] === "image/jpg" ? "image/jpeg" : dataUrl[1];
    const data = dataUrl[2].replace(/\s/g, "");
    if (data.length < 100 || data.length > MAX_IMAGE_CHARS) return null;
    return { mimeType, data };
  }

  const raw = image.replace(/\s/g, "");
  if (!/^[A-Za-z0-9+/=]+$/.test(raw) || raw.length < 100 || raw.length > MAX_IMAGE_CHARS) return null;
  return { mimeType: "image/jpeg", data: raw };
}

const MAX_SPOKEN_CHARS = 600;
const MAX_TIP_CHARS = 200;
const MAX_QUALITY_CHARS = 120;

/** Turn model text into something a speech engine reads cleanly. Keeps currency signs and decimals. */
function sanitizeSpoken(input: string) {
  return input
    .replace(/```[a-z]*\s*/gi, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s*(?:[-*\u2022\u25CF]|\d{1,2}[.)])\s+/, "")
    .replace(/\s*\n\s*(?:[-*\u2022\u25CF]|\d{1,2}[.)])\s+/g, ". ")
    .replace(/[*_`#>~|[\]{}<>^\\]/g, " ")
    .replace(/[\u2022\u25CF\u25AA\u2023\u2043]/g, " ")
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, " ")
    .replace(/[\u0000-\u001F]+/g, " ")
    .replace(/\s+([.,!?;:])/g, "$1")
    .replace(/([.!?:;,])\.(?=\s|$)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

/** Cut at a sentence end when the text is too long, never in the middle of a number. */
function clampAtSentence(input: string, max: number) {
  if (input.length <= max) return input;
  const head = input.slice(0, max);
  let cut = -1;
  for (let index = head.length - 1; index > max * 0.4; index -= 1) {
    const char = head[index];
    const next = input[index + 1] ?? " ";
    if ((char === "." || char === "!" || char === "?" || char === "\u2026") && /\s/.test(next)) {
      cut = index + 1;
      break;
    }
  }
  return (cut > 0 ? head.slice(0, cut) : head.replace(/\s+\S*$/, "")).trim();
}

function blankIfPlaceholder(input: string) {
  const cleaned = sanitizeSpoken(input);
  if (/^(none|n\/a|null|нет|жоқ|-|—)\.?$/i.test(cleaned)) return "";
  return cleaned;
}

function stripToJsonObject(raw: string) {
  const unfenced = raw.replace(/```(?:json)?/gi, "").trim();
  const start = unfenced.indexOf("{");
  const end = unfenced.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  return unfenced.slice(start, end + 1);
}

function tryParseObject(raw: string): Record<string, unknown> | null {
  const candidate = stripToJsonObject(raw) ?? raw;
  const attempts = [candidate, candidate.replace(/,\s*([}\]])/g, "$1")];
  for (const attempt of attempts) {
    try {
      const parsed: unknown = JSON.parse(attempt);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
    } catch {
      // try next repair
    }
  }
  const pick = (key: string) => {
    const match = candidate.match(new RegExp(`"${key}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"`));
    if (!match) return undefined;
    try {
      return JSON.parse(`"${match[1]}"`) as string;
    } catch {
      return match[1];
    }
  };
  const spoken = pick("spoken_response");
  if (!spoken) return null;
  return {
    spoken_response: spoken,
    confidence: pick("confidence"),
    quality_issue: pick("quality_issue"),
    camera_tip: pick("camera_tip"),
  };
}

function fallbackPayload(language: Language): AnalyzeResponse {
  const text = serverCopy[language];
  return {
    spoken_response: text.unreadable,
    confidence: "low",
    quality_issue: "",
    camera_tip: text.retakeTip,
  };
}

function parseModelJson(raw: string, language: Language): AnalyzeResponse | null {
  const record = tryParseObject(raw);
  if (!record) return null;

  const spoken =
    typeof record.spoken_response === "string" ? clampAtSentence(sanitizeSpoken(record.spoken_response), MAX_SPOKEN_CHARS) : "";
  if (!spoken) return null;

  const confidenceRaw = typeof record.confidence === "string" ? record.confidence.toLowerCase().trim() : "";
  let confidence: Confidence =
    confidenceRaw === "high" || confidenceRaw === "medium" || confidenceRaw === "low" ? confidenceRaw : "low";

  const rawQuality = typeof record.quality_issue === "string" ? blankIfPlaceholder(record.quality_issue) : "";
  const qualityIssue = clampAtSentence(localizeQualityIssue(rawQuality, language), MAX_QUALITY_CHARS);
  let cameraTip = typeof record.camera_tip === "string" ? clampAtSentence(blankIfPlaceholder(record.camera_tip), MAX_TIP_CHARS) : "";

  if (confidence === "high" && qualityIssue) confidence = "medium";
  if (confidence === "low" && !cameraTip) cameraTip = serverCopy[language].lowTip;

  return {
    spoken_response: spoken,
    confidence,
    quality_issue: qualityIssue,
    camera_tip: cameraTip,
  };
}

function extractText(response: {
  text?: string;
  candidates?: Array<{ content?: { parts?: Array<{ text?: string; thought?: boolean }> } }>;
}) {
  const parts = response.candidates?.[0]?.content?.parts ?? [];
  const visible = parts
    .filter((part) => part.text && !part.thought)
    .map((part) => part.text)
    .join("");
  if (visible.trim()) return visible;
  if (typeof response.text === "string" && response.text.trim()) return response.text;
  return parts.map((part) => part.text ?? "").join("");
}

function buildUserPrompt(input: { mode: Mode; language: Language; targetObject?: string; clientQualityWarning?: string | null }) {
  const lines = [
    `Mode: ${input.mode}`,
    `Language: ${input.language} (${LANGUAGE_NAMES[input.language]}). Write every string in ${LANGUAGE_NAMES[input.language]}.`,
    `Direction words to use: ${SPATIAL_WORDS[input.language]}`,
    input.mode === "find_object" ? `Target object: ${input.targetObject}` : "Target object: none",
    `Client quality warning: ${input.clientQualityWarning?.trim() || "none"}`,
    "Describe this camera image. Return JSON only.",
  ];
  return lines.join("\n");
}

export async function POST(request: Request) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return errorResponse("config", 500);

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return errorResponse("bad_request", 400);
  }
  if (!payload || typeof payload !== "object") return errorResponse("bad_request", 400);

  const body = payload as Partial<AnalyzeRequest>;
  if (typeof body.image !== "string" || !isMode(body.mode) || !isLanguage(body.language)) {
    return errorResponse("bad_request", 400);
  }

  const image = decodeImage(body.image);
  if (!image) return errorResponse("bad_request", 400);

  const targetObject = typeof body.targetObject === "string" ? cleanField(body.targetObject, 80) : "";
  if (body.mode === "find_object" && !targetObject) return errorResponse("bad_request", 400);

  const clientQualityWarning =
    typeof body.clientQualityWarning === "string" ? cleanField(body.clientQualityWarning, 300) : null;

  try {
    const ai = new GoogleGenAI({ apiKey });
    const requestConfig = {
      model: GEMINI_MODEL,
      contents: [
        {
          role: "user",
          parts: [
            { text: buildUserPrompt({ mode: body.mode, language: body.language, targetObject, clientQualityWarning }) },
            { inlineData: { mimeType: image.mimeType, data: image.data } },
          ],
        },
      ],
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        responseMimeType: "application/json",
        temperature: 0.2,
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            spoken_response: { type: Type.STRING },
            confidence: { type: Type.STRING, enum: ["high", "medium", "low"] },
            quality_issue: { type: Type.STRING },
            camera_tip: { type: Type.STRING },
          },
          required: ["spoken_response", "confidence", "quality_issue", "camera_tip"],
        },
      },
    };

    let response;
    try {
      response = await ai.models.generateContent(requestConfig);
    } catch (firstError) {
      if (!isOverloadError(firstError)) throw firstError;
      await sleep(OVERLOAD_RETRY_DELAY_MS);
      try {
        response = await ai.models.generateContent(requestConfig);
      } catch (retryError) {
        if (isOverloadError(retryError)) {
          console.warn("[analyze] model overloaded after retry");
          return errorResponse("overloaded", 503);
        }
        throw retryError;
      }
    }

    const rawText = extractText(response);
    const parsed = parseModelJson(rawText, body.language);
    if (!parsed) {
      console.warn("[analyze] unusable model output, sending fallback", rawText.slice(0, 200));
    }

    return NextResponse.json((parsed ?? fallbackPayload(body.language)) satisfies AnalyzeResponse, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    if (isOverloadError(error)) {
      return errorResponse("overloaded", 503);
    }
    const message = error instanceof Error ? error.message : "Unknown vision service error";
    console.error("[analyze]", message);
    return errorResponse("upstream", 502);
  }
}