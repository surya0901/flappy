// The whole game, with no Phaser in it. Phaser draws what this says and
// passes in "the player pressed flap". Because nothing here touches a canvas
// or a clock, it can be run thousands of frames a second in a test, and a
// test can even play the game (see test/logic.test.js).
//
// Units are pixels and seconds. y grows downward.

export const WIDTH = 360;
export const HEIGHT = 640;
export const GROUND = 560;        // y of the top of the ground strip
export const STEP = 1 / 120;      // fixed simulation step

export const BIRD_X = 96;
export const BIRD_R = 13;         // collision radius, a little smaller than the sprite: near misses should feel fair
export const GRAVITY = 1500;
export const FLAP = -430;         // upward speed set by a flap
export const MAX_FALL = 620;

export const PIPE_W = 58;
export const PIPE_SPEED = 150;
export const PIPE_EVERY = 210;    // horizontal distance between pipes
export const GAP_START = 168;
export const GAP_MIN = 128;
const MARGIN = 70;                // gaps never start closer than this to the top or the ground

// mulberry32, so a seed reproduces the same course.
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The gap narrows by 4 px per point until it reaches the minimum.
export const gapFor = (score) => Math.max(GAP_MIN, GAP_START - score * 4);

export class World {
  constructor(rand = Math.random) {
    this.rand = rand;
    this.reset();
  }

  reset() {
    this.state = 'ready';         // ready -> playing -> dead
    this.bird = { y: HEIGHT * 0.42, vy: 0 };
    this.pipes = [];
    this.score = 0;
    this.distance = 0;            // total scroll, used by the renderer to move the ground
    this.events = [];             // 'flap' | 'score' | 'hit', drained by the renderer for sound and effects
    this.#spawn(WIDTH + 120);
  }

  #spawn(x) {
    const gap = gapFor(this.score + this.pipes.filter((p) => !p.passed).length);
    const top = MARGIN + this.rand() * (GROUND - 2 * MARGIN - gap);
    this.pipes.push({ x, top, bottom: top + gap, passed: false });
  }

  // Called by the renderer on a tap or key press.
  flap() {
    if (this.state === 'dead') return;
    if (this.state === 'ready') this.state = 'playing';
    // Setting the speed, not adding to it, makes every flap the same height
    // no matter how fast the bird was falling. That consistency is what makes
    // the game learnable.
    this.bird.vy = FLAP;
    this.events.push('flap');
  }

  // Advance by exactly one STEP.
  step() {
    const { bird } = this;

    if (this.state === 'ready') {
      // Hover gently until the first flap.
      this.distance += PIPE_SPEED * STEP;
      bird.y = HEIGHT * 0.42 + Math.sin(this.distance / 22) * 6;
      return;
    }

    bird.vy = Math.min(MAX_FALL, bird.vy + GRAVITY * STEP);
    bird.y += bird.vy * STEP;

    if (this.state === 'dead') {
      // Keep falling to the ground after a hit, then rest there.
      if (bird.y > GROUND - BIRD_R) {
        bird.y = GROUND - BIRD_R;
        bird.vy = 0;
      }
      return;
    }

    this.distance += PIPE_SPEED * STEP;
    for (const pipe of this.pipes) {
      pipe.x -= PIPE_SPEED * STEP;
      // Score when the bird's centre clears the pipe's right edge, once.
      if (!pipe.passed && pipe.x + PIPE_W < BIRD_X) {
        pipe.passed = true;
        this.score++;
        this.events.push('score');
      }
    }

    // Drop pipes that have left the screen and add new ones on the right.
    if (this.pipes[0].x + PIPE_W < -10) this.pipes.shift();
    const last = this.pipes[this.pipes.length - 1];
    if (last.x <= WIDTH + 120 - PIPE_EVERY) this.#spawn(last.x + PIPE_EVERY);

    if (this.#collides()) {
      this.state = 'dead';
      this.events.push('hit');
      bird.vy = Math.max(bird.vy, 0);
    }
  }

  #collides() {
    const { y } = this.bird;
    if (y + BIRD_R >= GROUND || y - BIRD_R <= 0) return true;
    return this.pipes.some((pipe) => hitsPipe(y, pipe));
  }
}

// Circle against the two rectangles of a pipe. For each rectangle, find the
// point on it closest to the circle's centre. If that point is within one
// radius, they overlap. This handles the corners correctly, where a plain
// box-against-box test would report a hit on thin air.
export function hitsPipe(birdY, pipe) {
  const nearestX = Math.max(pipe.x, Math.min(BIRD_X, pipe.x + PIPE_W));
  const dx = BIRD_X - nearestX;
  if (Math.abs(dx) >= BIRD_R) return false;

  const upperY = Math.min(birdY, pipe.top);          // closest point on the upper pipe (spans 0..top)
  const lowerY = Math.max(birdY, pipe.bottom);       // closest point on the lower pipe (spans bottom..ground)
  const r2 = BIRD_R * BIRD_R;
  return dx * dx + (birdY - upperY) ** 2 < r2 || dx * dx + (birdY - lowerY) ** 2 < r2;
}

// Runs the world in fixed steps for however much real time has passed.
export function advance(world, carry, elapsed) {
  // A long pause (tab hidden) is capped so the bird does not teleport.
  let owed = carry + Math.min(elapsed, 0.1);
  while (owed >= STEP) {
    world.step();
    owed -= STEP;
  }
  return owed;
}
