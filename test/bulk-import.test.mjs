// QA of 23 Dec 2026: the importer cut questions to one word and filed an unknown answer as A.
import assert from 'node:assert/strict';
import test from 'node:test';
import { answer, mount } from './helpers/render.mjs';

const { parseCsvQuestions, parseJsonQuestions } = await import('../src/lib/bulk-import.ts');
const defaults = { subjectId: 's1', topicId: '7', difficulty: 1, universityId: null };
const csv = (text) => parseCsvQuestions(text, defaults);

test('unquoted text keeps every word', () => {
  const { drafts, errors } = csv('What is the unit of force?, one newton, one joule, one watt, one pascal, b, It is defined that way');
  assert.deepEqual(errors, []);
  assert.equal(drafts[0].questionText, 'What is the unit of force?');
  assert.deepEqual(drafts[0].options.map((o) => o.text), ['one newton', 'one joule', 'one watt', 'one pascal']);
  assert.equal(drafts[0].correctOption, 'B');
  assert.equal(drafts[0].explanation, 'It is defined that way');
});

test('quoted cells keep commas, quotes and line breaks; later line numbers stay right', () => {
  const { drafts, errors } = csv('"If x = 1, what is\n""2x""?", "1, 2", 2, 3, 4, B\r\nToo few, 1\n"Ephemeral" means what?, a, b, , , A');
  assert.equal(drafts[0].questionText, 'If x = 1, what is\n"2x"?');
  assert.equal(drafts[0].options[0].text, '1, 2');
  assert.equal(drafts[0].explanation, '');
  assert.match(errors[0], /^Line 3: Too few columns/);
  assert.equal(drafts[1].questionText, '"Ephemeral" means what?');
  assert.equal(drafts[1].options.length, 2);
});

test('tab-separated text works', () => {
  const { drafts, errors } = csv('Pick one, please\t1\t2\t3\t4\tD');
  assert.deepEqual(errors, []);
  assert.equal(drafts[0].questionText, 'Pick one, please');
  assert.equal(drafts[0].correctOption, 'D');
});

test('a bad row is refused with its reason, never guessed', () => {
  const cases = [
    ['Which letter is it?, 1, 2, 3, 4, Z', /"Z" is not one of A, B, C, D/],
    ['Which letter is it?, 1, 2, 3, 4,', /correct answer is missing/],
    ['Which letter is it?, 1, 2, , , D', /"D" is not one of A, B\./],
    ['Which letter is it?, 1, 2, , 4, A', /Option C is empty/],
    ['Which letter is it?, 5, 5, 6, 7, A', /Option B repeats/],
    ['If a, b and c are equal?, 1, 2, 3, 4, A, because', /8 columns found/],
    ['"Never closed?, 1, 2, 3, 4, A', /never closed/],
  ];
  for (const [row, reason] of cases) {
    const { drafts, errors } = csv(row);
    assert.equal(drafts.length, 0, row);
    assert.match(errors[0], reason);
  }
});

test('a tab inside a quoted cell does not turn a CSV into a TSV', () => {
  const { drafts, errors } = csv('"What is\n2+2?","a\tb",1,2,3,A\nWhat is 3+3?,6,7,8,9,A');
  assert.deepEqual(errors, []);
  assert.deepEqual([drafts.length, drafts[0].options[0].text], [2, 'a\tb']);
});

test('a header is skipped, a first question that says "question" is not', () => {
  const row = 'Which question is first?, 1, 2, 3, 4, A';
  assert.equal(csv(row).drafts.length, 1);
  for (const last of ['Answer', 'Correct Option']) {
    const { drafts, errors } = csv(`Question, A, B, C, D, ${last}, Explanation\n${row}`);
    assert.deepEqual([drafts.length, errors.length], [1, 0]);
  }
  assert.match(csv('Which option is correct?,2,3,4,5,correct,Explanation').errors[0], /^Line 1: .*"CORRECT" is not one of/);
});

test('JSON answers are not guessed either', () => {
  const base = { question: 'What is the unit?', options: ['N', 'J'] };
  const { drafts, errors } = parseJsonQuestions(JSON.stringify([
    { ...base, answer: 'b' }, base, { ...base, answer: 'C' },
    { ...base, options: [{ text: 'N' }, { text: 'J', isCorrect: true }] }, null,
  ]), defaults);
  assert.deepEqual(drafts.map((d) => d.correctOption), ['B', 'B']);
  assert.match(errors[0], /Item #2: The correct answer is missing/);
  assert.match(errors[1], /Item #3: .*"C" is not one of/);
  assert.match(errors[2], /Item #5/);
  assert.match(parseJsonQuestions('{', defaults).errors[0], /JSON Parse Error/);
});

test('commas and quotes inside TSV cells, and tabs inside CSV cells, are plain text', () => {
  for (const [text, stem, options] of [
    ['In CSV, " opens a quoted field. What closes it?\tdouble quote\tcomma\tspace\ttab\tA', 'In CSV, " opens a quoted field. What closes it?', ['double quote', 'comma', 'space', 'tab']],
    ['In CSV, "a" is a quoted field. What is b?\tone\ttwo\tthree\tfour\tA', 'In CSV, "a" is a quoted field. What is b?', ['one', 'two', 'three', 'four']],
    ['"What is\n2+2?","a\tb",1,2,3,A', 'What is\n2+2?', ['a\tb', '1', '2', '3']],
    ['What is\t2+2?,4,1,2,3,A', 'What is\t2+2?', ['4', '1', '2', '3']],
  ]) {
    const { drafts, errors } = parseCsvQuestions(text, defaults);
    assert.deepEqual(errors, [], text);
    assert.equal(drafts[0].questionText, stem);
    assert.deepEqual(drafts[0].options.map((o) => o.text), options);
  }
});

test('JSON options keep their letters and must be plain text', () => {
  const question = 'Which value is it?';
  const { drafts, errors } = parseJsonQuestions(JSON.stringify([
    { question, optionA: 'one', optionC: 'three', answer: 'B' },
    { question, optionA: 'one', optionB: 'two', optionC: '', answer: 'B' },
    { question, options: [{ id: 'a', text: 'one' }, { id: 'A', text: 'two' }], answer: 'A' },
    { question, options: [{ text: {} }, 'two'], answer: 'B' },
    { question: { en: question }, options: ['one', 'two'], answer: 'B' },
  ]), defaults);
  assert.deepEqual(drafts.map((d) => d.options.map((o) => o.text)), [['one', 'two']]);
  assert.match(errors[0], /Item #1: Option B is empty/);
  assert.match(errors[1], /Item #3: Two options have the same letter/);
  assert.match(errors[2], /Item #4: .*plain text/);
  assert.match(errors[3], /Item #5: .*plain text/);
});

test('the screen makes the admin choose a topic, and an edited text must be parsed again', async () => {
  const { BulkImportModal } = await import('../src/components/bulk-import-modal.tsx');
  const sent = [];
  const curriculum = [{ id: 's1', name: 'Physics', topics: [{ id: '7', name: 'Units' }, { id: '8', name: 'Force' }] }];
  const ui = await mount(BulkImportModal, { curriculum, targets: [], onClose() {}, onSuccess() {} }, (_url, init) => {
    sent.push(JSON.parse(init.body));
    return answer({ id: 'q-1' });
  });
  const area = ui.host.querySelector('textarea');
  const [subject, topic] = ui.host.querySelectorAll('select');
  await ui.fill(area, 'What is the unit of force?, N, J, W, Pa, A');
  await ui.click(ui.button('Parse & Validate'));
  assert.match(ui.text(), /Choose the subject and topic/);
  await ui.fill(subject, 's1');
  assert.equal(topic.value, '');
  await ui.fill(topic, '8');
  await ui.click(ui.button('Parse & Validate'));
  assert.match(ui.text(), /1 questions ready/);
  await ui.fill(area, 'What is the unit of energy?, N, J, W, Pa, B');
  assert.equal(ui.button('Import').disabled, true);
  await ui.click(ui.button('Parse & Validate'));
  await ui.click(ui.button('Import 1'));
  assert.equal(sent.length, 1);
  assert.equal(sent[0].stem, 'What is the unit of energy?');
  assert.equal(sent[0].topicId, 8);
  assert.deepEqual(sent[0].options.map((o) => o.isCorrect), [false, true, false, false]);
});
