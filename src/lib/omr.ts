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
  fillThreshold: 0.42,
  autoAlignPerPage: true,
  nameBoxX: 0.075,
  nameBoxY: 0.255,
  nameBoxW: 0.44,
  nameBoxH: 0.075,
};

interface DetectedSheetGeometry {
  rowYs: number[]; // 10 pixel Y centers
  colOptionXs: number[][]; // 4 columns x optionCount pixel X centers
  bubbleR: number;
  nameBox?: { x: number; y: number; w: number; h: number };
  gridBox?: { x: number; y: number; w: number; h: number };
}

function toGrayscale(imageData: ImageData): Uint8Array {
  const { data, width, height } = imageData;
  const gray = new Uint8Array(width * height);
  for (let i = 0, j = 0; i < data.length; i += 4, j++) {
    gray[j] = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8;
  }
  return gray;
}

function computeThreshold(gray: Uint8Array, width: number, height: number): number {
  const hist = new Uint32Array(256);
  const startY = Math.floor(height * 0.08);
  const endY = Math.floor(height * 0.92);
  const startX = Math.floor(width * 0.08);
  const endX = Math.floor(width * 0.92);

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

  return Math.max(115, Math.min(205, threshold));
}

function smooth1D(arr: Float32Array, radius: number): Float32Array {
  const out = new Float32Array(arr.length);
  for (let i = 0; i < arr.length; i++) {
    let sum = 0;
    let cnt = 0;
    const a = Math.max(0, i - radius);
    const b = Math.min(arr.length - 1, i + radius);
    for (let k = a; k <= b; k++) {
      sum += arr[k];
      cnt++;
    }
    out[i] = sum / cnt;
  }
  return out;
}

function clampNum(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Fast projection-variance deskew (works up to +/- 6 degrees on any paper size/position).
 * Straightens the page BEFORE table/line detection so tilted scans never miss horizontal lines.
 */
function autoDeskewCanvas(
  canvas: HTMLCanvasElement,
  gray: Uint8Array,
  thresh: number
): HTMLCanvasElement {
  const { width, height } = canvas;

  // Collect a subsampled set of dark pixels from the central 80% of the page
  const ptsX: number[] = [];
  const ptsY: number[] = [];
  const x0 = Math.floor(width * 0.1);
  const x1 = Math.floor(width * 0.9);
  const y0 = Math.floor(height * 0.08);
  const y1 = Math.floor(height * 0.92);
  const cx = width * 0.5;
  const cy = height * 0.5;

  for (let y = y0; y < y1; y += 3) {
    const rowOffset = y * width;
    for (let x = x0; x < x1; x += 3) {
      if (gray[rowOffset + x] < thresh) {
        ptsX.push(x - cx);
        ptsY.push(y - cy);
      }
    }
  }

  if (ptsX.length < 200) return canvas;

  const diag = Math.ceil(Math.hypot(width, height));
  const halfDiag = Math.floor(diag / 2);
  const bins = new Int32Array(diag + 2);

  const scoreAngle = (deg: number): number => {
    const rad = (deg * Math.PI) / 180;
    const cosA = Math.cos(rad);
    const sinA = Math.sin(rad);
    bins.fill(0);

    for (let i = 0; i < ptsX.length; i++) {
      const yr = Math.round(ptsY[i] * cosA - ptsX[i] * sinA) + halfDiag;
      if (yr >= 0 && yr < bins.length) {
        bins[yr]++;
      }
    }

    let energy = 0;
    for (let k = 0; k < bins.length; k++) {
      const v = bins[k];
      if (v > 0) energy += v * v;
    }
    return energy;
  };

  // Coarse search -6..+6 deg
  let bestDeg = 0;
  let bestEnergy = -1;
  for (let d = -6.0; d <= 6.01; d += 0.5) {
    const e = scoreAngle(d);
    if (e > bestEnergy) {
      bestEnergy = e;
      bestDeg = d;
    }
  }

  // Fine search around bestDeg
  let fineDeg = bestDeg;
  for (let d = bestDeg - 0.6; d <= bestDeg + 0.61; d += 0.15) {
    const e = scoreAngle(d);
    if (e > bestEnergy) {
      bestEnergy = e;
      fineDeg = d;
    }
  }

  if (Math.abs(fineDeg) < 0.2) {
    return canvas;
  }

  const rad = (fineDeg * Math.PI) / 180;
  const rotated = document.createElement("canvas");
  rotated.width = width;
  rotated.height = height;
  const rCtx = rotated.getContext("2d", { willReadFrequently: true });
  if (!rCtx) return canvas;

  rCtx.fillStyle = "#ffffff";
  rCtx.fillRect(0, 0, width, height);
  rCtx.translate(width / 2, height / 2);
  rCtx.rotate(-rad);
  rCtx.drawImage(canvas, -width / 2, -height / 2);
  return rotated;
}

function findTableAndAnswerBox(
  gray: Uint8Array,
  width: number,
  height: number,
  thresh: number
) {
  // 1. Find full-width horizontal lines across the middle band (0.18..0.68).
  // Check a 3px vertical band (y-1..y+1) so even a slightly tilted 1px line scores high.
  const xMidStart = Math.floor(width * 0.18);
  const xMidEnd = Math.floor(width * 0.68);
  const spanMidX = Math.max(1, xMidEnd - xMidStart);
  const hProj = new Float32Array(height);

  for (let y = 1; y < height - 1; y++) {
    const r0 = (y - 1) * width;
    const r1 = y * width;
    const r2 = (y + 1) * width;
    let dark = 0;
    for (let x = xMidStart; x < xMidEnd; x++) {
      if (gray[r0 + x] < thresh || gray[r1 + x] < thresh || gray[r2 + x] < thresh) {
        dark++;
      }
    }
    hProj[y] = dark / spanMidX;
  }

  const collectHLines = (minRatio: number) => {
    const lines: number[] = [];
    for (let y = Math.floor(height * 0.04); y < Math.floor(height * 0.96); y++) {
      if (hProj[y] > minRatio) {
        const ny = y / height;
        if (lines.length === 0 || ny - lines[lines.length - 1] > 0.03) {
          lines.push(ny);
        }
      }
    }
    return lines;
  };

  let hLines = collectHLines(0.48);
  if (hLines.length < 2) {
    hLines = collectHLines(0.36);
  }

  // Helper to trace both secTop and secBottom leftward/rightward without drifting Y.
  // Checking both lines simultaneously prevents stopping early on a local print break.
  const traceBoxBounds = (topNorm: number, bottomNorm: number) => {
    const topPx = Math.round(topNorm * height);
    const botPx = Math.round(bottomNorm * height);

    const hasLineAtX = (x: number): boolean => {
      for (let dy = -5; dy <= 5; dy++) {
        const yt = topPx + dy;
        if (yt >= 0 && yt < height && gray[yt * width + x] < thresh) return true;
        const yb = botPx + dy;
        if (yb >= 0 && yb < height && gray[yb * width + x] < thresh) return true;
      }
      return false;
    };

    // Start from a solid middle point where both lines are present
    let seedX = Math.floor(width * 0.42);
    for (let x = xMidStart; x < xMidEnd - 10; x++) {
      if (hasLineAtX(x) && hasLineAtX(x + 5) && hasLineAtX(x + 10)) {
        seedX = x + 5;
        break;
      }
    }

    const maxGapPx = Math.max(16, Math.round(width * 0.015));

    let leftPx = seedX;
    let gapCount = 0;
    for (let x = seedX; x >= 0; x--) {
      if (hasLineAtX(x)) {
        leftPx = x;
        gapCount = 0;
      } else {
        gapCount++;
        if (gapCount >= maxGapPx) break;
      }
    }

    let rightPx = seedX;
    gapCount = 0;
    for (let x = seedX; x < width; x++) {
      if (hasLineAtX(x)) {
        rightPx = x;
        gapCount = 0;
      } else {
        gapCount++;
        if (gapCount >= maxGapPx) break;
      }
    }

    return {
      tableLeft: leftPx / width,
      tableRight: rightPx / width,
      tableW: (rightPx - leftPx) / width,
    };
  };

  // Score each consecutive line pair to pick the real Answer Box (not the Essay box!)
  // The Answer Box has 3 clean vertical white-space gaps at ~26%, ~50%, ~75% of its width.
  let bestPair: {
    secTop: number;
    secBottom: number;
    tableLeft: number;
    tableRight: number;
    tableW: number;
    score: number;
  } | null = null;

  for (let i = 0; i < hLines.length - 1; i++) {
    const top = hLines[i];
    const bottom = hLines[i + 1];
    const gap = bottom - top;
    if (top < 0.22 || gap < 0.14 || gap > 0.45) continue;

    const bounds = traceBoxBounds(top, bottom);
    if (bounds.tableW < 0.25) continue;

    // Measure vertical white-space purity at the 3 inter-column gaps inside [top+20%..bottom-5%]
    const yA = Math.floor((top + gap * 0.22) * height);
    const yB = Math.floor((bottom - gap * 0.05) * height);
    const spanY = Math.max(1, yB - yA);

    let gapCleanliness = 0;
    for (const frac of [0.26, 0.5, 0.74]) {
      const gxCenter = Math.round((bounds.tableLeft + bounds.tableW * frac) * width);
      let minStripDark = 1;
      for (let ox = -6; ox <= 6; ox += 2) {
        const gx = clampNum(gxCenter + ox, 0, width - 1);
        let dark = 0;
        for (let y = yA; y < yB; y += 2) {
          if (gray[y * width + gx] < thresh) dark++;
        }
        const ratio = dark / (spanY / 2);
        if (ratio < minStripDark) minStripDark = ratio;
      }
      // Clean white gap (minStripDark ~ 0) adds +1; essay handwriting (~0.25) adds much less
      gapCleanliness += 1 - minStripDark * 3;
    }

    if (!bestPair || gapCleanliness > bestPair.score) {
      bestPair = {
        secTop: top,
        secBottom: bottom,
        ...bounds,
        score: gapCleanliness,
      };
    }
  }

  if (!bestPair) return null;

  return {
    tableLeft: bestPair.tableLeft,
    tableRight: bestPair.tableRight,
    tableW: bestPair.tableW,
    secTop: bestPair.secTop,
    secBottom: bestPair.secBottom,
    secH: bestPair.secBottom - bestPair.secTop,
  };
}

/**
 * Matches the 5 + gap + 5 question row template inside the answer box,
 * ignoring the top border and "HITAMKAN PADA SALAH SATU..." title bar.
 */
function findTenQuestionRows(
  rowProf: Float32Array,
  yStart: number,
  yEnd: number
): { rowYs: number[]; rowStep: number } {
  const boxH = yEnd - yStart;
  const minStep = Math.max(8, boxH * 0.055);
  const maxStep = Math.max(12, boxH * 0.095);

  let bestScore = -Infinity;
  let bestY0 = yStart + boxH * 0.08;
  let bestStep = boxH * 0.075;
  let bestGap = bestStep * 1.7;

  const sampleProf = (y: number) => {
    const yi = Math.round(y);
    if (yi < 0 || yi >= rowProf.length) return 0;
    return rowProf[yi];
  };

  for (let step = minStep; step <= maxStep; step += 0.75) {
    for (let gapMult = 1.45; gapMult <= 2.35; gapMult += 0.1) {
      const gap = step * gapMult;
      const totalSpan = 8 * step + gap;
      if (totalSpan >= boxH * 0.96) continue;

      const maxY0 = yEnd - totalSpan - 2;
      for (let y0 = yStart; y0 <= maxY0; y0 += 1) {
        let posSum = 0;
        let valleySum = 0;

        // 5 rows in block 1
        for (let r = 0; r < 5; r++) {
          const ry = y0 + r * step;
          posSum += sampleProf(ry);
          if (r < 4) valleySum += sampleProf(ry + step * 0.5);
        }

        // Gap between row 5 and row 6
        const row5Y = y0 + 4 * step;
        valleySum += sampleProf(row5Y + gap * 0.5);

        // 5 rows in block 2
        const block2Start = row5Y + gap;
        for (let r = 0; r < 5; r++) {
          const ry = block2Start + r * step;
          posSum += sampleProf(ry);
          if (r < 4) valleySum += sampleProf(ry + step * 0.5);
        }

        // Reward strong peaks at the 10 rows and clean white valleys between them
        const score = posSum - 0.65 * valleySum;
        if (score > bestScore) {
          bestScore = score;
          bestY0 = y0;
          bestStep = step;
          bestGap = gap;
        }
      }
    }
  }

  const rowYs: number[] = [];
  for (let r = 0; r < 5; r++) rowYs.push(Math.round(bestY0 + r * bestStep));
  const block2Start = bestY0 + 4 * bestStep + bestGap;
  for (let r = 0; r < 5; r++) rowYs.push(Math.round(block2Start + r * bestStep));

  return { rowYs, rowStep: bestStep };
}

/**
 * Splits the answer grid horizontally into 4 column clusters by finding the 3 widest
 * white-space valleys between the 4 columns, then finds [A, B, C, D] inside each cluster.
 */
function findFourColumnBubbles(
  gray: Uint8Array,
  width: number,
  height: number,
  thresh: number,
  xLeftPx: number,
  xRightPx: number,
  rowYs: number[],
  bubbleR: number,
  optionCount: number
): number[][] {
  const spanW = Math.max(1, Math.round(xRightPx - xLeftPx));
  const fullProf = new Float32Array(spanW);
  const bandHalfH = Math.max(3, Math.round(bubbleR * 0.85));

  for (let i = 0; i < spanW; i++) {
    const x = Math.round(xLeftPx + i);
    let dark = 0;
    let total = 0;
    for (const ry of rowYs) {
      const y0 = Math.max(0, ry - bandHalfH);
      const y1 = Math.min(height - 1, ry + bandHalfH);
      for (let y = y0; y <= y1; y++) {
        total++;
        if (gray[y * width + x] < thresh) dark++;
      }
    }
    fullProf[i] = total > 0 ? dark / total : 0;
  }

  const smoothed = smooth1D(fullProf, Math.max(2, Math.round(bubbleR * 0.35)));

  // Find the 3 inter-column split points around 25%, 50%, 75% of spanW
  const splitXs: number[] = [0];
  for (const frac of [0.25, 0.5, 0.75]) {
    const searchStart = Math.floor(spanW * (frac - 0.08));
    const searchEnd = Math.ceil(spanW * (frac + 0.08));
    let minVal = Infinity;
    let minIdx = Math.floor(spanW * frac);
    for (let i = searchStart; i <= searchEnd; i++) {
      if (smoothed[i] < minVal) {
        minVal = smoothed[i];
        minIdx = i;
      }
    }
    splitXs.push(minIdx);
  }
  splitXs.push(spanW - 1);

  const colCandidates: { cStart: number; cEnd: number; x0: number; dx: number }[] = [];
  const sampleCol = (idx: number) => {
    const k = Math.round(idx);
    if (k < 0 || k >= smoothed.length) return 0;
    return smoothed[k];
  };

  const findBestInCol = (
    cStart: number,
    cEnd: number,
    minDx: number,
    maxDx: number
  ): { x0: number; dx: number } => {
    const cW = cEnd - cStart;
    const minX0 = cStart + cW * 0.14;
    const maxX0 = cEnd - (optionCount - 1) * minDx;

    let bestScore = -Infinity;
    let bestX0 = cStart + cW * 0.25;
    let bestDx = (minDx + maxDx) * 0.5;

    for (let dx = minDx; dx <= maxDx; dx += 0.5) {
      for (let x0 = minX0; x0 <= maxX0; x0 += 1) {
        const lastX = x0 + (optionCount - 1) * dx;
        if (lastX >= cEnd - 2) continue;

        let peakSum = 0;
        for (let k = 0; k < optionCount; k++) {
          peakSum += sampleCol(x0 + k * dx);
        }

        let valleySum = 0;
        for (let k = 0; k < optionCount - 1; k++) {
          valleySum += sampleCol(x0 + (k + 0.5) * dx);
        }

        const afterLast = sampleCol(x0 + optionCount * dx);
        const beforeFirst = sampleCol(x0 - dx * 0.55);

        const score = peakSum - 0.55 * valleySum - 0.9 * afterLast - 0.25 * beforeFirst;
        if (score > bestScore) {
          bestScore = score;
          bestX0 = x0;
          bestDx = dx;
        }
      }
    }

    return { x0: bestX0, dx: bestDx };
  };

  for (let col = 0; col < 4; col++) {
    const cStart = splitXs[col];
    const cEnd = splitXs[col + 1];
    const cW = cEnd - cStart;
    const minDx = Math.max(8, bubbleR * 2.1);
    const maxDx = Math.min(cW * 0.24, bubbleR * 3.8);
    const best = findBestInCol(cStart, cEnd, minDx, maxDx);
    colCandidates.push({ cStart, cEnd, ...best });
  }

  // Enforce consensus bubble spacing across all 4 columns so no single column drifts
  const sortedDxs = colCandidates.map((c) => c.dx).sort((a, b) => a - b);
  const medianDx = (sortedDxs[1] + sortedDxs[2]) * 0.5;

  const colOptionXs: number[][] = [];
  for (const cand of colCandidates) {
    const refined = findBestInCol(cand.cStart, cand.cEnd, medianDx * 0.92, medianDx * 1.08);
    const optXs: number[] = [];
    for (let k = 0; k < optionCount; k++) {
      optXs.push(xLeftPx + refined.x0 + k * refined.dx);
    }
    colOptionXs.push(optXs);
  }

  return colOptionXs;
}

function detectExactGeometry(
  gray: Uint8Array,
  width: number,
  height: number,
  thresh: number,
  optionCount: number
): DetectedSheetGeometry | null {
  const box = findTableAndAnswerBox(gray, width, height, thresh);
  if (!box) return null;

  const { tableLeft, tableRight, tableW, secTop, secBottom, secH } = box;

  // Skip the top 15% of the answer box ("HITAMKAN PADA SALAH SATU...") and bottom 2%
  const yStart = Math.floor((secTop + secH * 0.15) * height);
  const yEnd = Math.floor((secBottom - secH * 0.02) * height);
  const xStart = Math.floor((tableLeft + tableW * 0.03) * width);
  const xEnd = Math.floor((tableRight - tableW * 0.03) * width);
  const spanX = Math.max(1, xEnd - xStart);

  const rawRowProf = new Float32Array(height);
  for (let y = yStart; y <= yEnd; y++) {
    const rowOffset = y * width;
    let dark = 0;
    for (let x = xStart; x < xEnd; x++) {
      if (gray[rowOffset + x] < thresh) dark++;
    }
    rawRowProf[y] = dark / spanX;
  }

  const rowProf = smooth1D(rawRowProf, Math.max(2, Math.round(height * 0.002)));
  const { rowYs, rowStep } = findTenQuestionRows(rowProf, yStart, yEnd);
  const bubbleR = clampNum(rowStep * 0.34, 4, Math.max(8, tableW * width * 0.018));

  const colOptionXs = findFourColumnBubbles(
    gray,
    width,
    height,
    thresh,
    xStart,
    xEnd,
    rowYs,
    bubbleR,
    optionCount
  );

  return {
    rowYs,
    colOptionXs,
    bubbleR,
    nameBox: {
      x: Number((tableLeft + tableW * 0.01).toFixed(4)),
      y: Number(Math.max(0.01, secTop - secH * 0.74).toFixed(4)),
      w: Number((tableW * 0.5).toFixed(4)),
      h: Number((secH * 0.3).toFixed(4)),
    },
  };
}

export function autoDetectGrid(
  imageData: ImageData,
  baseCalibration: GridCalibration = DEFAULT_CALIBRATION
): { calibration: GridCalibration; detected: boolean } {
  const { width, height } = imageData;
  const gray = toGrayscale(imageData);
  const thresh = computeThreshold(gray, width, height);
  const box = findTableAndAnswerBox(gray, width, height, thresh);

  if (!box) {
    return { detected: false, calibration: baseCalibration };
  }

  const { tableLeft, tableW, secTop, secH } = box;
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

function getQuestionNumber(col: number, block: number, row: number): number {
  return col * 10 + block * 5 + row + 1;
}

/**
 * Measures fill ratio inside the inner 78% of the bubble radius (to avoid the printed
 * circle outline inflating empty bubble scores).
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
  const innerR = Math.max(3, r * 0.78);
  const x0 = Math.max(0, Math.floor(cx - innerR));
  const x1 = Math.min(width - 1, Math.ceil(cx + innerR));
  const y0 = Math.max(0, Math.floor(cy - innerR));
  const y1 = Math.min(height - 1, Math.ceil(cy + innerR));

  const rSq = innerR * innerR;
  let dark = 0;
  let total = 0;

  for (let y = y0; y <= y1; y++) {
    const dy = y - cy;
    const rowOffset = y * width;
    for (let x = x0; x <= x1; x++) {
      const dx = x - cx;
      if (dx * dx + dy * dy <= rSq) {
        total++;
        if (gray[rowOffset + x] < thresh) {
          dark++;
        }
      }
    }
  }

  return total > 0 ? dark / total : 0;
}

export function evaluateSheet(
  rawCanvas: HTMLCanvasElement,
  pageIndex: number,
  config: ExamConfig,
  calibration: GridCalibration
): StudentResult {
  let canvas = rawCanvas;
  let ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas 2D context unavailable");

  let { width, height } = canvas;
  let imageData = ctx.getImageData(0, 0, width, height);
  let gray = toGrayscale(imageData);
  let thresh = computeThreshold(gray, width, height);

  let autoGeo: DetectedSheetGeometry | null = null;

  if (calibration.autoAlignPerPage) {
    const deskewed = autoDeskewCanvas(canvas, gray, thresh);
    if (deskewed !== canvas) {
      canvas = deskewed;
      ctx = canvas.getContext("2d", { willReadFrequently: true })!;
      width = canvas.width;
      height = canvas.height;
      imageData = ctx.getImageData(0, 0, width, height);
      gray = toGrayscale(imageData);
      thresh = computeThreshold(gray, width, height);
    }
    autoGeo = detectExactGeometry(gray, width, height, thresh, config.optionCount);
  }

  const options = OPTIONS_ALL.slice(0, config.optionCount);
  const gridLeft = calibration.gridX * width;
  const gridTop = calibration.gridY * height;
  const gridWidth = calibration.gridW * width;
  const gridHeight = calibration.gridH * height;

  const colWidth = gridWidth / 4;
  const rowHeight = gridHeight / (10 + calibration.blockGapRatio);
  const bubbleR = autoGeo ? autoGeo.bubbleR : Math.max(4, calibration.bubbleRadius * width);

  const rawEntries: {
    qNum: number;
    opt: AnswerOption;
    cx: number;
    cy: number;
    score: number;
  }[] = [];

  for (let col = 0; col < 4; col++) {
    const colLeft = gridLeft + col * colWidth;

    for (let block = 0; block < 2; block++) {
      for (let row = 0; row < 5; row++) {
        const qNum = getQuestionNumber(col, block, row);
        if (qNum > config.questionCount) continue;

        const rowIndex = block * 5 + row;
        const cy = autoGeo
          ? autoGeo.rowYs[rowIndex]
          : gridTop +
            (block === 0 ? row + 0.5 : 5 + calibration.blockGapRatio + row + 0.5) * rowHeight;

        for (let optIdx = 0; optIdx < options.length; optIdx++) {
          const opt = options[optIdx];
          const cx = autoGeo
            ? autoGeo.colOptionXs[col][optIdx]
            : colLeft +
              colWidth * (calibration.bubbleStartOffset + optIdx * calibration.optionSpacing);

          const score = measureBubbleFill(gray, width, height, cx, cy, bubbleR, thresh);
          rawEntries.push({ qNum, opt, cx, cy, score });
        }
      }
    }
  }

  // Adaptive threshold based on empty-bubble baseline (35th percentile)
  const sortedScores = rawEntries.map((e) => e.score).sort((a, b) => a - b);
  const emptyBaseline =
    sortedScores.length > 0 ? sortedScores[Math.floor(sortedScores.length * 0.35)] : 0.16;
  const effectiveThreshold = Math.max(calibration.fillThreshold, emptyBaseline + 0.22);

  const bubbles: BubbleOverlay[] = [];
  const questionScoresMap = new Map<number, Record<string, number>>();
  const questionMarkedMap = new Map<number, AnswerOption[]>();

  for (const entry of rawEntries) {
    const isMarked = entry.score >= effectiveThreshold;
    bubbles.push({
      questionNumber: entry.qNum,
      option: entry.opt,
      cx: entry.cx,
      cy: entry.cy,
      r: bubbleR,
      score: entry.score,
      isMarked,
    });

    if (!questionScoresMap.has(entry.qNum)) {
      questionScoresMap.set(entry.qNum, {});
      questionMarkedMap.set(entry.qNum, []);
    }
    questionScoresMap.get(entry.qNum)![entry.opt] = entry.score;
    if (isMarked) {
      questionMarkedMap.get(entry.qNum)!.push(entry.opt);
    }
  }

  const questions: DetectedQuestion[] = [];
  for (let q = 1; q <= config.questionCount; q++) {
    const scores = questionScoresMap.get(q) ?? {};
    const marked = questionMarkedMap.get(q) ?? [];

    let detected: AnswerOption | "GANDA" | "KOSONG" = "KOSONG";
    if (marked.length === 1) {
      detected = marked[0];
    } else if (marked.length > 1) {
      // Disambiguate a crossed-out (X) answer vs a genuine double-mark
      const sorted = [...marked].sort((a, b) => (scores[b] ?? 0) - (scores[a] ?? 0));
      const topScore = scores[sorted[0]] ?? 0;
      const secondScore = scores[sorted[1]] ?? 0;
      if (secondScore < 0.54 && topScore - secondScore >= 0.24) {
        detected = sorted[0];
      } else {
        detected = "GANDA";
      }
    }

    const key = config.answerKey[q - 1] || "";
    questions.push({
      questionNumber: q,
      detected,
      scores,
      status: computeQuestionStatus(detected, key),
    });
  }

  const nb =
    calibration.autoAlignPerPage && autoGeo?.nameBox
      ? autoGeo.nameBox
      : {
          x: calibration.nameBoxX,
          y: calibration.nameBoxY,
          w: calibration.nameBoxW,
          h: calibration.nameBoxH,
        };

  const nameCropDataUrl = cropRegionDataUrl(canvas, nb.x, nb.y, nb.w, nb.h);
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
  const targetW = Math.min(360, sw);
  const targetH = Math.round((targetW / sw) * sh);
  cropCanvas.width = targetW;
  cropCanvas.height = targetH;

  const ctx = cropCanvas.getContext("2d");
  if (!ctx) return "";
  ctx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, targetW, targetH);
  return cropCanvas.toDataURL("image/jpeg", 0.85);
}
