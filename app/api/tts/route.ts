import { NextResponse } from "next/server";
import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";
import { isLanguage, type Language } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

function voiceForLanguage(lang: Language): string {
  if (lang === "kk-KZ") return "kk-KZ-AigulNeural";
  if (lang === "en-US") return "en-US-AriaNeural";
  return "ru-RU-SvetlanaNeural";
}

export async function POST(request: Request) {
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

  const tts = new MsEdgeTTS();
  try {
    await tts.setMetadata(voiceForLanguage(lang), OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(rawText);

    const chunks: Buffer[] = [];
    for await (const chunk of audioStream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    const audioBuffer = Buffer.concat(chunks);

    if (audioBuffer.length === 0) {
      return NextResponse.json({ error: "Empty TTS audio" }, { status: 502 });
    }

    return new NextResponse(new Uint8Array(audioBuffer), {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return NextResponse.json({ error: "TTS request failed" }, { status: 502 });
  } finally {
    try {
      tts.close();
    } catch {
      // ignore
    }
  }
}