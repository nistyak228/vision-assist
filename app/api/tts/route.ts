import { NextResponse } from "next/server";
import { isLanguage, type Language } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const DEFAULT_VOICE_ID = "21m00Tcm4TlvDq8ikWAM";

function voiceIdForLanguage(lang: Language): string {
  if (lang === "ru-RU") {
    return process.env.ELEVENLABS_VOICE_RU?.trim() || process.env.ELEVENLABS_VOICE_ID?.trim() || DEFAULT_VOICE_ID;
  }
  if (lang === "kk-KZ") {
    return process.env.ELEVENLABS_VOICE_KK?.trim() || process.env.ELEVENLABS_VOICE_RU?.trim() || process.env.ELEVENLABS_VOICE_ID?.trim() || DEFAULT_VOICE_ID;
  }
  return process.env.ELEVENLABS_VOICE_EN?.trim() || process.env.ELEVENLABS_VOICE_ID?.trim() || DEFAULT_VOICE_ID;
}

export async function POST(request: Request) {
  const apiKey = process.env.ELEVENLABS_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json({ error: "ELEVENLABS_API_KEY not configured" }, { status: 503 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const record = body && typeof body === "object" ? (body as Record<string, unknown>) : null;
  const rawText = typeof record?.text === "string" ? record.text.trim() : "";
  const lang: Language = isLanguage(record?.lang) ? record.lang : "ru-RU";

  if (!rawText || rawText.length > 800) {
    return NextResponse.json({ error: "Invalid text length" }, { status: 400 });
  }

  const voiceId = voiceIdForLanguage(lang);

  try {
    const upstream = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "xi-api-key": apiKey,
        Accept: "audio/mpeg",
      },
      body: JSON.stringify({
        text: rawText,
        model_id: "eleven_multilingual_v2",
        voice_settings: {
          stability: 0.5,
          similarity_boost: 0.75,
        },
      }),
    });

    if (!upstream.ok) {
      return NextResponse.json({ error: "Upstream TTS error" }, { status: upstream.status });
    }

    const audioBuffer = await upstream.arrayBuffer();
    return new NextResponse(audioBuffer, {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return NextResponse.json({ error: "TTS request failed" }, { status: 502 });
  }
}