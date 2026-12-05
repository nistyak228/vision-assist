import { analyzeFrame, type QualityReport } from "@/lib/quality";

const UPLOAD_MAX_WIDTH = 1280;
const ANALYSIS_WIDTH = 320;
const MAX_DATA_URL_LENGTH = 1_800_000;

export type CapturedFrame = {
  image: string;
  quality: QualityReport;
};

export function captureFrame(video: HTMLVideoElement): CapturedFrame {
  const srcWidth = video.videoWidth;
  const srcHeight = video.videoHeight;
  if (srcWidth < 2 || srcHeight < 2) {
    throw new Error("camera-not-ready");
  }

  const uploadScale = Math.min(1, UPLOAD_MAX_WIDTH / srcWidth);
  const uploadWidth = Math.max(2, Math.round(srcWidth * uploadScale));
  const uploadHeight = Math.max(2, Math.round(srcHeight * uploadScale));

  const uploadCanvas = document.createElement("canvas");
  uploadCanvas.width = uploadWidth;
  uploadCanvas.height = uploadHeight;
  const uploadContext = uploadCanvas.getContext("2d");
  if (!uploadContext) throw new Error("canvas-unavailable");
  uploadContext.drawImage(video, 0, 0, uploadWidth, uploadHeight);

  const analysisWidth = Math.min(ANALYSIS_WIDTH, uploadWidth);
  const analysisHeight = Math.max(2, Math.round((uploadHeight / uploadWidth) * analysisWidth));
  const analysisCanvas = document.createElement("canvas");
  analysisCanvas.width = analysisWidth;
  analysisCanvas.height = analysisHeight;
  const analysisContext = analysisCanvas.getContext("2d", { willReadFrequently: true });
  if (!analysisContext) throw new Error("canvas-unavailable");
  analysisContext.drawImage(uploadCanvas, 0, 0, analysisWidth, analysisHeight);
  const pixels = analysisContext.getImageData(0, 0, analysisWidth, analysisHeight);
  const quality = analyzeFrame(pixels);

  let jpegQuality = 0.72;
  let image = uploadCanvas.toDataURL("image/jpeg", jpegQuality);
  while (image.length > MAX_DATA_URL_LENGTH && jpegQuality > 0.4) {
    jpegQuality = Math.round((jpegQuality - 0.12) * 100) / 100;
    image = uploadCanvas.toDataURL("image/jpeg", jpegQuality);
  }

  return { image, quality };
}
