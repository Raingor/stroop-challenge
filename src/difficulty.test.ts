import { describe, expect, it } from 'vitest';
import { applyPenalty, DIFFICULTIES, difficultyKey } from './engine';

describe('difficulty settings', () => {
  it('preserves the standard timing and save key', () => {
    expect(DIFFICULTIES.standard.seconds).toBe(45);
    expect(DIFFICULTIES.standard.penalty).toBe(3);
    expect(difficultyKey('best', 'standard')).toBe('best');
    expect(new Set(Object.keys(DIFFICULTIES).map(mode => difficultyKey('best', mode as keyof typeof DIFFICULTIES))).size).toBe(3);
  });
  it('uses each difficulty penalty and never makes remaining time negative', () => {
    for (const settings of Object.values(DIFFICULTIES)) {
      expect(applyPenalty(10000, settings.penalty)).toBe(10000 - settings.penalty * 1000);
      expect(applyPenalty(1, settings.penalty)).toBe(0);
    }
    expect(DIFFICULTIES.easy.correctDelay).toBeGreaterThan(DIFFICULTIES.standard.correctDelay);
    expect(DIFFICULTIES.fast.correctDelay).toBeLessThan(DIFFICULTIES.standard.correctDelay);
  });
});
