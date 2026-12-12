export type AnswerOption = "A" | "B" | "C" | "D" | "E";

export type QuestionStatus = "correct" | "wrong" | "blank" | "double";

export interface ExamConfig {
  subject: string;
  className: string;
  examDate: string;
  questionCount: number;
  optionCount: 3 | 4 | 5; // 3 = A-C, 4 = A-D, 5 = A-E
  maxScore: number;
  passingGrade: number;
  answerKey: (AnswerOption | "")[];
}

export interface GridCalibration {
  /** Normalized 0..1 bounding box of the entire answer grid (from Q1's row top to Q10's row bottom, col 1 to col 4) */
  gridX: number;
  gridY: number;
  gridW: number;
  gridH: number;
  /** Horizontal offset from question number to first bubble A, as fraction of a column width */
  bubbleStartOffset: number;
  /** Horizontal spacing between bubble centers, as fraction of a column width */
  optionSpacing: number;
  /** Bubble radius as fraction of image width */
  bubbleRadius: number;
  /** Vertical gap ratio between the top 5-question block and bottom 5-question block */
  blockGapRatio: number;
  /** Fill ratio threshold (0..1) to consider a bubble marked */
  fillThreshold: number;
  /** Automatically detect exact row & bubble positions on each page */
  autoAlignPerPage: boolean;
  /** Normalized crop box for NAMA PESERTA */
  nameBoxX: number;
  nameBoxY: number;
  nameBoxW: number;
  nameBoxH: number;
}

export interface DetectedQuestion {
  questionNumber: number;
  detected: AnswerOption | "GANDA" | "KOSONG";
  manualOverride?: AnswerOption | "KOSONG";
  scores: Record<string, number>;
  status: QuestionStatus;
}

export interface BubbleOverlay {
  questionNumber: number;
  option: AnswerOption;
  cx: number; // pixel x on rendered canvas
  cy: number; // pixel y on rendered canvas
  r: number;  // pixel radius
  score: number;
  isMarked: boolean;
}

export interface StudentResult {
  pageIndex: number;
  studentName: string;
  nameCropDataUrl: string;
  pageImageDataUrl: string;
  questions: DetectedQuestion[];
  bubbles: BubbleOverlay[];
  correctCount: number;
  wrongCount: number;
  blankCount: number;
  doubleCount: number;
  score: number;
}
