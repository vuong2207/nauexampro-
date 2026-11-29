import type { QuestionType } from '../types.ts';

export interface GradableQuestion {
  id: number;
  type: QuestionType;
  correctAnswer: string | string[];
  points: number;
}

export interface GradedQuestionResult {
  questionId: number;
  autoPoints: number;
  needsManualGrading: boolean;
}

export interface ExamGradingSummary {
  autoScore: number;
  maxScore: number;
  score10: number;
  passed: boolean;
  needsManualGrading: boolean;
  results: GradedQuestionResult[];
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function shuffleArray<T>(items: readonly T[], rng: () => number = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

export function gradeQuestion(
  question: GradableQuestion,
  rawAnswer: string | string[] | undefined | null
): GradedQuestionResult {
  if (question.type === 'ESSAY') {
    return {
      questionId: question.id,
      autoPoints: 0,
      needsManualGrading: true,
    };
  }

  if (question.type === 'SINGLE_CHOICE' || question.type === 'TRUE_FALSE') {
    const expected = Array.isArray(question.correctAnswer)
      ? question.correctAnswer[0] ?? ''
      : String(question.correctAnswer ?? '');
    const actual = Array.isArray(rawAnswer) ? rawAnswer[0] ?? '' : String(rawAnswer ?? '');
    const matched = expected !== '' && actual.trim().toLowerCase() === expected.trim().toLowerCase();
    return {
      questionId: question.id,
      autoPoints: matched ? round2(question.points) : 0,
      needsManualGrading: false,
    };
  }

  // MULTI_CHOICE with partial credit: (correctSelected - wrongSelected) / totalCorrect, clamped [0, 1]
  const expectedList = Array.isArray(question.correctAnswer)
    ? question.correctAnswer.map((s) => String(s).trim())
    : String(question.correctAnswer ?? '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

  const expectedSet = new Set(expectedList);
  if (expectedSet.size === 0) {
    return { questionId: question.id, autoPoints: 0, needsManualGrading: false };
  }

  const selectedList = Array.isArray(rawAnswer)
    ? rawAnswer.map((s) => String(s).trim()).filter(Boolean)
    : typeof rawAnswer === 'string' && rawAnswer.trim() !== ''
      ? rawAnswer
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

  const uniqueSelected = new Set(selectedList);
  let correctSelected = 0;
  let wrongSelected = 0;

  for (const choice of uniqueSelected) {
    if (expectedSet.has(choice)) {
      correctSelected += 1;
    } else {
      wrongSelected += 1;
    }
  }

  const ratio = Math.max(0, Math.min(1, (correctSelected - wrongSelected) / expectedSet.size));
  return {
    questionId: question.id,
    autoPoints: round2(question.points * ratio),
    needsManualGrading: false,
  };
}

export function gradeExamSubmission(
  questions: GradableQuestion[],
  answersByQuestionId: Record<number, string | string[]>,
  passScore10: number
): ExamGradingSummary {
  let autoScore = 0;
  let maxScore = 0;
  let needsManualGrading = false;
  const results: GradedQuestionResult[] = [];

  for (const q of questions) {
    maxScore += q.points;
    const res = gradeQuestion(q, answersByQuestionId[q.id]);
    autoScore += res.autoPoints;
    if (res.needsManualGrading) {
      needsManualGrading = true;
    }
    results.push(res);
  }

  autoScore = round2(autoScore);
  maxScore = round2(maxScore);
  const score10 = maxScore > 0 ? round2((autoScore / maxScore) * 10) : 0;
  const passed = !needsManualGrading && score10 >= passScore10;

  return {
    autoScore,
    maxScore,
    score10,
    passed,
    needsManualGrading,
    results,
  };
}

export function evaluateViolationThreshold(
  currentCount: number,
  maxViolations: number
): { exceeded: boolean; remaining: number } {
  const safeMax = Math.max(1, maxViolations);
  const remaining = Math.max(0, safeMax - currentCount);
  return {
    exceeded: currentCount >= safeMax,
    remaining,
  };
}

export function computeScoreDistribution(scores10: number[]): { label: string; count: number }[] {
  const buckets = [
    { label: '0 – 2', min: 0, max: 2, count: 0 },
    { label: '2 – 4', min: 2, max: 4, count: 0 },
    { label: '4 – 5', min: 4, max: 5, count: 0 },
    { label: '5 – 6.5', min: 5, max: 6.5, count: 0 },
    { label: '6.5 – 8', min: 6.5, max: 8, count: 0 },
    { label: '8 – 9', min: 8, max: 9, count: 0 },
    { label: '9 – 10', min: 9, max: 10.01, count: 0 },
  ];

  for (const score of scores10) {
    const clamped = Math.max(0, Math.min(10, score));
    const bucket = buckets.find((b) => clamped >= b.min && clamped < b.max);
    if (bucket) {
      bucket.count += 1;
    }
  }

  return buckets.map(({ label, count }) => ({ label, count }));
}

export function formatDurationSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hrs > 0) {
    return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(mins)}:${pad(secs)}`;
}
