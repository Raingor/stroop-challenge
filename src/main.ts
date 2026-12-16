import './style.css';
import { icon } from './icons';
import { awardGamePoints, mountPointsPanel } from './points';
import {
  accuracy,
  applyCorrect,
  applyPenalty,
  BEST_KEY,
  COLORS,
  compareBest,
  createPrompt,
  DIFFICULTIES,
  difficultyKey,
  expectedAnswer,
  formatSeconds,
  isCorrect,
  parseBest,
  ROUND_SECONDS,
  serializeBest,
  SOUND_KEY,
  type BestScore,
  type ColorKey,
  type Prompt,
  type Difficulty,
} from './engine';

type Phase = 'ready' | 'playing' | 'finished';
type Mood = 'idle' | 'watching' | 'happy' | 'wobble';

const app = document.querySelector<HTMLDivElement>('#app')!;

app.innerHTML = `
  <div class="page-grain" aria-hidden="true"></div>
  <div class="shell">
    <header class="site-header">
      <a class="brand" href="./" aria-label="错色快跑首页">
        <span class="brand-mark" aria-hidden="true">${icon('palette')}</span>
        <span class="brand-copy">错色快跑<small>STROOP CHALLENGE</small></span>
      </a>
      <div class="club-mark"><span>JOKE BEAR CLUB</span><b>反应练习 03</b></div>
    </header>

    <section class="hero" aria-labelledby="page-title">
      <div class="hero-copy">
        <p class="eyebrow"><span></span> 看清要求，别被颜色骗了</p>
        <h1 id="page-title">字在说一件事，<br /><em>颜色却在捣乱。</em></h1>
        <p class="hero-lead">这是一局短短的抗干扰冲刺。随机要求「点字义」或「点颜色」：读题、压住冲动，然后选下方正确的颜色按钮。</p>
      </div>
      <div class="hero-sticker" aria-hidden="true">
        <span class="sticker-ring"></span>
        <span class="sticker-note">FAST</span>
        <span class="sticker-bear">${icon('bolt')}</span>
        <span class="sticker-small">BUT CALM</span>
      </div>
    </section>

    <section class="game-layout" aria-label="颜色陷阱游戏">
      <div class="game-card" id="game">
        <div class="game-topline">
          <div class="round-chip"><span>得分</span><b id="score">0</b></div>
          <div class="stat-strip">
            <div class="mini-stat"><span>剩余</span><b id="timeLeft">45.0<small> 秒</small></b></div>
            <div class="mini-stat"><span>正确率</span><b id="accuracyNow">0<small>%</small></b></div>
          </div>
          <button class="icon-button sound-button" id="sound" type="button" aria-label="关闭音效" aria-pressed="true">${icon('sound')}</button>
        </div>

        <div class="status-line">
          <span class="status-light" id="statusLight" aria-hidden="true"></span>
          <p id="statusText">点击开始，先读清楚这一题问什么。</p>
          <span class="turn-tag" id="turnTag">准备</span>
        </div>

        <div class="prompt-stage">
          <div class="mode-ticket">
            <span class="mode-label">这一题请</span>
            <b id="modeText">--</b>
            <small id="modeHelp">开始后显示要求</small>
          </div>
          <div class="word-card" aria-live="off">
            <span class="word-shadow" id="wordShadow" aria-hidden="true">字</span>
            <span class="word-main" id="wordMain">字</span>
          </div>
          <div class="ink-dot" id="inkDot" aria-hidden="true"></div>
        </div>

        <div class="choice-row" id="choices" role="group" aria-label="四个颜色按钮">
          ${COLORS.map((color, index) => `
            <button
              class="choice choice-${color.key}"
              type="button"
              data-choice="${color.key}"
              aria-label="选择${color.label}色，按键 ${index + 1}"
              disabled
            >
              <span class="choice-key">${index + 1}</span>
              <span class="choice-swatch" aria-hidden="true"></span>
              <span class="choice-label">${color.label}</span>
            </button>
          `).join('')}
        </div>

        <div class="meter-line">
          <span class="meter-label">时间</span>
          <div class="meter" aria-hidden="true"><span id="timeFill"></span></div>
          <span class="meter-count" id="answered">0 题</span>
        </div>

        <label class="challenge-picker">难度 <select id="difficulty"><option value="easy">轻松 · 60 秒</option><option value="standard" selected>标准 · 45 秒</option><option value="fast">加速 · 30 秒</option></select><span id="difficultyHelp"></span></label>
        <div class="game-actions">
          <button class="primary-button" id="start" type="button"><span>开始 45 秒</span>${icon('timer')}</button>
          <button class="text-button" id="restart" type="button">${icon('restart')}<span>重新开始</span></button>
        </div>
        <p class="key-hint"><span class="keycap">1</span><span class="keycap">2</span><span class="keycap">3</span><span class="keycap">4</span> 对应下方四个颜色</p>
      </div>

      <aside class="side-column">
        <div class="companion-card" id="companion" data-mood="idle">
          <div class="companion-top">
            <div class="bear-frame">
              <img class="bear-photo" id="bearImg" src="./characters/classic.webp" alt="Joke Bear 小熊伙伴" />
              <svg class="bear-fallback" hidden viewBox="0 0 120 120" role="img" aria-label="手绘小熊伙伴">
                <path d="M60 23c-20 0-36 14-36 37 0 15 8 27 21 32v11h30V92c13-5 21-17 21-32 0-23-16-37-36-37Z" fill="#f7f3e9" stroke="#203e34" stroke-width="4"/>
                <circle cx="39" cy="26" r="10" fill="#f7f3e9" stroke="#203e34" stroke-width="4"/>
                <circle cx="81" cy="26" r="10" fill="#f7f3e9" stroke="#203e34" stroke-width="4"/>
                <circle cx="47" cy="60" r="3" fill="#203e34"/><circle cx="73" cy="60" r="3" fill="#203e34"/>
                <path d="M52 72c5 5 11 5 16 0" fill="none" stroke="#203e34" stroke-width="3" stroke-linecap="round"/>
              </svg>
              <span class="bear-status" aria-hidden="true"></span>
            </div>
            <div class="speech-bubble">
              <span class="speech-label">小熊说</span>
              <div class="mood-face" id="moodFace" aria-hidden="true"></div>
            </div>
          </div>
          <p class="bear-line" id="bearLine">先读题目，再看字。速度要快要更要稳。</p>
          <div class="bear-signature"><span>JOKE BEAR</span><i></i><span>你的反应搭子</span></div>
        </div>

        <div class="best-card">
          <span class="best-icon" aria-hidden="true">${icon('trophy')}</span>
          <div>
            <span class="card-kicker">最佳冲刺</span>
            <p><b id="bestScore">0</b></p>
            <span class="best-note" id="bestNote">完成一轮，就会留下分数。</span>
          </div>
        </div>

        <div class="result-card" id="resultCard" hidden>
          <div class="result-stamp">TIME UP</div>
          <div class="card-heading"><span>本轮结束</span><span class="tiny-note" id="resultDifficulty">标准 · 45 秒</span></div>
          <dl class="result-list">
            <div><dt>得分</dt><dd id="resultScore">0</dd></div>
            <div><dt>答对</dt><dd id="resultCorrect">0 题</dd></div>
            <div><dt>正确率</dt><dd id="resultAccuracy">0%</dd></div>
          </dl>
          <button class="secondary-button" id="again" type="button">再冲一轮</button>
        </div>

        <div class="how-card">
          <div class="card-heading"><span>怎么玩</span><span class="tiny-note">2 种问法</span></div>
          <ol class="how-list">
            <li><span class="how-icon">${icon('palette')}</span><div><b>点字义</b><p>看到「点字义」时，选汉字真正写出的颜色。</p></div></li>
            <li><span class="how-icon">${icon('spark')}</span><div><b>点颜色</b><p>看到「点颜色」时，别管字写什么，只看它身上的墨色。</p></div></li>
            <li><span class="how-icon">${icon('paw')}</span><div><b>错会扣时</b><p id="penaltyHelp">答对加 10 分，答错会少 3 秒；快和准一起要。</p></div></li>
          </ol>
        </div>
      </aside>
    </section>

    <footer class="site-footer">
      <span>${icon('paw')} JOKE BEAR 陪伴练习</span>
      <span>读题，压住冲动，再出手。</span>
    </footer>
    <p id="announcement" class="sr-only" role="status" aria-live="polite" aria-atomic="true"></p>
  </div>
`;
mountPointsPanel('stroop-challenge');

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const game = $('#game');
const choiceButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-choice]'));
const startButton = $<HTMLButtonElement>('#start');
const restartButton = $<HTMLButtonElement>('#restart');
const againButton = $<HTMLButtonElement>('#again');
const soundButton = $<HTMLButtonElement>('#sound');
const bearImg = $<HTMLImageElement>('#bearImg');
const announcement = $('#announcement');
let difficulty: Difficulty = 'standard';
const settings = () => DIFFICULTIES[difficulty];

function readBest(): BestScore | null {
  try {
    return parseBest(localStorage.getItem(difficultyKey(BEST_KEY, difficulty)));
  } catch {
    return null;
  }
}

function writeBest(best: BestScore): void {
  try {
    localStorage.setItem(difficultyKey(BEST_KEY, difficulty), serializeBest(best));
  } catch {
    // Storage is optional.
  }
}

function readSound(): boolean {
  try {
    return localStorage.getItem(SOUND_KEY) !== 'off';
  } catch {
    return true;
  }
}

const state = {
  phase: 'ready' as Phase,
  prompt: null as Prompt | null,
  score: 0,
  correct: 0,
  attempts: 0,
  startedAt: 0,
  endAt: 0,
  remainingMs: ROUND_SECONDS * 1000,
  lastChoice: null as ColorKey | null,
  lastCorrect: null as boolean | null,
  muted: !readSound(),
};

let timer: number | undefined;
let feedbackTimer: number | undefined;
let audio: AudioContext | null = null;

function colorDef(key: ColorKey) {
  return COLORS.find(color => color.key === key)!;
}

function announce(message: string): void {
  announcement.textContent = '';
  window.setTimeout(() => {
    announcement.textContent = message;
  }, 20);
}

function moodFor(): Mood {
  if (state.phase === 'finished') return state.score > 0 ? 'happy' : 'idle';
  if (state.lastCorrect === false) return 'wobble';
  if (state.lastCorrect === true) return 'happy';
  return state.phase === 'playing' ? 'watching' : 'idle';
}

function moodFace(mood: Mood): string {
  const eyes = mood === 'happy'
    ? '<path d="M18 24q6-8 12 0M40 24q6-8 12 0"/>'
    : mood === 'wobble'
      ? '<path d="M18 22l10 5M42 27l10-5"/><circle cx="23" cy="31" r="1.8" fill="currentColor" stroke="none"/><circle cx="47" cy="31" r="1.8" fill="currentColor" stroke="none"/>'
      : mood === 'watching'
        ? '<circle cx="23" cy="26" r="2.8" fill="currentColor" stroke="none"/><circle cx="47" cy="26" r="2.8" fill="currentColor" stroke="none"/><path d="M19 18h8M43 18h8"/>'
        : '<circle cx="23" cy="26" r="2.2" fill="currentColor" stroke="none"/><circle cx="47" cy="26" r="2.2" fill="currentColor" stroke="none"/>';
  const mouth = mood === 'happy'
    ? '<path d="M28 36q7 8 14 0"/>'
    : mood === 'wobble'
      ? '<path d="M29 41q6-6 12 0"/>'
      : mood === 'watching'
        ? '<path d="M32 38h6"/>'
        : '<path d="M30 38q5 4 10 0"/>';
  return `<svg viewBox="0 0 70 52" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${eyes}${mouth}</svg>`;
}

function remainingNow(): number {
  if (state.phase !== 'playing') return state.remainingMs;
  return Math.max(0, state.endAt - performance.now());
}

function statusCopy(): { text: string; tag: string } {
  if (state.phase === 'ready') return { text: '点击开始，先读清楚这一题问什么。', tag: '准备' };
  if (state.phase === 'finished') return { text: '时间到，这一轮结束了。', tag: '结束' };
  return state.prompt?.mode === 'word'
    ? { text: '这一题按字义选颜色。', tag: '点字义' }
    : { text: '这一题按字的墨色选颜色。', tag: '点颜色' };
}

function bearCopy(): string {
  if (state.phase === 'finished') return state.score > 0 ? '这轮结束了。刚才的速度和准头，我都看见了。' : '这一局结束了，先把题目看清，下一轮再来。';
  if (state.lastCorrect === false) return '被骗了一下。别慌，下一题重新读要求。';
  if (state.lastCorrect === true) return '这一下很稳，继续保持。';
  return '先读题目，再看字。速度要快要更要稳。';
}

function renderPrompt(): void {
  if (!state.prompt) {
    $('#modeText').textContent = '--';
    $('#modeHelp').textContent = '开始后显示要求';
    $('#wordMain').textContent = '字';
    $('#wordShadow').textContent = '字';
    $('#wordMain').style.color = '#203e34';
    $('#wordShadow').style.color = 'rgba(32,62,52,0.08)';
    $('#inkDot').style.background = 'rgba(32,62,52,0.12)';
    return;
  }
  const word = colorDef(state.prompt.word);
  const ink = colorDef(state.prompt.ink);
  $('#modeText').textContent = state.prompt.mode === 'word' ? '点字义' : '点颜色';
  $('#modeHelp').textContent = state.prompt.mode === 'word' ? '看汉字写的颜色' : '看字本身的墨色';
  $('#wordMain').textContent = word.label;
  $('#wordShadow').textContent = word.label;
  $('#wordMain').style.color = ink.hex;
  $('#wordShadow').style.color = `${ink.hex}22`;
  $('#inkDot').style.background = ink.hex;
}

function renderBest(): void {
  const best = readBest();
  $('#bestScore').textContent = best ? String(best.score) : '0';
  $('#bestNote').textContent = best
    ? `最高 ${best.score} 分，正确率 ${best.accuracy}%。`
    : '完成一轮，就会留下分数。';
}

function render(): void {
  const status = statusCopy();
  const mood = moodFor();
  const remaining = remainingNow();
  const acc = accuracy(state.correct, state.attempts);
  $('#score').textContent = String(state.score);
  $('#timeLeft').innerHTML = `${(remaining / 1000).toFixed(1)}<small> 秒</small>`;
  $('#accuracyNow').innerHTML = `${acc}<small>%</small>`;
  $('#statusText').textContent = status.text;
  $('#turnTag').textContent = status.tag;
  $('#bearLine').textContent = bearCopy();
  $('#moodFace').innerHTML = moodFace(mood);
  $('#companion').dataset.mood = mood;
  $('#statusLight').dataset.phase = state.phase === 'playing' ? 'playing' : state.phase === 'finished' ? 'complete' : 'idle';
  $('#timeFill').style.width = `${(remaining / (settings().seconds * 1000)) * 100}%`;
  $('#answered').textContent = `答对 ${state.correct} / 作答 ${state.attempts} 题`;
  $<HTMLSelectElement>('#difficulty').disabled = state.phase === 'playing';
  $('#difficultyHelp').textContent = `答错扣 ${settings().penalty} 秒 · 分档纪录`;
  $('#penaltyHelp').textContent = `答对加 10 分，答错少 ${settings().penalty} 秒；准确率 = 答对数 ÷ 作答数。`;
  startButton.querySelector('span')!.textContent = `开始 ${settings().seconds} 秒`;
  $('#resultDifficulty').textContent = `${settings().label} · ${settings().seconds} 秒`;
  game.dataset.phase = state.phase;
  game.dataset.score = String(state.score);
  game.dataset.correct = String(state.correct);
  game.dataset.attempts = String(state.attempts);
  game.dataset.mode = state.prompt?.mode || '';
  game.dataset.word = state.prompt?.word || '';
  game.dataset.ink = state.prompt?.ink || '';
  startButton.hidden = state.phase !== 'ready';
  soundButton.setAttribute('aria-label', state.muted ? '开启音效' : '关闭音效');
  soundButton.setAttribute('aria-pressed', String(!state.muted));
  soundButton.innerHTML = icon(state.muted ? 'muted' : 'sound');
  for (const button of choiceButtons) {
    const key = button.dataset.choice as ColorKey;
    button.disabled = state.phase !== 'playing' || state.lastCorrect !== null;
    button.classList.toggle('is-wrong', state.lastCorrect === false && state.lastChoice === key);
    button.classList.toggle('is-correct', state.lastCorrect === true && state.lastChoice === key);
  }
  renderPrompt();
  renderBest();
}

function ensureAudio(): void {
  if (state.muted) return;
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') void audio.resume();
  } catch {
    state.muted = true;
  }
}

function toneAt(frequency: number, delay: number, duration: number, type: OscillatorType = 'sine', volume = 0.045): void {
  if (state.muted) return;
  ensureAudio();
  if (!audio) return;
  try {
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    const start = audio.currentTime + delay;
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.02);
  } catch {
    // Audio feedback is optional.
  }
}

function stopTimer(): void {
  window.clearInterval(timer);
  timer = undefined;
}

function startTicker(): void {
  stopTimer();
  timer = window.setInterval(() => {
    const remaining = remainingNow();
    $('#timeLeft').innerHTML = `${(remaining / 1000).toFixed(1)}<small> 秒</small>`;
    $('#timeFill').style.width = `${(remaining / (settings().seconds * 1000)) * 100}%`;
    game.dataset.remaining = String(Math.ceil(remaining));
    if (remaining <= 0) finishGame();
  }, 80);
}

function nextPrompt(): void {
  state.prompt = createPrompt();
  state.lastChoice = null;
  state.lastCorrect = null;
  render();
}

function resetRound(): void {
  stopTimer();
  window.clearTimeout(feedbackTimer);
  state.phase = 'ready';
  state.prompt = null;
  state.score = 0;
  state.correct = 0;
  state.attempts = 0;
  state.remainingMs = settings().seconds * 1000;
  state.lastChoice = null;
  state.lastCorrect = null;
  $('#resultCard').hidden = true;
  render();
}

function startGame(): void {
  resetRound();
  state.phase = 'playing';
  state.startedAt = performance.now();
  state.endAt = state.startedAt + settings().seconds * 1000;
  state.remainingMs = settings().seconds * 1000;
  nextPrompt();
  startTicker();
  ensureAudio();
  announce('开始。先读要求，再选颜色。');
}

function finishGame(): void {
  if (state.phase !== 'playing') return;
  awardGamePoints('stroop-challenge', String(Date.now()));
  stopTimer();
  window.clearTimeout(feedbackTimer);
  state.phase = 'finished';
  state.remainingMs = 0;
  const acc = accuracy(state.correct, state.attempts);
  const score: BestScore = { score: state.score, accuracy: acc, finishedAt: Date.now() };
  writeBest(compareBest(score, readBest()));
  $('#resultCard').hidden = false;
  $('#resultScore').textContent = `${state.score} 分`;
  $('#resultCorrect').textContent = `${state.correct} / ${state.attempts} 题`;
  $('#resultAccuracy').textContent = `${acc}%`;
  toneAt(523.25, 0, 0.18, 'sine', 0.04);
  toneAt(392, 0.12, 0.24, 'sine', 0.035);
  render();
  announce(`时间到，得分 ${state.score}，正确率 ${acc}%。`);
}

function answer(choice: ColorKey): void {
  if (state.phase !== 'playing' || !state.prompt || state.lastCorrect !== null) return;
  if (remainingNow() <= 0) { finishGame(); return; }
  const correct = isCorrect(state.prompt, choice);
  state.attempts += 1;
  state.lastChoice = choice;
  state.lastCorrect = correct;

  if (correct) {
    state.correct += 1;
    state.score = applyCorrect(state.score);
    toneAt(540, 0, 0.1, 'sine', 0.03);
  } else {
    const now = performance.now();
    state.endAt = applyPenalty(state.endAt - now, settings().penalty) + now;
    toneAt(130, 0, 0.2, 'triangle', 0.03);
  }

  render();
  announce(correct ? '正确。' : `答错，扣 ${settings().penalty} 秒。`);
  if (remainingNow() <= 0) { finishGame(); return; }

  window.clearTimeout(feedbackTimer);
  feedbackTimer = window.setTimeout(() => {
    if (state.phase === 'playing') nextPrompt();
  }, correct ? settings().correctDelay : settings().wrongDelay);
}

$('#difficulty').addEventListener('change', event => {
  const value = (event.target as HTMLSelectElement).value;
  difficulty = value === 'easy' || value === 'fast' ? value : 'standard';
  resetRound();
});

for (const button of choiceButtons) {
  button.addEventListener('click', () => answer(button.dataset.choice as ColorKey));
}

startButton.addEventListener('click', startGame);
againButton.addEventListener('click', startGame);
restartButton.addEventListener('click', () => {
  resetRound();
  announce('已重新开始。');
  startButton.focus({ preventScroll: true });
});

soundButton.addEventListener('click', () => {
  state.muted = !state.muted;
  try {
    localStorage.setItem(SOUND_KEY, state.muted ? 'off' : 'on');
  } catch {
    // Ignore storage failures.
  }
  if (!state.muted) {
    ensureAudio();
    toneAt(392, 0, 0.18, 'sine', 0.035);
  }
  render();
  announce(state.muted ? '音效已关闭。' : '音效已开启。');
});

window.addEventListener('keydown', event => {
  if (event.key >= '1' && event.key <= '4' && state.phase === 'playing') {
    event.preventDefault();
    answer(COLORS[Number(event.key) - 1].key);
  }
});

bearImg.addEventListener('error', () => {
  bearImg.hidden = true;
  const fallback = bearImg.nextElementSibling;
  if (fallback instanceof SVGElement) fallback.removeAttribute('hidden');
});

window.addEventListener('pagehide', stopTimer);
resetRound();
