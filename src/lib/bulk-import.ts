import type { QuestionDraft } from '../types/admin';

export interface ImportDefaults {
  subjectId: string;
  topicId: string;
  difficulty: number;
  universityId: string | null;
}

export interface ImportResult {
  drafts: QuestionDraft[];
  errors: string[];
}

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
const COLUMNS = 7; // Question, A, B, C, D, Answer, Explanation

/**
 * Sanitizes Bengali unicode characters located within LaTeX math delimiters ($...$),
 * wrapping them with \text{...} to prevent KaTeX rendering parse errors.
 */
export function sanitizeBengaliLatex(text: string): string {
  if (!text || !text.includes('$')) return text;
  return text.replace(/\$([^$]+)\$/g, (match, formula: string) =>
    /[\u0980-\u09FF]/.test(formula)
      ? `$${formula.replace(/([\u0980-\u09FF\s]+)/g, (part) => `\\text{${part}}`)}$`
      : match);
}

/** Tab if the first row has one outside quotes, else comma. A quote only opens at the start of a cell. */
function delimiterOf(text: string): string {
  let quoted = false;
  let cellStart = true;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') i++;
      else if (c === '"') quoted = false;
    } else if (c === '\t') return '\t';
    else if (c === '\n') break;
    else if (c === '"' && cellStart) { quoted = true; cellStart = false; }
    else if (c !== ' ') cellStart = c === ',';
  }
  return ',';
}

/** Splits CSV or TSV into rows. Quoted cells may hold the delimiter, line breaks and "" for a quote. */
export function parseRows(input: string): Array<{ line: number; cells: string[]; unclosed?: boolean }> {
  const text = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const delimiter = delimiterOf(text.trimStart());
  const rows: Array<{ line: number; cells: string[]; unclosed?: boolean }> = [];
  let i = 0;
  let line = 1;
  while (i < text.length) {
    const row: { line: number; cells: string[]; unclosed?: boolean } = { line, cells: [] };
    for (;;) {
      while (text[i] === ' ') i++;
      let cell = '';
      if (text[i] === '"') {
        let closed = false;
        for (i++; i < text.length; i++) {
          if (text[i] === '"' && text[i + 1] === '"') { cell += '"'; i++; }
          else if (text[i] === '"') { closed = true; i++; break; }
          else { if (text[i] === '\n') line++; cell += text[i]; }
        }
        if (!closed) row.unclosed = true;
        let rest = '';
        while (i < text.length && text[i] !== delimiter && text[i] !== '\n') rest += text[i++];
        // "Ephemeral" means… : the quotes belong to the text
        if (rest.trim()) cell = `"${cell}"${rest}`;
      } else {
        while (i < text.length && text[i] !== delimiter && text[i] !== '\n') cell += text[i++];
      }
      row.cells.push(cell.trim());
      if (text[i] !== delimiter) break;
      i++;
    }
    i++; // the line break
    line++;
    if (row.cells.some(Boolean)) rows.push(row);
  }
  return rows;
}

/** The reason a question cannot be imported, or null. Nothing is guessed: a wrong key is worse than a skipped row. */
function problem(stem: string, options: Array<{ id: string; text: string }>, answer: string): string | null {
  if (stem.length < 5) return 'Question text must be at least 5 characters.';
  if (options.length < 2) return 'At least 2 options are needed.';
  if (options.length > LETTERS.length) return `At most ${LETTERS.length} options are allowed.`;
  const blank = options.find((o) => !o.text.trim());
  if (blank) return `Option ${blank.id} is empty.`;
  if (new Set(options.map((o) => o.id)).size < options.length) return 'Two options have the same letter.';
  const texts = options.map((o) => o.text.replace(/\s+/g, ' ').trim());
  const repeated = options.find((_, i) => texts.indexOf(texts[i]) !== i);
  if (repeated) return `Option ${repeated.id} repeats an earlier option.`;
  if (!answer) return 'The correct answer is missing.';
  if (!options.some((o) => o.id === answer)) {
    return `The correct answer "${answer}" is not one of ${options.map((o) => o.id).join(', ')}.`;
  }
  return null;
}

const languageOf = (stem: string) => (/[\u0980-\u09FF]/.test(stem) ? 'bangla' as const : 'english' as const);

export function parseCsvQuestions(input: string, defaults: ImportDefaults): ImportResult {
  const drafts: QuestionDraft[] = [];
  const errors: string[] = [];
  parseRows(input).forEach(({ line, cells, unclosed }, index) => {
    const answer = (cells[5] ?? '').toUpperCase();
    // Only a row whose cells are column names is a header; a first question may contain those words.
    if (index === 0 && /^(question|stem)[ _]?(text|stem)?$/i.test(cells[0]) && /answer|correct/i.test(answer)) return;
    const fail = (reason: string) => errors.push(`Line ${line}: ${reason}`);
    if (unclosed) return fail('A quotation mark is never closed.');
    while (cells.length > COLUMNS && !cells[cells.length - 1]) cells.pop();
    if (cells.length > COLUMNS) return fail(`${cells.length} columns found, ${COLUMNS} expected. Put "quotes" around text that contains a comma.`);
    if (cells.length < 6) return fail('Too few columns. Needed: Question, A, B, C, D, Answer. Leave C and D empty if unused.');

    const stem = sanitizeBengaliLatex(cells[0]);
    const texts = cells.slice(1, 5).map(sanitizeBengaliLatex);
    while (texts.length > 2 && !texts[texts.length - 1]) texts.pop();
    const options = texts.map((text, i) => ({ id: LETTERS[i], text }));
    const reason = problem(stem, options, answer);
    if (reason) return fail(reason);

    const explanation = sanitizeBengaliLatex(cells[6] ?? '');
    drafts.push({
      subjectId: defaults.subjectId,
      topicId: defaults.topicId,
      questionText: stem,
      hasMath: stem.includes('$') || explanation.includes('$'),
      options,
      correctOption: answer,
      explanation,
      hints: [],
      difficulty: defaults.difficulty,
      targetUniversityId: defaults.universityId,
      targetTrack: null,
      language: languageOf(stem),
      setterName: 'Batch Ingestion',
    });
  });
  return { drafts, errors };
}

export function parseJsonQuestions(input: string, defaults: ImportDefaults): ImportResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(input);
  } catch (err) {
    return { drafts: [], errors: [`JSON Parse Error: ${(err as Error).message}`] };
  }
  const drafts: QuestionDraft[] = [];
  const errors: string[] = [];
  (Array.isArray(parsed) ? parsed : [parsed]).forEach((item: any, index) => {
    const fail = (reason: string) => errors.push(`Item #${index + 1}: ${reason}`);
    if (!item || typeof item !== 'object') return fail('Not a question object.');
    const text = (value: unknown) => sanitizeBengaliLatex(String(value ?? '').trim());
    const stem = text(item.questionText || item.question || item.stem);
    const raw: any[] = Array.isArray(item.options)
      ? item.options
      : [item.optionA, item.optionB, item.optionC, item.optionD];
    // Unused last options go; a gap stays, so the letters after it do not move
    if (!Array.isArray(item.options)) while (raw.length && (raw[raw.length - 1] ?? '') === '') raw.pop();
    const bodies = raw.map((opt) => (opt !== null && typeof opt === 'object' ? opt.text : opt));
    if ([item.questionText || item.question || item.stem, item.explanation || item.solution, ...bodies]
      .some((value) => value !== null && typeof value === 'object')) {
      return fail('The question, options and explanation must be plain text.');
    }
    const options = raw.map((opt, i) => ({
      id: String(opt?.id ?? LETTERS[i] ?? i + 1).toUpperCase().trim(),
      text: text(bodies[i]),
    }));
    const marked = raw.flatMap((opt, i) => (opt?.isCorrect === true ? [options[i].id] : []));
    const answer = String(item.correctOption ?? item.answer ?? (marked.length === 1 ? marked[0] : '')).toUpperCase().trim();
    const reason = problem(stem, options, answer);
    if (reason) return fail(reason);

    const explanation = text(item.explanation || item.solution);
    drafts.push({
      subjectId: item.subjectId || defaults.subjectId,
      topicId: item.topicId || defaults.topicId,
      questionText: stem,
      hasMath: stem.includes('$') || explanation.includes('$'),
      options,
      correctOption: answer,
      explanation,
      hints: Array.isArray(item.hints) ? item.hints : [],
      difficulty: Number(item.difficulty) || defaults.difficulty,
      targetUniversityId: item.targetUniversityId || defaults.universityId,
      targetTrack: item.targetTrack || null,
      language: item.language || languageOf(stem),
      setterName: item.setterName || 'Batch Ingestion',
    });
  });
  return { drafts, errors };
}
