export type Frame = {
  data: Uint8ClampedArray;
  width: number;
  height: number;
};

export type QualityReason = "blur" | "dark" | "both";

export type QualityReport = {
  blocked: boolean;
  reason: QualityReason | null;
  blurScore: number;
  brightness: number;
  /** Percent of near-white pixels (0–100). High values usually mean glare or overexposure. */
  glare: number;
  clientQualityWarning: string | null;
};

/**
 * Block only clear failures. Variance of Laplacian on a ~320px frame:
 * a covered lens or strong defocus is usually under ~18; a usable photo is much higher.
 * Brightness is mean Rec. 601 luma, 0–255.
 */
const BLOCK_BLUR_VARIANCE = 18;
const WARN_BLUR_VARIANCE = 55;
const BLOCK_BRIGHTNESS = 32;
const WARN_BRIGHTNESS = 52;
/** Luma above this counts as clipped highlight; a large share of them hints at glare on labels. */
const GLARE_LUMA = 245;
export const WARN_GLARE_PERCENT = 18;

export function analyzeFrame(frame: Frame): QualityReport {
  const { data, width, height } = frame;
  if (width < 3 || height < 3 || data.length < width * height * 4) {
    return {
      blocked: true,
      reason: "both",
      blurScore: 0,
      brightness: 0,
      glare: 0,
      clientQualityWarning: null,
    };
  }

  const gray = new Float32Array(width * height);
  let lumaSum = 0;
  let clipped = 0;
  for (let pixel = 0, index = 0; pixel < gray.length; pixel += 1, index += 4) {
    const luma = 0.299 * data[index] + 0.587 * data[index + 1] + 0.114 * data[index + 2];
    gray[pixel] = luma;
    lumaSum += luma;
    if (luma > GLARE_LUMA) clipped += 1;
  }
  const brightness = lumaSum / gray.length;
  const glare = Math.round((clipped / gray.length) * 100);

  let lapSum = 0;
  let lapSq = 0;
  let count = 0;
  for (let y = 1; y < height - 1; y += 1) {
    const row = y * width;
    for (let x = 1; x < width - 1; x += 1) {
      const center = row + x;
      const lap =
        gray[center - width] +
        gray[center - 1] +
        gray[center + 1] +
        gray[center + width] -
        4 * gray[center];
      lapSum += lap;
      lapSq += lap * lap;
      count += 1;
    }
  }

  const mean = lapSum / count;
  const variance = Math.max(0, lapSq / count - mean * mean);
  const blurScore = Math.round(variance);
  const roundedBrightness = Math.round(brightness);

  const veryBlurry = variance < BLOCK_BLUR_VARIANCE;
  const veryDark = brightness < BLOCK_BRIGHTNESS;

  if (veryBlurry || veryDark) {
    const reason: QualityReason = veryBlurry && veryDark ? "both" : veryBlurry ? "blur" : "dark";
    return {
      blocked: true,
      reason,
      blurScore,
      brightness: roundedBrightness,
      glare,
      clientQualityWarning: null,
    };
  }

  const softBlur = variance < WARN_BLUR_VARIANCE;
  const softDark = brightness < WARN_BRIGHTNESS;
  const notes: string[] = [];
  if (softBlur) notes.push("The photo may be slightly blurry.");
  if (softDark) notes.push("The photo may be a bit dark.");
  if (glare >= WARN_GLARE_PERCENT) notes.push("Part of the photo may be washed out by glare.");

  return {
    blocked: false,
    reason: null,
    blurScore,
    brightness: roundedBrightness,
    glare,
    clientQualityWarning: notes.length > 0 ? notes.join(" ") : null,
  };
}