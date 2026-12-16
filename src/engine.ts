export type ColorKey = 'red' | 'yellow' | 'blue' | 'green';
export type Mode = 'word' | 'ink';
export type Rng = () => number;

export interface ColorDef {
  key: ColorKey;
  label: string;
  hex: string;
  dark: string;
}

export const COLORS: readonly ColorDef[] = [
  { key: 'red', label: '红', hex: '#cf4d2d', dark: '#a73a20' },
  { key: 'yellow', label: '黄', hex: '#e4b23c', dark: '#9c7218' },
  { key: 'blue', label: '蓝', hex: '#4f6f95', dark: '#365472' },
  { key: 'green', label: '绿', hex: '#5d8c78', dark: '#426b58' },
];

export interface Prompt {
  word: ColorKey;
  ink: ColorKey;
  mode: Mode;
}

export const ROUND_SECONDS = 45;
export const WRONG_PENALTY = 3;
export const BEST_KEY = '{{SECRET_tmvrz37c}}';
export const SOUND_KEY = '{{SECRET_63w4qcrd}}';

export function pickColor(rng: Rng = Math.random): ColorKey {
  const raw = rng();
  const safe = Number.isFinite(raw) ? Math.min(0.999999, Math.max(0, raw)) : 0;
  return COLORS[Math.floor(safe * COLORS.length)].key;
}

export function pickMode(rng: Rng = Math.random): Mode {
  return rng() < 0.5 ? 'word' : 'ink';
}

export function createPrompt(rng: Rng = Math.random): Prompt {
  const word = pickColor(rng);
  let ink = pickColor(rng);
  if (ink === word) {
    const index = COLORS.findIndex(color => color.key === ink);
    ink = COLORS[(index + 1 + Math.floor(rng() * 3)) % COLORS.length].key;
  }
  return { word, ink, mode: pickMode(rng) };
}

export function expectedAnswer(prompt: Prompt): ColorKey {
  return prompt.mode === 'word' ? prompt.word : prompt.ink;
}

export function isCorrect(prompt: Prompt, choice: ColorKey): boolean {
  return expectedAnswer(prompt) === choice;
}

export function applyCorrect(score: number): number {
  return score + 10;
}

export const DIFFICULTIES = {
  easy: { label: '轻松', seconds: 60, penalty: 2, correctDelay: 320, wrongDelay: 650 },
  standard: { label: '标准', seconds: 45, penalty: 3, correctDelay: 210, wrongDelay: 520 },
  fast: { label: '加速', seconds: 30, penalty: 4, correctDelay: 120, wrongDelay: 320 },
} as const;
export type Difficulty = keyof typeof DIFFICULTIES;

export function difficultyKey(base: string, difficulty: Difficulty): string {
  return difficulty === 'standard' ? base : `${base}:${difficulty}`;
}

export function applyPenalty(remainingMs: number, penaltySeconds = WRONG_PENALTY): number {
  return Math.max(0, remainingMs - penaltySeconds * 1000);
}

export function accuracy(correct: number, attempts: number): number {
  if (attempts <= 0) return 0;
  return Math.round((correct / attempts) * 1000) / 10;
}

export interface BestScore {
  score: number;
  accuracy: number;
  finishedAt: number;
}

export function compareBest(next: BestScore, current: BestScore | null): BestScore {
  if (!current) return next;
  if (next.score > current.score) return next;
  if (next.score === current.score && next.accuracy > current.accuracy) return next;
  return current;
}

export function normalizeBest(value: unknown): BestScore | null {
  if (typeof value !== 'object' || value === null) return null;
  const record = value as Record<string, unknown>;
  const score = Number(record.score);
  const acc = Number(record.accuracy);
  const finishedAt = Number(record.finishedAt);
  if (!Number.isFinite(score) || !Number.isFinite(acc)) return null;
  return {
    score: Math.max(0, Math.floor(score)),
    accuracy: Math.max(0, Math.min(100, acc)),
    finishedAt: Number.isFinite(finishedAt) ? Math.floor(finishedAt) : 0,
  };
}

export function parseBest(raw: string | null): BestScore | null {
  if (!raw) return null;
  try {
    return normalizeBest(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function serializeBest(best: BestScore): string {
  return JSON.stringify(normalizeBest(best));
}

export function formatSeconds(ms: number): string {
  return `${(Math.max(0, ms) / 1000).toFixed(1)}秒`;
}
