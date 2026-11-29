import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeScoreDistribution,
  evaluateViolationThreshold,
  formatDurationSeconds,
  gradeExamSubmission,
  gradeQuestion,
  shuffleArray,
} from './examEngine';

test('SINGLE_CHOICE and TRUE_FALSE grade exact matches accurately', () => {
  const single = { id: 1, type: 'SINGLE_CHOICE' as const, correctAnswer: 'opt_b', points: 2 };
  assert.equal(gradeQuestion(single, 'opt_b').autoPoints, 2);
  assert.equal(gradeQuestion(single, 'opt_a').autoPoints, 0);

  const tf = { id: 2, type: 'TRUE_FALSE' as const, correctAnswer: 'true', points: 1 };
  assert.equal(gradeQuestion(tf, 'true').autoPoints, 1);
  assert.equal(gradeQuestion(tf, 'false').autoPoints, 0);
});

test('MULTI_CHOICE calculates partial credit and penalizes wrong picks', () => {
  const multi = {
    id: 3,
    type: 'MULTI_CHOICE' as const,
    correctAnswer: ['a', 'b'],
    points: 2,
  };
  assert.equal(gradeQuestion(multi, ['a', 'b']).autoPoints, 2);
  assert.equal(gradeQuestion(multi, ['a']).autoPoints, 1);
  assert.equal(gradeQuestion(multi, ['a', 'c']).autoPoints, 0);
  assert.equal(gradeQuestion(multi, ['c', 'd']).autoPoints, 0);
});

test('ESSAY triggers manual grading and mixed exam computes 10-point scale', () => {
  const questions = [
    { id: 1, type: 'SINGLE_CHOICE' as const, correctAnswer: 'a', points: 4 },
    { id: 2, type: 'MULTI_CHOICE' as const, correctAnswer: ['a', 'b'], points: 2 },
    { id: 3, type: 'ESSAY' as const, correctAnswer: '', points: 4 },
  ];
  const summary = gradeExamSubmission(questions, { 1: 'a', 2: ['a'], 3: 'Bài làm tự luận' }, 5);
  assert.equal(summary.autoScore, 5);
  assert.equal(summary.maxScore, 10);
  assert.equal(summary.score10, 5);
  assert.equal(summary.needsManualGrading, true);
  assert.equal(summary.passed, false);
});

test('MCQ-only exam evaluates pass threshold cleanly', () => {
  const questions = [
    { id: 1, type: 'SINGLE_CHOICE' as const, correctAnswer: 'a', points: 6 },
    { id: 2, type: 'TRUE_FALSE' as const, correctAnswer: 'false', points: 4 },
  ];
  const summary = gradeExamSubmission(questions, { 1: 'a', 2: 'false' }, 5);
  assert.equal(summary.score10, 10);
  assert.equal(summary.needsManualGrading, false);
  assert.equal(summary.passed, true);
});

test('evaluateViolationThreshold triggers auto-submit at limit', () => {
  assert.deepEqual(evaluateViolationThreshold(2, 3), { exceeded: false, remaining: 1 });
  assert.deepEqual(evaluateViolationThreshold(3, 3), { exceeded: true, remaining: 0 });
});

test('shuffleArray preserves all items deterministically', () => {
  const input = [1, 2, 3, 4, 5];
  let seed = 0.37;
  const rng = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };
  const shuffled = shuffleArray(input, rng);
  assert.equal(shuffled.length, input.length);
  assert.deepEqual([...shuffled].sort((a, b) => a - b), input);
});

test('computeScoreDistribution and formatDurationSeconds', () => {
  const dist = computeScoreDistribution([1.5, 5.5, 7.8, 9.2, 10]);
  assert.equal(dist[0].count, 1);
  assert.equal(dist[3].count, 1);
  assert.equal(dist[4].count, 1);
  assert.equal(dist[6].count, 2);
  assert.equal(formatDurationSeconds(125), '02:05');
  assert.equal(formatDurationSeconds(3665), '01:01:05');
});
