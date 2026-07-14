import { describe, it, expect } from 'vitest';
import { formatEtb } from '../lib/format.js';

describe('formatEtb', () => {
  it('formats Ethiopian Birr amounts', () => {
    const formatted = formatEtb(1500);
    expect(formatted).toContain('1');
    expect(formatted.replace(/[^\d]/g, '')).toMatch(/1500/);
  });

  it('handles null/undefined as zero', () => {
    const formatted = formatEtb(null);
    expect(formatted.replace(/[^\d]/g, '')).toMatch(/0/);
  });

  it('handles decimal inputs', () => {
    expect(formatEtb(99.9).replace(/[^\d]/g, '')).toMatch(/100|99/);
  });
});
