/**
 * Unit tests for Feature 3 — Course & Content Authoring (Decisions 17–21).
 *
 * Run with: node Backend/tests/courseAuthoring.test.js
 *
 * These exercise the pure, DB-free business logic: section normalization +
 * validation (stable ids, no forward refs, FR-07 Content-percentage rule) and
 * the id-keyed section lock evaluation. DB-coupled flows (publish checks, delete
 * guard, prerequisite gate end-to-end) are covered by the manual verification
 * steps in the plan.
 */

const assert = require('assert');

const {
  buildCoursePayload,
  normalizeSections,
  validateSections
} = require('../services/courseService');
const { isSectionLocked, indexSections } = require('../services/learningService');

// ── Section normalization + validation ──

function testNormalizeAssignsStableIds() {
  console.log('  ✓ normalizeSections assigns stable ids');

  const sections = normalizeSections([
    { sectionTitle: 'Intro', sectionType: 'Video' },
    { sectionTitle: 'Reading', sectionType: 'Content' }
  ]);

  assert.ok(sections[0]._id, 'section 0 should get an _id');
  assert.ok(sections[1]._id, 'section 1 should get an _id');
  assert.notStrictEqual(String(sections[0]._id), String(sections[1]._id), 'ids are unique');

  // A client-supplied id is preserved.
  const provided = '507f1f77bcf86cd799439011';
  const kept = normalizeSections([{ id: provided, sectionTitle: 'X', sectionType: 'Video' }]);
  assert.strictEqual(String(kept[0]._id), provided, 'client section id is preserved');
}

function testValidateHappyPath() {
  console.log('  ✓ validateSections accepts a valid id-referenced prerequisite');

  const sections = normalizeSections([
    { sectionTitle: 'Watch', sectionType: 'Video' },
    { sectionTitle: 'Quiz', sectionType: 'Quiz' }
  ]);
  // Section 2 requires 50% of section 1 (a Video).
  sections[1].Section_Prerequisites = [
    { section_id: sections[0]._id, Precentage_Of_Completion: 50 }
  ];

  assert.doesNotThrow(() => validateSections(sections), 'valid prerequisite should pass');
}

function testValidateRejectsForwardRef() {
  console.log('  ✓ validateSections rejects a forward/self reference');

  const sections = normalizeSections([
    { sectionTitle: 'A', sectionType: 'Video' },
    { sectionTitle: 'B', sectionType: 'Video' }
  ]);
  // Section 1 (index 0) requires section 2 (index 1) — a forward reference.
  sections[0].Section_Prerequisites = [
    { section_id: sections[1]._id, Precentage_Of_Completion: 50 }
  ];

  assert.throws(() => validateSections(sections), /same position or after/i);
}

function testValidateRejectsContentPercentage() {
  console.log('  ✓ validateSections enforces FR-07 (no % on a Content prerequisite)');

  const sections = normalizeSections([
    { sectionTitle: 'Reading', sectionType: 'Content' },
    { sectionTitle: 'Quiz', sectionType: 'Quiz' }
  ]);
  sections[1].Section_Prerequisites = [
    { section_id: sections[0]._id, Precentage_Of_Completion: 80 }
  ];

  assert.throws(() => validateSections(sections), /Content-type prerequisite/i);

  // Zero percentage on a Content prerequisite is allowed ("on open").
  sections[1].Section_Prerequisites = [
    { section_id: sections[0]._id, Precentage_Of_Completion: 0 }
  ];
  assert.doesNotThrow(() => validateSections(sections), 'Content prereq with 0% is allowed');
}

function testOptionalCourseRelationships() {
  console.log('  ✓ buildCoursePayload allows category and instructor to be omitted or cleared');

  const payload = buildCoursePayload({
    title: 'Independent course',
    sections: [{ sectionTitle: 'Intro', sectionType: 'Video' }]
  });

  assert.strictEqual(payload.Category_ID, null);
  assert.strictEqual(payload.Instructor_ID, null);
}

// ── Stable-id section lock evaluation (learningService) ──

function testIsSectionLockedById() {
  console.log('  ✓ isSectionLocked evaluates against id-keyed progress');

  const prereqId = '507f1f77bcf86cd799439011';
  const section = {
    Section_Prerequisites: [{ section_id: prereqId, Precentage_Of_Completion: 60 }]
  };

  // No progress for the prerequisite → locked.
  assert.strictEqual(isSectionLocked(section, new Map()), true, 'no progress → locked');

  // Progress below threshold → locked.
  const below = indexSections({
    sections: [{ section_id: prereqId, percent: 40, status: 'in_progress' }]
  });
  assert.strictEqual(isSectionLocked(section, below), true, 'below threshold → locked');

  // Progress at/above threshold → unlocked.
  const above = indexSections({
    sections: [{ section_id: prereqId, percent: 75, status: 'in_progress' }]
  });
  assert.strictEqual(isSectionLocked(section, above), false, 'at threshold → unlocked');
}

function testContentPrereqRequiresCompletion() {
  console.log('  ✓ isSectionLocked treats a 0% prerequisite as "must be completed"');

  const prereqId = '507f1f77bcf86cd799439012';
  const section = {
    Section_Prerequisites: [{ section_id: prereqId, Precentage_Of_Completion: 0 }]
  };

  const inProgress = indexSections({
    sections: [{ section_id: prereqId, percent: 100, status: 'in_progress' }]
  });
  assert.strictEqual(isSectionLocked(section, inProgress), true, 'not completed → locked');

  const completed = indexSections({
    sections: [{ section_id: prereqId, percent: 100, status: 'completed' }]
  });
  assert.strictEqual(isSectionLocked(section, completed), false, 'completed → unlocked');
}

function run() {
  console.log('Running course authoring tests…');
  testNormalizeAssignsStableIds();
  testValidateHappyPath();
  testValidateRejectsForwardRef();
  testValidateRejectsContentPercentage();
  testOptionalCourseRelationships();
  testIsSectionLockedById();
  testContentPrereqRequiresCompletion();
  console.log('All course authoring tests passed ✅');
}

run();
