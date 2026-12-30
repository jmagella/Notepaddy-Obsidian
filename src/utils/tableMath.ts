import type { Editor } from '@tiptap/react';

/**
 * Parses a numeric value from a table cell string (supports $, commas, %, whitespace).
 */
export function parseNumericCell(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const cleaned = trimmed.replace(/[$,%\s]/g, '');
  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

/**
 * Safe recursive-descent arithmetic evaluator (no eval/Function).
 * Supports +, -, *, /, parentheses, unary minus, and decimals.
 */
export function evaluateArithmetic(expr: string): number | null {
  const cleaned = expr.replace(/^\s*=\s*/, '').replace(/[$,\s]/g, '');
  if (!cleaned || !/^[0-9+\-*/().]+$/.test(cleaned)) return null;

  let pos = 0;

  const parseExpr = (): number => {
    let val = parseTerm();
    while (pos < cleaned.length && (cleaned[pos] === '+' || cleaned[pos] === '-')) {
      const op = cleaned[pos++];
      const rhs = parseTerm();
      val = op === '+' ? val + rhs : val - rhs;
    }
    return val;
  };

  const parseTerm = (): number => {
    let val = parseFactor();
    while (pos < cleaned.length && (cleaned[pos] === '*' || cleaned[pos] === '/')) {
      const op = cleaned[pos++];
      const rhs = parseFactor();
      if (op === '/' && rhs === 0) return NaN;
      val = op === '*' ? val * rhs : val / rhs;
    }
    return val;
  };

  const parseFactor = (): number => {
    if (cleaned[pos] === '+') {
      pos++;
      return parseFactor();
    }
    if (cleaned[pos] === '-') {
      pos++;
      return -parseFactor();
    }
    if (cleaned[pos] === '(') {
      pos++;
      const val = parseExpr();
      if (cleaned[pos] === ')') pos++;
      return val;
    }
    const start = pos;
    while (pos < cleaned.length && /[0-9.]/.test(cleaned[pos])) pos++;
    if (start === pos) return NaN;
    return Number(cleaned.slice(start, pos));
  };

  const result = parseExpr();
  if (pos !== cleaned.length || !Number.isFinite(result)) return null;
  return result;
}

export function formatTableNumber(value: number, hadCurrency = false): string {
  const rounded = Math.round(value * 10000) / 10000;
  const formatted = hadCurrency
    ? rounded.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : Number.isInteger(rounded)
    ? rounded.toLocaleString()
    : rounded.toLocaleString(undefined, { maximumFractionDigits: 4 });
  return hadCurrency ? `$${formatted}` : formatted;
}

export type TableMathOp = 'sum' | 'avg' | 'min' | 'max' | 'count' | 'rowSum' | 'calc';

/**
 * Locates the current table, row index, and column index for the editor's active selection,
 * computes the requested math function, and inserts the result into the active cell.
 */
export function runTableMath(editor: Editor, op: TableMathOp): { ok: boolean; message: string } {
  const { state } = editor;
  const { $from } = state.selection;

  let tableDepth = -1;
  let rowDepth = -1;
  let cellDepth = -1;

  for (let d = $from.depth; d > 0; d--) {
    const name = $from.node(d).type.name;
    if (cellDepth === -1 && (name === 'tableCell' || name === 'tableHeader')) cellDepth = d;
    else if (rowDepth === -1 && name === 'tableRow') rowDepth = d;
    else if (tableDepth === -1 && name === 'table') {
      tableDepth = d;
      break;
    }
  }

  if (tableDepth === -1 || rowDepth === -1 || cellDepth === -1) {
    return { ok: false, message: 'Place cursor inside a table cell first' };
  }

  const tableNode = $from.node(tableDepth);
  const rowIndex = $from.index(tableDepth);
  const colIndex = $from.index(rowDepth);
  const cellNode = $from.node(cellDepth);
  const cellStart = $from.start(cellDepth);
  const cellEnd = $from.end(cellDepth);
  const currentText = cellNode.textContent.trim();

  const replaceCurrentCell = (text: string) => {
    editor
      .chain()
      .focus()
      .insertContentAt({ from: cellStart, to: cellEnd }, text)
      .run();
  };

  if (op === 'calc') {
    const upper = currentText.toUpperCase();
    if (upper === '=SUM' || upper === '=SUM()') return runTableMath(editor, 'sum');
    if (upper === '=AVG' || upper === '=AVG()' || upper === '=AVERAGE') return runTableMath(editor, 'avg');
    if (upper === '=MIN' || upper === '=MIN()') return runTableMath(editor, 'min');
    if (upper === '=MAX' || upper === '=MAX()') return runTableMath(editor, 'max');
    if (upper === '=COUNT' || upper === '=COUNT()') return runTableMath(editor, 'count');

    const evaluated = evaluateArithmetic(currentText);
    if (evaluated === null) {
      return { ok: false, message: 'Type a formula like =25*4 or =SUM in a cell first' };
    }
    const hadCurrency = currentText.includes('$');
    const out = formatTableNumber(evaluated, hadCurrency);
    replaceCurrentCell(out);
    return { ok: true, message: `Calculated: ${out}` };
  }

  if (op === 'rowSum') {
    const rowNode = tableNode.child(rowIndex);
    const nums: number[] = [];
    let hadCurrency = false;
    for (let c = 0; c < colIndex; c++) {
      const txt = rowNode.child(c).textContent.trim();
      const val = parseNumericCell(txt);
      if (val !== null) {
        nums.push(val);
        if (txt.includes('$')) hadCurrency = true;
      }
    }
    if (nums.length === 0) return { ok: false, message: 'No numbers found to the left in this row' };
    const total = nums.reduce((a, b) => a + b, 0);
    const out = formatTableNumber(total, hadCurrency);
    replaceCurrentCell(out);
    return { ok: true, message: `Row Sum: ${out}` };
  }

  // Column operations: collect numeric cells in this column (excluding current cell if cursor is on it)
  const nums: number[] = [];
  let hadCurrency = false;
  for (let r = 0; r < tableNode.childCount; r++) {
    if (r === rowIndex) continue;
    const row = tableNode.child(r);
    if (colIndex >= row.childCount) continue;
    const cell = row.child(colIndex);
    if (cell.type.name === 'tableHeader') continue;
    const txt = cell.textContent.trim();
    const val = parseNumericCell(txt);
    if (val !== null) {
      nums.push(val);
      if (txt.includes('$')) hadCurrency = true;
    }
  }

  if (nums.length === 0) {
    return { ok: false, message: 'No numbers found in this column' };
  }

  let result = 0;
  let label = '';
  switch (op) {
    case 'sum':
      result = nums.reduce((a, b) => a + b, 0);
      label = 'Sum';
      break;
    case 'avg':
      result = nums.reduce((a, b) => a + b, 0) / nums.length;
      label = 'Average';
      break;
    case 'min':
      result = Math.min(...nums);
      label = 'Min';
      break;
    case 'max':
      result = Math.max(...nums);
      label = 'Max';
      break;
    case 'count':
      result = nums.length;
      label = 'Count';
      hadCurrency = false;
      break;
  }

  const out = formatTableNumber(result, hadCurrency);
  replaceCurrentCell(out);
  return { ok: true, message: `Column ${label}: ${out}` };
}
