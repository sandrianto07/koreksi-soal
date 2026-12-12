import {
  AnswerOption,
  BubbleOverlay,
  DetectedQuestion,
  ExamConfig,
  GridCalibration,
  QuestionStatus,
  StudentResult,
} from "@/types/ljk";

export const OPTIONS_ALL: AnswerOption[] = ["A", "B", "C", "D", "E"];

export const DEFAULT_CALIBRATION: GridCalibration = {
  gridX: 0.115,
  gridY: 0.495,
  gridW: 0.78,
  gridH: 0.185,
  bubbleStartOffset: 0.18,
  optionSpacing: 0.145,
  bubbleRadius: 0.0105,
  blockGapRatio: 0.85,
  fillThreshold: 0.38,
  nameBoxX: 0.075,
  nameBoxY: 0.255,
  nameBoxW: 0.44,
  nameBoxH: 0.075,
};

/**
 * Converts ImageData to a fast grayscale Uint8Array (0 = black, 255 = white).
 */
function toGrayscale(imageData: ImageData): Uint8Array {
  const { data, width, height } = imageData;
  const gray = new Uint8Array(width * height);
  for (let i = 0, j = 0; i < data.length; i += 4, j++) {
    // Perceived luminance
    gray[j] = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8;
  }
  return gray;
}

/**
 * Computes an adaptive binary threshold using a simple Otsu-like histogram split
 * over the central region of the scanned page.
 */
function computeThreshold(gray: Uint8Array, width: number, height: number): number {
  const hist = new Uint32Array(256);
  const startY = Math.floor(height * 0.1);
  const endY = Math.floor(height * 0.9);
  const startX = Math.floor(width * 0.1);
  const endX = Math.floor(width * 0.9);

  let total = 0;
  for (let y = startY; y < endY; y += 2) {
    const rowOffset = y * width;
    for (let x = startX; x < endX; x += 2) {
      hist[gray[rowOffset + x]]++;
      total++;
    }
  }

  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];

  let sumB = 0;
  let wB = 0;
  let maxVar = 0;
  let threshold = 165;

  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const betweenVar = wB * wF * (mB - mF) * (mB - mF);
    if (betweenVar > maxVar) {
      maxVar = betweenVar;
      threshold = t;
    }
  }

  // Clamp so clean white scans don't drift too high or too low
  return Math.max(115, Math.min(205, threshold));
}

/**
 * Attempts to auto-detect the LJK outer table borders and the "HITAMKAN..." answer section
 * horizontal divider lines anywhere on the scanned page (supports A5 LJK on A4/Legal/Letter).
 */
export function autoDetectGrid(
  imageData: ImageData,
  baseCalibration: GridCalibration = DEFAULT_CALIBRATION
): { calibration: GridCalibration; detected: boolean } {
  const { width, height } = imageData;
  const gray = toGrayscale(imageData);
  const thresh = computeThreshold(gray, width, height);

  // Step 1: Find the LJK table's left and right outer vertical borders anywhere on the page
  const vProj = new Float32Array(width);
  const yStartV = Math.floor(height * 0.08);
  const yEndV = Math.floor(height * 0.85);
  const spanYV = Math.max(1, yEndV - yStartV);

  for (let x = 0; x < width; x++) {
    let dark = 0;
    for (let y = yStartV; y < yEndV; y++) {
      if (gray[y * width + x] < thresh) dark++;
    }
    vProj[x] = dark / spanYV;
  }

  // Find leftmost and rightmost strong vertical border lines
  let tableLeft = -1;
  for (let x = Math.floor(width * 0.01); x < Math.floor(width * 0.55); x++) {
    if (vProj[x] > 0.28) {
      tableLeft = x / width;
      break;
    }
  }

  let tableRight = -1;
  for (let x = Math.floor(width * 0.99); x > Math.floor(width * 0.35); x--) {
    if (vProj[x] > 0.28) {
      tableRight = x / width;
      break;
    }
  }

  if (tableLeft < 0 || tableRight <= tableLeft + 0.25) {
    return { detected: false, calibration: baseCalibration };
  }

  const tableW = tableRight - tableLeft;

  // Step 2: Horizontal projection strictly inside the detected table width
  const xMin = Math.floor((tableLeft + tableW * 0.1) * width);
  const xMax = Math.floor((tableRight - tableW * 0.1) * width);
  const spanX = Math.max(1, xMax - xMin);
  const hProj = new Float32Array(height);

  for (let y = 0; y < height; y++) {
    const rowOffset = y * width;
    let dark = 0;
    for (let x = xMin; x < xMax; x++) {
      if (gray[rowOffset + x] < thresh) dark++;
    }
    hProj[y] = dark / spanX;
  }

  // Find strong horizontal divider lines (> 45% dark across table width)
  const hLines: number[] = [];
  for (let y = Math.floor(height * 0.05); y < Math.floor(height * 0.95); y++) {
    if (hProj[y] > 0.45) {
      const ny = y / height;
      if (hLines.length === 0 || ny - hLines[hLines.length - 1] > 0.03) {
        hLines.push(ny);
      }
    }
  }

  // Look for a pair of horizontal lines whose vertical span matches the answer section (~12% - 35% of tableW*1.4)
  const expectedMinH = tableW * 0.16;
  const expectedMaxH = tableW * 0.42;
  let secTop = -1;
  let secBottom = -1;

  for (let i = 0; i < hLines.length - 1; i++) {
    for (let j = i + 1; j < hLines.length; j++) {
      const gap = hLines[j] - hLines[i];
      if (gap >= expectedMinH && gap <= expectedMaxH && hLines[i] > tableW * 0.35) {
        secTop = hLines[i];
        secBottom = hLines[j];
        break;
      }
    }
    if (secTop > 0) break;
  }

  if (secTop > 0 && secBottom > secTop) {
    const secH = secBottom - secTop;
    return {
      detected: true,
      calibration: {
        ...baseCalibration,
        gridX: Number((tableLeft + tableW * 0.055).toFixed(4)),
        gridW: Number((tableW * 0.89).toFixed(4)),
        gridY: Number((secTop + secH * 0.19).toFixed(4)),
        gridH: Number((secH * 0.765).toFixed(4)),
        bubbleRadius: Number((tableW * 0.012).toFixed(4)),
        nameBoxX: Number((tableLeft + tableW * 0.01).toFixed(4)),
        nameBoxY: Number(Math.max(0.01, secTop - secH * 0.74).toFixed(4)),
        nameBoxW: Number((tableW * 0.5).toFixed(4)),
        nameBoxH: Number((secH * 0.3).toFixed(4)),
      },
    };
  }

  return { detected: false, calibration: baseCalibration };
}

/**
 * Computes the question number (1..40) for a given column (0..3), block (0=top, 1=bottom), and row (0..4)
 * matching the MTs Bojonegoro 6 LJK layout:
 * Col 0: 1-5, 6-10
 * Col 1: 11-15, 16-20
 * Col 2: 21-25, 26-30
 * Col 3: 31-35, 36-40
 */
function getQuestionNumber(col: number, block: number, row: number): number {
  return col * 10 + block * 5 + row + 1;
}

/**
 * Measures the weighted fill ratio (0..1) inside a circular bubble.
 */
function measureBubbleFill(
  gray: Uint8Array,
  width: number,
  height: number,
  cx: number,
  cy: number,
  r: number,
  thresh: number
): number {
  const x0 = Math.max(0, Math.floor(cx - r));
  const x1 = Math.min(width - 1, Math.ceil(cx + r));
  const y0 = Math.max(0, Math.floor(cy - r));
  const y1 = Math.min(height - 1, Math.ceil(cy + r));

  const rSq = r * r;
  let weightedDark = 0;
  let totalWeight = 0;

  for (let y = y0; y <= y1; y++) {
    const dy = y - cy;
    const rowOffset = y * width;
    for (let x = x0; x <= x1; x++) {
      const dx = x - cx;
      const distSq = dx * dx + dy * dy;
      if (distSq <= rSq) {
        // Center pixels carry higher weight than outer ring (which includes circle border)
        const weight = distSq <= rSq * 0.45 ? 1.0 : 0.45;
        totalWeight += weight;
        if (gray[rowOffset + x] < thresh) {
          weightedDark += weight;
        }
      }
    }
  }

  return totalWeight > 0 ? weightedDark / totalWeight : 0;
}

/**
 * Evaluates a single rendered LJK canvas against the ExamConfig and GridCalibration.
 */
export function evaluateSheet(
  canvas: HTMLCanvasElement,
  pageIndex: number,
  config: ExamConfig,
  calibration: GridCalibration
): StudentResult {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    throw new Error("Canvas 2D context unavailable");
  }

  const { width, height } = canvas;
  const imageData = ctx.getImageData(0, 0, width, height);
  const gray = toGrayscale(imageData);
  const thresh = computeThreshold(gray, width, height);

  const options = OPTIONS_ALL.slice(0, config.optionCount);
  const gridLeft = calibration.gridX * width;
  const gridTop = calibration.gridY * height;
  const gridWidth = calibration.gridW * width;
  const gridHeight = calibration.gridH * height;

  const colWidth = gridWidth / 4;
  const rowHeight = gridHeight / (10 + calibration.blockGapRatio);
  const bubbleR = Math.max(4, calibration.bubbleRadius * width);

  const bubbles: BubbleOverlay[] = [];
  const questionMap = new Map<number, DetectedQuestion>();

  for (let col = 0; col < 4; col++) {
    const colLeft = gridLeft + col * colWidth;

    for (let block = 0; block < 2; block++) {
      for (let row = 0; row < 5; row++) {
        const qNum = getQuestionNumber(col, block, row);
        if (qNum > config.questionCount) continue;

        const rowOffset = block === 0 ? row + 0.5 : 5 + calibration.blockGapRatio + row + 0.5;
        const cy = gridTop + rowOffset * rowHeight;

        const scores: Record<string, number> = {};
        const markedOptions: AnswerOption[] = [];

        for (let optIdx = 0; optIdx < options.length; optIdx++) {
          const opt = options[optIdx];
          const cx =
            colLeft +
            colWidth * (calibration.bubbleStartOffset + optIdx * calibration.optionSpacing);

          const score = measureBubbleFill(gray, width, height, cx, cy, bubbleR, thresh);
          scores[opt] = score;
          const isMarked = score >= calibration.fillThreshold;
          if (isMarked) {
            markedOptions.push(opt);
          }

          bubbles.push({
            questionNumber: qNum,
            option: opt,
            cx,
            cy,
            r: bubbleR,
            score,
            isMarked,
          });
        }

        let detected: AnswerOption | "GANDA" | "KOSONG" = "KOSONG";
        if (markedOptions.length === 1) {
          detected = markedOptions[0];
        } else if (markedOptions.length > 1) {
          detected = "GANDA";
        }

        const key = config.answerKey[qNum - 1] || "";
        const status = computeQuestionStatus(detected, key);

        questionMap.set(qNum, {
          questionNumber: qNum,
          detected,
          scores,
          status,
        });
      }
    }
  }

  // Sort questions 1..N
  const questions: DetectedQuestion[] = [];
  for (let q = 1; q <= config.questionCount; q++) {
    const existing = questionMap.get(q);
    if (existing) {
      questions.push(existing);
    } else {
      questions.push({
        questionNumber: q,
        detected: "KOSONG",
        scores: {},
        status: "blank",
      });
    }
  }

  // Crop NAMA PESERTA region
  const nameCropDataUrl = cropRegionDataUrl(
    canvas,
    calibration.nameBoxX,
    calibration.nameBoxY,
    calibration.nameBoxW,
    calibration.nameBoxH
  );

  // Full page thumbnail/preview data URL (JPEG for memory efficiency)
  const pageImageDataUrl = canvas.toDataURL("image/jpeg", 0.82);

  return recalculateStudentResult(
    {
      pageIndex,
      studentName: "",
      nameCropDataUrl,
      pageImageDataUrl,
      questions,
      bubbles,
      correctCount: 0,
      wrongCount: 0,
      blankCount: 0,
      doubleCount: 0,
      score: 0,
    },
    config
  );
}

export function computeQuestionStatus(
  answer: AnswerOption | "GANDA" | "KOSONG",
  key: AnswerOption | ""
): QuestionStatus {
  if (answer === "KOSONG") return "blank";
  if (answer === "GANDA") return "double";
  if (!key) return "wrong";
  return answer === key ? "correct" : "wrong";
}

export function recalculateStudentResult(
  student: StudentResult,
  config: ExamConfig
): StudentResult {
  let correctCount = 0;
  let wrongCount = 0;
  let blankCount = 0;
  let doubleCount = 0;

  const updatedQuestions = student.questions.map((q) => {
    const effectiveAnswer = q.manualOverride ?? q.detected;
    const key = config.answerKey[q.questionNumber - 1] || "";
    const status = computeQuestionStatus(effectiveAnswer, key);

    if (status === "correct") correctCount++;
    else if (status === "wrong") wrongCount++;
    else if (status === "blank") blankCount++;
    else if (status === "double") doubleCount++;

    return { ...q, status };
  });

  const score =
    config.questionCount > 0
      ? Number(((correctCount / config.questionCount) * config.maxScore).toFixed(2))
      : 0;

  return {
    ...student,
    questions: updatedQuestions,
    correctCount,
    wrongCount,
    blankCount,
    doubleCount,
    score,
  };
}

function cropRegionDataUrl(
  sourceCanvas: HTMLCanvasElement,
  nx: number,
  ny: number,
  nw: number,
  nh: number
): string {
  const sx = Math.max(0, Math.floor(nx * sourceCanvas.width));
  const sy = Math.max(0, Math.floor(ny * sourceCanvas.height));
  const sw = Math.max(10, Math.min(sourceCanvas.width - sx, Math.floor(nw * sourceCanvas.width)));
  const sh = Math.max(10, Math.min(sourceCanvas.height - sy, Math.floor(nh * sourceCanvas.height)));

  const cropCanvas = document.createElement("canvas");
  // Scale down slightly for fast rendering & compact PDF embedding
  const targetW = Math.min(360, sw);
  const targetH = Math.round((targetW / sw) * sh);
  cropCanvas.width = targetW;
  cropCanvas.height = targetH;

  const ctx = cropCanvas.getContext("2d");
  if (!ctx) return "";
  ctx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, targetW, targetH);
  return cropCanvas.toDataURL("image/jpeg", 0.85);
}
