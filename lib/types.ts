export const MODES = ["read_text", "surroundings", "find_object"] as const;
export type Mode = (typeof MODES)[number];

export const LANGUAGES = ["en-US", "ru-RU", "kk-KZ"] as const;
export type Language = (typeof LANGUAGES)[number];

export const CONFIDENCE_LEVELS = ["high", "medium", "low"] as const;
export type Confidence = (typeof CONFIDENCE_LEVELS)[number];

export type AnalyzeRequest = {
  image: string;
  mode: Mode;
  language: Language;
  targetObject?: string;
  clientQualityWarning?: string | null;
};

export type AnalyzeResponse = {
  spoken_response: string;
  confidence: Confidence;
  quality_issue: string;
  camera_tip: string;
};

export type ApiErrorCode = "config" | "bad_request" | "overloaded" | "upstream";

export type ApiErrorBody = {
  error: string;
  code: ApiErrorCode;
};

export function isMode(value: unknown): value is Mode {
  return typeof value === "string" && (MODES as readonly string[]).includes(value);
}

export function isLanguage(value: unknown): value is Language {
  return typeof value === "string" && (LANGUAGES as readonly string[]).includes(value);
}

export function isConfidence(value: unknown): value is Confidence {
  return typeof value === "string" && (CONFIDENCE_LEVELS as readonly string[]).includes(value);
}

export function isAnalyzeResponse(value: unknown): value is AnalyzeResponse {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.spoken_response === "string" &&
    isConfidence(record.confidence) &&
    typeof record.quality_issue === "string" &&
    typeof record.camera_tip === "string"
  );
}