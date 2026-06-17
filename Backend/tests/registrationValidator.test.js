/**
 * Unit tests for the Registration Field Validation Engine.
 *
 * Run with: node Backend/tests/registrationValidator.test.js
 *
 * Covers every validation rule by type:
 *   Number: GreaterThan, GreaterThanOrEqual, LessThan, LessThanOrEqual,
 *           EqualTo, notEqualTo, Between, notBetween, isNumber, wholeNumber
 *   Text:   Contains, DoesntContain, Email, IsUrl, MaxCharacterCount,
 *           MinCharacterCount, RegularExpression (Matches, DoesntMatch,
 *           Contains, DoesntContain)
 *   CheckBox: selectAtLeast, selectAtMost, selectExactly
 *   FileUpload: AllowedFileTypes, MaxFiles, MaxFileSize
 */

const assert = require('assert');
const {
  validateField,
  validateSubmission,
  validateNumber,
  validateText,
  validateCheckBox,
  validateFileUpload
} = require('../utils/registrationValidator');

// ── Number validation ──

function testNumberValidation() {
  console.log('  ✓ Number: isNumber');
  assert.deepStrictEqual(validateNumber('abc', { isNumber: true }), ['Must be a valid number']);
  assert.deepStrictEqual(validateNumber('', { isNumber: true }), ['Must be a valid number']);
  assert.deepStrictEqual(validateNumber(null, { isNumber: true }), ['Must be a valid number']);
  assert.deepStrictEqual(validateNumber(42, { isNumber: true }), []);
  assert.deepStrictEqual(validateNumber('3.14', { isNumber: true }), []);

  console.log('  ✓ Number: wholeNumber');
  assert.deepStrictEqual(validateNumber(3.14, { wholeNumber: true }), ['Must be a whole number']);
  assert.deepStrictEqual(validateNumber(42, { wholeNumber: true }), []);
  assert.deepStrictEqual(validateNumber(0, { wholeNumber: true }), []);
  assert.deepStrictEqual(validateNumber(-5, { wholeNumber: true }), []);

  console.log('  ✓ Number: GreaterThan');
  assert.deepStrictEqual(validateNumber(5, { GreaterThan: 5 }), ['Must be greater than 5']);
  assert.deepStrictEqual(validateNumber(4, { GreaterThan: 5 }), ['Must be greater than 5']);
  assert.deepStrictEqual(validateNumber(6, { GreaterThan: 5 }), []);

  console.log('  ✓ Number: GreaterThanOrEqual');
  assert.deepStrictEqual(validateNumber(4, { GreaterThanOrEqual: 5 }), ['Must be greater than or equal to 5']);
  assert.deepStrictEqual(validateNumber(5, { GreaterThanOrEqual: 5 }), []);
  assert.deepStrictEqual(validateNumber(6, { GreaterThanOrEqual: 5 }), []);

  console.log('  ✓ Number: LessThan');
  assert.deepStrictEqual(validateNumber(5, { LessThan: 5 }), ['Must be less than 5']);
  assert.deepStrictEqual(validateNumber(6, { LessThan: 5 }), ['Must be less than 5']);
  assert.deepStrictEqual(validateNumber(4, { LessThan: 5 }), []);

  console.log('  ✓ Number: LessThanOrEqual');
  assert.deepStrictEqual(validateNumber(6, { LessThanOrEqual: 5 }), ['Must be less than or equal to 5']);
  assert.deepStrictEqual(validateNumber(5, { LessThanOrEqual: 5 }), []);
  assert.deepStrictEqual(validateNumber(4, { LessThanOrEqual: 5 }), []);

  console.log('  ✓ Number: EqualTo');
  assert.deepStrictEqual(validateNumber(4, { EqualTo: 5 }), ['Must be equal to 5']);
  assert.deepStrictEqual(validateNumber(5, { EqualTo: 5 }), []);

  console.log('  ✓ Number: notEqualTo');
  assert.deepStrictEqual(validateNumber(5, { notEqualTo: 5 }), ['Must not be equal to 5']);
  assert.deepStrictEqual(validateNumber(4, { notEqualTo: 5 }), []);

  console.log('  ✓ Number: Between');
  assert.deepStrictEqual(validateNumber(5, { Between: { min: 1, max: 10 } }), []);
  assert.deepStrictEqual(validateNumber(1, { Between: { min: 1, max: 10 } }), []);  // boundary
  assert.deepStrictEqual(validateNumber(10, { Between: { min: 1, max: 10 } }), []); // boundary
  assert.deepStrictEqual(validateNumber(0, { Between: { min: 1, max: 10 } }), ['Must be between 1 and 10']);
  assert.deepStrictEqual(validateNumber(11, { Between: { min: 1, max: 10 } }), ['Must be between 1 and 10']);

  console.log('  ✓ Number: notBetween');
  assert.deepStrictEqual(validateNumber(0, { notBetween: { min: 1, max: 10 } }), []);
  assert.deepStrictEqual(validateNumber(11, { notBetween: { min: 1, max: 10 } }), []);
  assert.deepStrictEqual(validateNumber(1, { notBetween: { min: 1, max: 10 } }), ['Must not be between 1 and 10']);  // boundary
  assert.deepStrictEqual(validateNumber(10, { notBetween: { min: 1, max: 10 } }), ['Must not be between 1 and 10']); // boundary
  assert.deepStrictEqual(validateNumber(5, { notBetween: { min: 1, max: 10 } }), ['Must not be between 1 and 10']);

  console.log('  ✓ Number: combined rules');
  const errors = validateNumber(15, { GreaterThan: 0, LessThanOrEqual: 10, wholeNumber: true });
  assert.ok(errors.includes('Must be less than or equal to 10'), 'Combined: LessThanOrEqual failed');
}

// ── Text validation ──

function testTextValidation() {
  console.log('  ✓ Text: Contains');
  assert.deepStrictEqual(validateText('hello world', { Contains: 'world' }), []);
  assert.deepStrictEqual(validateText('hello', { Contains: 'world' }), ['Must contain "world"']);

  console.log('  ✓ Text: DoesntContain');
  assert.deepStrictEqual(validateText('hello', { DoesntContain: 'world' }), []);
  assert.deepStrictEqual(validateText('hello world', { DoesntContain: 'world' }), ['Must not contain "world"']);

  console.log('  ✓ Text: Email');
  assert.deepStrictEqual(validateText('user@example.com', { Email: true }), []);
  assert.deepStrictEqual(validateText('not-an-email', { Email: true }), ['Must be a valid email address']);
  assert.deepStrictEqual(validateText('', { Email: true }), ['Must be a valid email address']);

  console.log('  ✓ Text: IsUrl');
  assert.deepStrictEqual(validateText('https://example.com', { IsUrl: true }), []);
  assert.deepStrictEqual(validateText('http://localhost:3000', { IsUrl: true }), []);
  assert.deepStrictEqual(validateText('not-a-url', { IsUrl: true }), ['Must be a valid URL']);

  console.log('  ✓ Text: MaxCharacterCount');
  assert.deepStrictEqual(validateText('hi', { MaxCharacterCount: 5 }), []);
  assert.deepStrictEqual(validateText('hello', { MaxCharacterCount: 5 }), []);     // exact boundary
  assert.deepStrictEqual(validateText('hellox', { MaxCharacterCount: 5 }), ['Must be at most 5 characters']);

  console.log('  ✓ Text: MinCharacterCount');
  assert.deepStrictEqual(validateText('hello', { MinCharacterCount: 3 }), []);
  assert.deepStrictEqual(validateText('abc', { MinCharacterCount: 3 }), []);        // exact boundary
  assert.deepStrictEqual(validateText('ab', { MinCharacterCount: 3 }), ['Must be at least 3 characters']);

  console.log('  ✓ Text: RegularExpression.Matches');
  assert.deepStrictEqual(validateText('abc123', { RegularExpression: { Matches: '^[a-z0-9]+$' } }), []);
  assert.deepStrictEqual(validateText('ABC!', { RegularExpression: { Matches: '^[a-z0-9]+$' } }),
    ['Must match pattern: ^[a-z0-9]+$']);

  console.log('  ✓ Text: RegularExpression.DoesntMatch');
  assert.deepStrictEqual(validateText('ABC!', { RegularExpression: { DoesntMatch: '^[a-z]+$' } }), []);
  assert.deepStrictEqual(validateText('abc', { RegularExpression: { DoesntMatch: '^[a-z]+$' } }),
    ['Must not match pattern: ^[a-z]+$']);

  console.log('  ✓ Text: RegularExpression.Contains');
  assert.deepStrictEqual(validateText('hello123world', { RegularExpression: { Contains: '\\d+' } }), []);
  assert.deepStrictEqual(validateText('helloworld', { RegularExpression: { Contains: '\\d+' } }),
    ['Must contain pattern: \\d+']);

  console.log('  ✓ Text: RegularExpression.DoesntContain');
  assert.deepStrictEqual(validateText('hello', { RegularExpression: { DoesntContain: '\\d' } }), []);
  assert.deepStrictEqual(validateText('hello1', { RegularExpression: { DoesntContain: '\\d' } }),
    ['Must not contain pattern: \\d']);
}

// ── CheckBox validation ──

function testCheckBoxValidation() {
  console.log('  ✓ CheckBox: selectAtLeast');
  assert.deepStrictEqual(validateCheckBox(['a', 'b'], { selectAtLeast: 2 }), []);
  assert.deepStrictEqual(validateCheckBox(['a', 'b', 'c'], { selectAtLeast: 2 }), []);
  assert.deepStrictEqual(validateCheckBox(['a'], { selectAtLeast: 2 }), ['Must select at least 2 option(s)']);
  assert.deepStrictEqual(validateCheckBox([], { selectAtLeast: 1 }), ['Must select at least 1 option(s)']);

  console.log('  ✓ CheckBox: selectAtMost');
  assert.deepStrictEqual(validateCheckBox(['a'], { selectAtMost: 2 }), []);
  assert.deepStrictEqual(validateCheckBox(['a', 'b'], { selectAtMost: 2 }), []);
  assert.deepStrictEqual(validateCheckBox(['a', 'b', 'c'], { selectAtMost: 2 }), ['Must select at most 2 option(s)']);

  console.log('  ✓ CheckBox: selectExactly');
  assert.deepStrictEqual(validateCheckBox(['a', 'b'], { selectExactly: 2 }), []);
  assert.deepStrictEqual(validateCheckBox(['a'], { selectExactly: 2 }), ['Must select exactly 2 option(s)']);
  assert.deepStrictEqual(validateCheckBox(['a', 'b', 'c'], { selectExactly: 2 }), ['Must select exactly 2 option(s)']);
}

// ── FileUpload validation ──

function testFileUploadValidation() {
  console.log('  ✓ FileUpload: AllowedFileTypes (pdf)');
  const pdfFile = { name: 'doc.pdf', mimetype: 'application/pdf', size: 1000 };
  assert.deepStrictEqual(validateFileUpload([pdfFile], { AllowedFileTypes: ['pdf'] }, {}), []);

  const jpgFile = { name: 'photo.jpg', mimetype: 'image/jpeg', size: 1000 };
  const errors1 = validateFileUpload([jpgFile], { AllowedFileTypes: ['pdf'] }, {});
  assert.ok(errors1.length > 0, 'JPG should fail when only PDF allowed');

  console.log('  ✓ FileUpload: AllowedFileTypes (image)');
  assert.deepStrictEqual(validateFileUpload([jpgFile], { AllowedFileTypes: ['image'] }, {}), []);
  const pngFile = { name: 'img.png', mimetype: 'image/png', size: 500 };
  assert.deepStrictEqual(validateFileUpload([pngFile], { AllowedFileTypes: ['image'] }, {}), []);
  const txtFile = { name: 'notes.txt', mimetype: 'text/plain', size: 100 };
  const errors2 = validateFileUpload([txtFile], { AllowedFileTypes: ['image'] }, {});
  assert.ok(errors2.length > 0, 'TXT should fail when only image allowed');

  console.log('  ✓ FileUpload: AllowedFileTypes (pdf + image)');
  assert.deepStrictEqual(validateFileUpload([pdfFile, jpgFile], { AllowedFileTypes: ['pdf', 'image'] }, {}), []);

  console.log('  ✓ FileUpload: Max Number of Files');
  const threeFiles = [pdfFile, pdfFile, pdfFile];
  assert.deepStrictEqual(validateFileUpload(threeFiles, {}, { maxFiles: 5 }), []);
  const errors3 = validateFileUpload(threeFiles, {}, { maxFiles: 1 });
  assert.ok(errors3.length > 0, 'Should fail when exceeding maxFiles');

  console.log('  ✓ FileUpload: Max File Size');
  const bigFile = { name: 'huge.pdf', mimetype: 'application/pdf', size: 2 * 1024 * 1024 }; // 2MB
  assert.deepStrictEqual(validateFileUpload([bigFile], {}, { maxFileSize: '10MB' }), []);
  const errors4 = validateFileUpload([bigFile], {}, { maxFileSize: '1MB' });
  assert.ok(errors4.length > 0, 'Should fail when exceeding 1MB limit');
}

// ── validateField dispatcher ──

function testValidateField() {
  console.log('  ✓ validateField: dispatches by field_type');

  // Number
  const numErrors = validateField(3.14, { field_type: 'Number', validation: { wholeNumber: true } });
  assert.ok(numErrors.length > 0, 'Number validation should fire');

  // Text
  const textErrors = validateField('ab', { field_type: 'Text', validation: { MinCharacterCount: 5 } });
  assert.ok(textErrors.length > 0, 'Text validation should fire');

  // CheckBox
  const cbErrors = validateField(['a'], { field_type: 'CheckBox', validation: { selectExactly: 3 } });
  assert.ok(cbErrors.length > 0, 'CheckBox validation should fire');

  // No validation rules
  const noErrors = validateField('anything', { field_type: 'Text' });
  assert.deepStrictEqual(noErrors, [], 'No rules should pass');
}

// ── validateSubmission ──

function testValidateSubmission() {
  console.log('  ✓ validateSubmission: required field missing');
  const fields = [
    { Active: true, Required: true, unique_key: 'age', field_name: 'Age', field_type: 'Number', validation: null }
  ];
  const result1 = validateSubmission({}, fields);
  assert.strictEqual(result1.valid, false);
  assert.strictEqual(result1.errors[0].field, 'age');

  console.log('  ✓ validateSubmission: required field provided and valid');
  const result2 = validateSubmission({ age: 25 }, fields);
  assert.strictEqual(result2.valid, true);

  console.log('  ✓ validateSubmission: inactive fields skipped');
  const inactiveFields = [
    { Active: false, Required: true, unique_key: 'hidden', field_name: 'Hidden', field_type: 'Text', validation: null }
  ];
  const result3 = validateSubmission({}, inactiveFields);
  assert.strictEqual(result3.valid, true);

  console.log('  ✓ validateSubmission: partial mode (profile update)');
  const requiredFields = [
    { Active: true, Required: true, unique_key: 'name', field_name: 'Name', field_type: 'Text', validation: { MinCharacterCount: 2 } }
  ];
  // In partial mode, missing required fields should NOT cause error
  const result4 = validateSubmission({}, requiredFields, { partial: true });
  assert.strictEqual(result4.valid, true);

  // But if provided with invalid value, it should still validate
  const result5 = validateSubmission({ name: 'A' }, requiredFields, { partial: true });
  assert.strictEqual(result5.valid, false);

  console.log('  ✓ validateSubmission: multiple fields');
  const multiFields = [
    { Active: true, Required: true, unique_key: 'email', field_name: 'Email', field_type: 'Text', validation: { Email: true } },
    { Active: true, Required: false, unique_key: 'age', field_name: 'Age', field_type: 'Number', validation: { GreaterThan: 0, LessThan: 150 } }
  ];
  const result6 = validateSubmission({ email: 'bad', age: 200 }, multiFields);
  assert.strictEqual(result6.valid, false);
  assert.strictEqual(result6.errors.length, 2);
}

// ── Run all ──

async function runAll() {
  console.log('\n🧪 Registration Validator Unit Tests\n');

  try {
    testNumberValidation();
    testTextValidation();
    testCheckBoxValidation();
    testFileUploadValidation();
    testValidateField();
    testValidateSubmission();

    console.log('\n✅ All validation tests passed!\n');
    process.exit(0);
  } catch (err) {
    console.error('\n❌ Test failed:', err.message);
    console.error(err);
    process.exit(1);
  }
}

runAll();
