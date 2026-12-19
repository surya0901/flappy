# Flappy

**[Live demo](https://surya0901.github.io/flappy/)**

A Flappy Bird style game in Phaser 3. Tap or press space to flap, thread the gaps, and the gaps get narrower as you score.

![Start screen, mid game, and game over](docs/game.png)

```
npm install
npm run dev        # play at the address Vite prints
npm test
npm run build      # production bundle in dist/
```

Built from the [Codédex Phaser tutorial](https://www.codedex.io/projects/build-a-flappy-bird-clone-with-phaser), which uses Phaser's arcade physics and image assets. This version keeps Phaser for drawing, input and scaling, and moves the game itself out of it.

## The game does not know Phaser exists

[`src/logic.js`](src/logic.js) is the whole game: gravity, flapping, pillars, collision, scoring, difficulty. It imports nothing. [`src/main.js`](src/main.js) is the Phaser scene, and each frame it does three things: tells the world how much time passed, reads the world's state, and draws it.

That split is why the rules can be tested without a browser, and tested hard. The last test in the suite is a bot: it flaps whenever the bird is below the middle of the next gap, and it has to score at least 25 on five different courses. If someone changes gravity or the gap size and makes the game impossible, that test fails. No amount of "the bird falls when I do not flap" tests would catch that.

## Details that matter for how it feels

**A flap sets the speed instead of adding to it.** Whatever the bird was doing, a flap gives it the same upward velocity. Every flap rises the same height, which is what makes the timing learnable.

**Round collision.** The bird is tested as a circle against each pillar by finding the closest point on the rectangle and comparing the distance to the radius. A box against box test reports a hit when the bird's corner overlaps a pillar's corner even though the round bird clears it. There is a test for exactly that position. The collision radius is also a little smaller than the drawing, so near misses go the player's way.

**Fixed time step.** Physics advances in slices of 1/120 of a second no matter the frame rate, so the game is the same difficulty on a 60 Hz laptop and a 144 Hz monitor. Elapsed time is capped at a tenth of a second, so switching tabs does not teleport the bird into a pillar.

**Seeded courses.** The random source is passed in. Tests use a seeded generator, so a failing course can be replayed exactly.

**Difficulty ramps to a floor.** The gap shrinks 4 pixels per point from 168 down to 128 and stops there.

**No asset files.** The bird, hills and ground are drawn into textures in code at startup, and the three sound effects are synthesised with the Web Audio API. The hill textures use whole numbers of sine cycles so they tile without a seam, and the three layers scroll at different speeds for depth.

**A short lockout after dying.** Presses are ignored for half a second, so a flap that arrives just after the crash does not skip past your score.

## Layout

```
src/logic.js   rules and physics, no dependencies
src/main.js    Phaser scene: textures, drawing, input, sound
test/          node:test, including the bot
```

The art and names are original. Only the mechanic is borrowed.
