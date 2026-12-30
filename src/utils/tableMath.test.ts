import { describe, it, expect } from 'vitest';
import { evaluateArithmetic, formatTableNumber, parseNumericCell } from './tableMath';

describe('Table math helpers', () => {
  it('parses plain, negative, decimal, and currency cell values', () => {
    expect(parseNumericCell('42')).toBe(42);
    expect(parseNumericCell('$1,250.50')).toBe(1250.5);
    expect(parseNumericCell('-18.25')).toBe(-18.25);
    expect(parseNumericCell('Not a number')).toBeNull();
    expect(parseNumericCell('')).toBeNull();
  });

  it('safely evaluates arithmetic expressions with precedence and parentheses', () => {
    expect(evaluateArithmetic('=2+3*4')).toBe(14);
    expect(evaluateArithmetic('=(2+3)*4')).toBe(20);
    expect(evaluateArithmetic('=100 / 4 - 5.5')).toBe(19.5);
    expect(evaluateArithmetic('=-10 + 25')).toBe(15);
    expect(evaluateArithmetic('=10 / 0')).toBeNull();
    expect(evaluateArithmetic('=alert(1)')).toBeNull();
  });

  it('formats numbers cleanly with optional currency formatting', () => {
    expect(formatTableNumber(1250, true)).toBe('$1,250.00');
    expect(formatTableNumber(42, false)).toBe('42');
  });
});
