# Vision Assist

Camera assistant for people with visual impairments: **Read Text**, **Around Me**, **Find Object**, spoken in `ru-RU`, `kk-KZ`, `en-US`.

## Local

```bash
cp .env.example .env.local   # paste GEMINI_API_KEY
npm install
npm run typecheck
npm run build && npm start
```

Mobile camera access needs HTTPS (or `localhost`). Opening `http://<lan-ip>:3000` on a phone will not start the camera.

## Deploy to Vercel

1. Push the repo to GitHub and import it in Vercel (framework preset: Next.js, no extra settings).
2. Project → Settings → Environment Variables: add `GEMINI_API_KEY` for Production and Preview.
3. Deploy. Open the `https://…vercel.app` URL on the phone and allow camera and microphone.

`/api/analyze` runs on the Node.js runtime with `maxDuration = 30`. Images are kept under ~1.8 MB on the client, below Vercel's 4.5 MB request limit.

## Notes for the demo

- If a phone has no Kazakh TTS voice, Kazakh answers are read with a Russian voice (closest pronunciation for Cyrillic) and a notice is shown.
- iOS Safari has no vibration API; a short spoken "Analyzing" cue confirms each capture instead.
- Blurry or dark frames are rejected on the device without calling the API; the banner shows sharpness, brightness and glare values.
