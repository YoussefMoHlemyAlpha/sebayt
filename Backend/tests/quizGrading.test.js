/**
 * Unit tests for Feature 4 — Assessment & Grading (Decisions 22–24).
 *
 * Run with: node Backend/tests/quizGrading.test.js
 *
 * DB-free: exercises the pure grading helpers exported from learningService
 * (effective pass mark + counting-score computation, including the
 * overridden ?? ai ?? auto precedence and the essay-pending hold) plus the
 * attempts/cooldown eligibility math.
 */

const assert = require('assert');

const {
  resolveEffectivePassMark,
  computeSubmissionScore,
  DEFAULT_PASS_PERCENTAGE
} = require('../services/learningService');

// ── Decision 24 — default pass mark ──

function testEffectivePassMark() {
  console.log('  ✓ resolveEffectivePassMark (Decision 24)');

  assert.strictEqual(DEFAULT_PASS_PERCENTAGE, 50, 'platform default is 50');
  assert.strictEqual(resolveEffectivePassMark({ pass_percentage: null }), 50, 'null → default 50');
  assert.strictEqual(resolveEffectivePassMark({ pass_percentage: undefined }), 50, 'unset → default 50');
  assert.strictEqual(resolveEffectivePassMark({}), 50, 'absent → default 50');
  assert.strictEqual(resolveEffectivePassMark({ pass_percentage: 0 }), 0, 'explicit 0 honoured');
  assert.strictEqual(resolveEffectivePassMark({ pass_percentage: 70 }), 70, 'explicit value honoured');
}

// ── Decision 22/23 — counting score + pending hold ──

function testComputeSubmissionScore() {
  console.log('  ✓ computeSubmissionScore (MCQ + essay precedence + pending)');

  // MCQ-only, fully auto-graded.
  const mcq = computeSubmissionScore({
    maxScore: 10,
    question_answers: [
      { Score: 5, pending: false },
      { Score: 0, pending: false }
    ]
  });
  assert.strictEqual(mcq.earned, 5, 'sums auto scores');
  assert.strictEqual(mcq.scorePercent, 50, '5/10 = 50%');
  assert.strictEqual(mcq.hasPending, false, 'no pending essays');

  // Essay still pending → counts as 0 and flags pending (holds completion).
  const pending = computeSubmissionScore({
    maxScore: 10,
    question_answers: [
      { Score: 5, pending: false },
      { Score: 0, pending: true, aiScore: null }
    ]
  });
  assert.strictEqual(pending.earned, 5, 'pending essay contributes 0');
  assert.strictEqual(pending.hasPending, true, 'pending essay flagged');

  // AI score applied once graded.
  const aiGraded = computeSubmissionScore({
    maxScore: 10,
    question_answers: [
      { Score: 5, pending: false },
      { Score: 0, pending: false, aiScore: 4 }
    ]
  });
  assert.strictEqual(aiGraded.earned, 9, 'ai score added (5 + 4)');
  assert.strictEqual(aiGraded.scorePercent, 90, '9/10 = 90%');
  assert.strictEqual(aiGraded.hasPending, false, 'graded → not pending');

  // Admin override wins over both ai and auto.
  const overridden = computeSubmissionScore({
    maxScore: 10,
    question_answers: [{ Score: 0, aiScore: 4, overriddenScore: 8, pending: false }]
  });
  assert.strictEqual(overridden.earned, 8, 'override wins (8)');
}

// ── Decision 22 — pass evaluation against effective mark + pending hold ──

function testPassEvaluation() {
  console.log('  ✓ pass evaluation respects pending hold (Decision 22/24)');

  const quiz = { pass_percentage: null }; // → default 50
  const mark = resolveEffectivePassMark(quiz);

  // Passing MCQ but an essay still pending → NOT passed (held).
  const held = computeSubmissionScore({
    maxScore: 10,
    question_answers: [
      { Score: 6, pending: false },
      { Score: 0, pending: true }
    ]
  });
  const heldPassed = !held.hasPending && held.scorePercent >= mark;
  assert.strictEqual(heldPassed, false, 'pending essay blocks pass even with passing MCQ');

  // Same submission once the essay is graded above the mark.
  const graded = computeSubmissionScore({
    maxScore: 10,
    question_answers: [
      { Score: 6, pending: false },
      { Score: 0, pending: false, overriddenScore: 0 }
    ]
  });
  const gradedPassed = !graded.hasPending && graded.scorePercent >= mark;
  assert.strictEqual(gradedPassed, true, '6/10 = 60% ≥ 50% once graded');
}

// ── Decision 22 — attempts / cooldown math (mirrors service logic) ──

function testAttemptsAndCooldown() {
  console.log('  ✓ attempts + cooldown eligibility math');

  const remaining = (maxAttempts, used) =>
    maxAttempts === null ? null : Math.max(0, maxAttempts - used);

  assert.strictEqual(remaining(null, 5), null, 'unlimited → null');
  assert.strictEqual(remaining(2, 0), 2, 'fresh');
  assert.strictEqual(remaining(2, 2), 0, 'exhausted');
  assert.strictEqual(remaining(2, 3), 0, 'never negative');

  const cooldownActive = (lastEndMs, cooldownMin, nowMs) =>
    cooldownMin > 0 && lastEndMs != null && lastEndMs + cooldownMin * 60 * 1000 > nowMs;

  const now = 1_000_000_000_000;
  assert.strictEqual(cooldownActive(now - 60 * 1000, 5, now), true, 'within 5-min cooldown');
  assert.strictEqual(cooldownActive(now - 10 * 60 * 1000, 5, now), false, 'past cooldown');
  assert.strictEqual(cooldownActive(now, 0, now), false, 'no cooldown configured');
}

function run() {
  console.log('Running quiz grading tests…');
  testEffectivePassMark();
  testComputeSubmissionScore();
  testPassEvaluation();
  testAttemptsAndCooldown();
  console.log('All quiz grading tests passed ✅');
}

run();
