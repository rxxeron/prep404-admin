import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import ts from 'typescript';

const sourceRoot = path.resolve('src');

function sourceFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const entryPath = path.join(directory, entry.name);
    return entry.isDirectory() ? sourceFiles(entryPath) : entryPath.endsWith('.tsx') ? [entryPath] : [];
  });
}

function adminButtons() {
  const buttons = [];
  for (const file of sourceFiles(sourceRoot)) {
    const source = fs.readFileSync(file, 'utf8');
    const sourceFile = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const visit = (node) => {
      if (ts.isJsxOpeningElement(node) && node.tagName.getText(sourceFile) === 'button') {
        const classAttribute = node.attributes.properties.find((attribute) =>
          ts.isJsxAttribute(attribute) && attribute.name.getText(sourceFile) === 'className');
        const className = classAttribute?.initializer;
        const { line } = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
        let classes = '';
        if (className) {
          if (ts.isStringLiteral(className)) {
            classes = className.text;
          } else if (ts.isJsxExpression(className) && className.expression) {
            classes = className.expression.getText(sourceFile).replace(/^[`'"]|[`'"]$/g, '');
          }
        }
        buttons.push({
          file: path.relative(sourceRoot, file),
          line: line + 1,
          classes,
        });
      }
      ts.forEachChild(node, visit);
    };
    visit(sourceFile);
  }
  return buttons;
}

test('every Admin button has a visible keyboard focus style and a 44px touch target', () => {
  const buttons = adminButtons();
  const failures = buttons.filter(({ classes }) => {
    const visibleFocus = /focus-visible:(?:ring|outline|border|shadow)-/.test(classes);
    const touchTarget = /(?:^|\s)(?:min-h-(?:11|12|\[44px\]|\[48px\])|h-(?:11|12)|size-(?:11|12))(?:\s|$)/.test(classes);
    return !visibleFocus || !touchTarget;
  });

  assert.ok(buttons.length > 0, 'expected to find Admin buttons');
  assert.deepEqual(failures, [], failures.map(({ file, line, classes }) => `${file}:${line} ${classes}`).join('\n'));
});
