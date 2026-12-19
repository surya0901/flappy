import Phaser from 'phaser';
import { BIRD_X, GROUND, HEIGHT, PIPE_W, WIDTH, World, advance } from './logic.js';

const SKY = 0x1d2b3a;
const PILLAR = 0x2f6f73;
const PILLAR_EDGE = 0x8fd0c4;
const EARTH = 0x12202b;
const BEST_KEY = 'flappy:best';

class Play extends Phaser.Scene {
  create() {
    this.world = new World();
    this.carry = 0;
    this.best = readBest();
    this.audio = null;

    this.makeTextures();

    // Three layers of hills that scroll at different speeds for depth.
    this.hills = [0.15, 0.3, 0.55].map((speed, i) => {
      const layer = this.add.tileSprite(0, GROUND, WIDTH, 120, `hills${i}`).setOrigin(0, 1);
      layer.speed = speed;
      return layer;
    });

    // One Graphics object redrawn each frame is simpler than pooling sprites
    // for pillars whose heights all differ, and there are never more than four.
    this.pillars = this.add.graphics();
    this.ground = this.add.tileSprite(0, GROUND, WIDTH, HEIGHT - GROUND, 'ground').setOrigin(0, 0);
    this.bird = this.add.image(BIRD_X, 0, 'bird');

    const text = { fontFamily: 'ui-monospace, Menlo, Consolas, monospace', color: '#f4efe4' };
    this.scoreText = this.add.text(WIDTH / 2, 70, '0', { ...text, fontSize: '56px', fontStyle: 'bold' }).setOrigin(0.5);
    this.hint = this.add.text(WIDTH / 2, HEIGHT * 0.62, '', { ...text, fontSize: '16px', align: 'center', lineSpacing: 6 }).setOrigin(0.5);

    const act = () => this.onPress();
    this.input.on('pointerdown', act);
    this.input.keyboard.on('keydown-SPACE', act);
    this.input.keyboard.on('keydown-UP', act);
  }

  // Every image is drawn in code, so the game ships with no asset files.
  makeTextures() {
    const g = this.make.graphics({ add: false });

    g.fillStyle(0xf2b233).fillCircle(18, 16, 14);
    g.fillStyle(0xd98a1f).fillTriangle(4, 14, 18, 18, 8, 26);          // wing
    g.fillStyle(0xf4efe4).fillCircle(24, 11, 5);
    g.fillStyle(0x16202a).fillCircle(25, 11, 2.2);
    g.fillStyle(0xe2553d).fillTriangle(30, 14, 40, 18, 30, 22);        // beak
    g.generateTexture('bird', 42, 32);
    g.clear();

    [0x24374a, 0x2a4256, 0x314d62].forEach((colour, i) => {
      g.fillStyle(colour);
      const width = 240;
      g.beginPath();
      g.moveTo(0, 120);
      for (let x = 0; x <= width; x += 4) {
        // Whole numbers of sine cycles across the width, so the texture tiles with no seam.
        const y = 70 - i * 14 + Math.sin((x / width) * Math.PI * 2 * (i + 1)) * (16 - i * 3) + Math.sin((x / width) * Math.PI * 2 * 3) * 5;
        g.lineTo(x, y);
      }
      g.lineTo(width, 120);
      g.closePath();
      g.fillPath();
      g.generateTexture(`hills${i}`, width, 120);
      g.clear();
    });

    g.fillStyle(EARTH).fillRect(0, 0, 24, 80);
    g.fillStyle(0x3d5a4a).fillRect(0, 0, 24, 6);
    g.fillStyle(0x1b2d3a).fillRect(0, 14, 12, 3).fillRect(12, 30, 12, 3);
    g.generateTexture('ground', 24, 80);
    g.destroy();
  }

  onPress() {
    // Browsers only allow sound after a user gesture, so the audio context is made here.
    this.audio ??= new (window.AudioContext || window.webkitAudioContext)();
    if (this.world.state === 'dead') {
      // Ignore presses for a moment after dying, so a late flap does not skip the score.
      if (this.time.now - this.diedAt > 500) this.world.reset();
      return;
    }
    this.world.flap();
  }

  update(_time, delta) {
    const world = this.world;
    this.carry = advance(world, this.carry, delta / 1000);

    for (const event of world.events) this.onEvent(event);
    world.events.length = 0;

    this.bird.y = world.bird.y;
    // Tilt with vertical speed: nose up after a flap, diving when falling.
    this.bird.rotation = Phaser.Math.Clamp(world.bird.vy / 700, -0.45, 1.2);

    for (const layer of this.hills) layer.tilePositionX = world.distance * layer.speed;
    this.ground.tilePositionX = world.distance;

    const g = this.pillars.clear();
    for (const pipe of world.pipes) {
      g.fillStyle(PILLAR);
      g.fillRect(pipe.x, 0, PIPE_W, pipe.top);
      g.fillRect(pipe.x, pipe.bottom, PIPE_W, GROUND - pipe.bottom);
      g.fillStyle(PILLAR_EDGE);
      g.fillRect(pipe.x - 4, pipe.top - 14, PIPE_W + 8, 14);
      g.fillRect(pipe.x - 4, pipe.bottom, PIPE_W + 8, 14);
      g.fillStyle(0x245a5e);
      g.fillRect(pipe.x + PIPE_W - 10, 0, 10, pipe.top - 14);
      g.fillRect(pipe.x + PIPE_W - 10, pipe.bottom + 14, 10, GROUND - pipe.bottom - 14);
    }

    this.scoreText.setText(String(world.score));
    this.hint.setText(
      world.state === 'ready' ? 'tap or press space'
        : world.state === 'dead' ? `best ${this.best}\n\ntap to try again`
          : '',
    );
  }

  onEvent(event) {
    if (event === 'flap') this.beep(520, 0.07, 'square', 0.05);
    if (event === 'score') this.beep(880, 0.1, 'sine', 0.1);
    if (event === 'hit') {
      this.beep(140, 0.3, 'sawtooth', 0.12);
      this.cameras.main.shake(160, 0.012);
      this.diedAt = this.time.now;
      if (this.world.score > this.best) {
        this.best = this.world.score;
        writeBest(this.best);
      }
    }
  }

  // Sound effects are synthesised, again so there are no files to load.
  beep(frequency, seconds, type, volume) {
    if (!this.audio) return;
    const now = this.audio.currentTime;
    const osc = this.audio.createOscillator();
    const gain = this.audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, now);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    osc.connect(gain).connect(this.audio.destination);
    osc.start(now);
    osc.stop(now + seconds);
  }
}

function readBest() {
  try {
    return Number(localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0;
  }
}

function writeBest(value) {
  try {
    localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Private mode. The best score just will not persist.
  }
}

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: WIDTH,
  height: HEIGHT,
  backgroundColor: SKY,
  // The game is always simulated at 360 x 640 and scaled to fit the window.
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [Play],
});

// In development only, expose the game so a browser test can drive it.
if (import.meta.env.DEV) window.__flappy = game;
