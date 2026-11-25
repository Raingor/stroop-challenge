import { describe, expect, it } from 'vitest';
import {
  accuracy,
  applyCorrect,
  applyPenalty,
  COLORS,
  compareBest,
  createPrompt,
  expectedAnswer,
  formatSeconds,
  isCorrect,
  normalizeBest,
  parseBest,
  pickColor,
  ROUND_SECONDS,
  serializeBest,
  WRONG_PENALTY,
  type BestScore,
  type Rng,
} from './engine';

const seeded = (values: number[]): Rng => {
  let index = 0;
  return () => values[index++ % values.length];
};

describe('stroop challenge engine', () => {
  it('always builds a solvable prompt with a valid answer', () => {
    const prompt = createPrompt(seeded([0.1, 0.6, 0.4]));
    expect(COLORS.some(color => color.key === prompt.word)).toBe(true);
    expect(COLORS.some(color => color.key === prompt.ink)).toBe(true);
    expect(COLORS.some(color => color.key === expectedAnswer(prompt))).toBe(true);
  });

  it('keeps generated colors inside the four-color set', () => {
    for (const value of [0, 0.25, 0.5, 0.75, 0.999]) {
      expect(COLORS.map(color => color.key)).toContain(pickColor(() => value));
    }
  });

  it('never returns the same word and ink in normal prompts', () => {
    for (let index = 0; index < 30; index += 1) {
      const prompt = createPrompt(seeded([0, 0, 0.2, 0.6]));
      expect(prompt.word).not.toBe(prompt.ink);
    }
  });

  it('answers by word when mode asks for meaning', () => {
    const prompt = { word: 'red' as const, ink: 'blue' as const, mode: 'word' as const };
    expect(expectedAnswer(prompt)).toBe('red');
    expect(isCorrect(prompt, 'red')).toBe(true);
    expect(isCorrect(prompt, 'blue')).toBe(false);
  });

  it('answers by ink when mode asks for displayed color', () => {
    const prompt = { word: 'red' as const, ink: 'blue' as const, mode: 'ink' as const };
    expect(expectedAnswer(prompt)).toBe('blue');
    expect(isCorrect(prompt, 'blue')).toBe(true);
    expect(isCorrect(prompt, 'red')).toBe(false);
  });

  it('awards ten points for correct answers', () => {
    expect(applyCorrect(0)).toBe(10);
    expect(applyCorrect(30)).toBe(40);
  });

  it('subtracts penalty time without going below zero', () => {
    expect(applyPenalty(ROUND_SECONDS * 1000)).toBe((ROUND_SECONDS - WRONG_PENALTY) * 1000);
    expect(applyPenalty(2000)).toBe(0);
  });

  it('calculates percentage accuracy safely', () => {
    expect(accuracy(7, 10)).toBe(70);
    expect(accuracy(1, 3)).toBe(33.3);
    expect(accuracy(0, 0)).toBe(0);
  });

  it('prefers higher score then better accuracy for best records', () => {
    const first: BestScore = { score: 80, accuracy: 80, finishedAt: 1 };
    const sameButSharper: BestScore = { score: 80, accuracy: 90, finishedAt: 2 };
    const lower: BestScore = { score: 70, accuracy: 100, finishedAt: 3 };
    expect(compareBest(sameButSharper, first)).toEqual(sameButSharper);
    expect(compareBest(lower, first)).toEqual(first);
  });

  it('round-trips best score JSON, formats time, and rejects junk', () => {
    const best: BestScore = { score: 120, accuracy: 85.7, finishedAt: 9 };
    expect(parseBest(serializeBest(best))).toEqual(best);
    expect(parseBest('bad')).toBeNull();
    expect(normalizeBest({ score: -2, accuracy: 500 })).toEqual({ score: 0, accuracy: 100, finishedAt: 0 });
    expect(formatSeconds(12345)).toBe('12.3秒');
  });
});
