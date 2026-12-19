import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BIRD_R, BIRD_X, FLAP, GAP_MIN, GAP_START, GROUND, HEIGHT, MAX_FALL, PIPE_EVERY, PIPE_W, STEP, WIDTH,
  World, advance, gapFor, hitsPipe, seeded,
} from '../src/logic.js';

const run = (world, seconds) => { for (let i = 0; i < seconds / STEP; i++) world.step(); };

test('nothing falls until the first flap', () => {
  const world = new World(seeded(1));
  run(world, 3);
  assert.equal(world.state, 'ready');
  assert.ok(Math.abs(world.bird.y - HEIGHT * 0.42) <= 6);
  assert.equal(world.score, 0);
});

test('a flap always sets the same upward speed, whatever came before', () => {
  const world = new World(seeded(1));
  world.flap();
  assert.equal(world.state, 'playing');
  assert.equal(world.bird.vy, FLAP);
  run(world, 0.25);
  assert.notEqual(world.bird.vy, FLAP);
  world.flap();
  assert.equal(world.bird.vy, FLAP);
});

test('falling speed is capped', () => {
  const world = new World(seeded(1));
  world.flap();
  world.pipes.length = 0;
  world.pipes.push({ x: 9999, top: 0, bottom: HEIGHT, passed: false });
  let fastest = 0;
  for (let i = 0; i < 600 && world.state === 'playing'; i++) {
    world.step();
    fastest = Math.max(fastest, world.bird.vy);
  }
  assert.ok(fastest <= MAX_FALL);
});

test('hitting the ground or the ceiling ends the run', () => {
  const fall = new World(seeded(1));
  fall.flap();
  run(fall, 3);
  assert.equal(fall.state, 'dead');
  assert.equal(fall.bird.y, GROUND - BIRD_R, 'comes to rest on the ground');

  const climb = new World(seeded(1));
  for (let i = 0; i < 400 && climb.state !== 'dead'; i++) {
    climb.flap();
    climb.step();
  }
  assert.equal(climb.state, 'dead');
});

test('pipe collision: through the gap is safe, the pipes and their corners are not', () => {
  const pipe = { x: BIRD_X - PIPE_W / 2, top: 200, bottom: 360 };
  assert.equal(hitsPipe(280, pipe), false, 'middle of the gap');
  assert.equal(hitsPipe(200 + BIRD_R, pipe), false, 'just touching the upper pipe is not a hit');
  assert.equal(hitsPipe(200 + BIRD_R - 1, pipe), true);
  assert.equal(hitsPipe(360 - BIRD_R + 1, pipe), true);
  assert.equal(hitsPipe(100, pipe), true, 'inside the upper pipe');

  const far = { x: BIRD_X + BIRD_R + 1, top: 200, bottom: 360 };
  assert.equal(hitsPipe(100, far), false, 'pipe has not reached the bird yet');

  // Corner case. The bird is level with the upper pipe's bottom edge and its
  // bounding box overlaps the pipe's, but the round bird clears the corner.
  const corner = { x: BIRD_X + 10, top: 200, bottom: 360 };
  assert.equal(hitsPipe(210, corner), false);
  assert.equal(hitsPipe(203, corner), true);
});

test('each pipe scores exactly once', () => {
  const world = new World(seeded(3));
  world.flap();
  world.pipes.length = 0;
  world.pipes.push({ x: BIRD_X + 20, top: 0, bottom: GROUND, passed: false }); // a pipe with no walls
  let scored = 0;
  for (let i = 0; i < 200; i++) {
    world.bird.y = 300;
    world.bird.vy = 0;
    world.step();
    scored += world.events.filter((e) => e === 'score').length;
    world.events.length = 0;
  }
  assert.equal(scored, 1);
  assert.equal(world.score, 1);
});

test('pipes keep their spacing and never pile up', () => {
  const world = new World(seeded(5));
  world.flap();
  for (let i = 0; i < 5000; i++) {
    world.bird.y = 300;      // hold the bird in place: this test is about the pipes
    world.bird.vy = 0;
    world.state = 'playing';
    world.step();
    assert.ok(world.pipes.length >= 1 && world.pipes.length <= 4);
    for (let p = 1; p < world.pipes.length; p++) {
      assert.ok(Math.abs(world.pipes[p].x - world.pipes[p - 1].x - PIPE_EVERY) < 1e-6);
    }
  }
});

test('every gap is reachable: inside the playfield and never below the minimum', () => {
  const world = new World(seeded(9));
  world.flap();
  const seen = new Set();
  for (let i = 0; i < 40000; i++) {
    world.bird.y = 300;
    world.bird.vy = 0;
    world.state = 'playing';
    world.step();
    for (const pipe of world.pipes) seen.add(pipe);
  }
  assert.ok(seen.size > 30);
  for (const pipe of seen) {
    assert.ok(pipe.top >= 70 && pipe.bottom <= GROUND - 70);
    assert.ok(pipe.bottom - pipe.top >= GAP_MIN);
  }
});

test('difficulty ramps down to a floor', () => {
  assert.equal(gapFor(0), GAP_START);
  assert.ok(gapFor(5) < gapFor(0));
  assert.equal(gapFor(1000), GAP_MIN);
});

test('same seed, same course', () => {
  const course = (seed) => {
    const world = new World(seeded(seed));
    world.flap();
    const tops = [];
    for (let i = 0; i < 6000; i++) {
      world.bird.y = 300;
      world.bird.vy = 0;
      world.state = 'playing';
      world.step();
      if (!tops.includes(world.pipes.at(-1).top)) tops.push(world.pipes.at(-1).top);
    }
    return tops;
  };
  assert.deepEqual(course(21), course(21));
  assert.notDeepEqual(course(21), course(22));
});

test('nothing moves after death except the bird dropping, and flaps are ignored', () => {
  const world = new World(seeded(1));
  world.flap();
  run(world, 3);
  const pipes = JSON.stringify(world.pipes);
  world.flap();
  run(world, 1);
  assert.equal(world.state, 'dead');
  assert.equal(JSON.stringify(world.pipes), pipes);
});

test('reset starts a clean run', () => {
  const world = new World(seeded(1));
  world.flap();
  run(world, 3);
  world.reset();
  assert.equal(world.state, 'ready');
  assert.equal(world.score, 0);
  assert.equal(world.pipes.length, 1);
});

test('advance converts real time to whole steps and caps long pauses', () => {
  const world = new World(seeded(1));
  let steps = 0;
  world.step = () => steps++;
  const carry = advance(world, 0, STEP * 2.5);
  assert.equal(steps, 2);
  assert.ok(Math.abs(carry - STEP * 0.5) < 1e-9);
  steps = 0;
  advance(world, 0, 60);
  assert.equal(steps, Math.floor(0.1 / STEP + 1e-9));
});

// The strongest check that the numbers add up to a playable game: a simple
// bot that flaps whenever it is below the middle of the next gap.
test('a simple bot can play: the course is beatable', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const world = new World(seeded(seed));
    world.flap();
    for (let i = 0; i < 120 * 90 && world.state === 'playing'; i++) {
      const next = world.pipes.find((p) => p.x + PIPE_W >= BIRD_X - BIRD_R);
      const target = (next.top + next.bottom) / 2 + 22;
      if (world.bird.y > target && world.bird.vy > -80) world.flap();
      world.step();
    }
    assert.ok(world.score >= 25, `seed ${seed}: bot only reached ${world.score}`);
  }
});
