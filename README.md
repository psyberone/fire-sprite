# Fire Sprite

A small, peaceful toy. You are a fire sprite, a gentle sparkler, drifting over the desert outside Moab, Utah,
under the real night sky. There is no story and no goal. You move, and the sparks dance.

Status: a working sketch on its way to a real build. The feel, camera, controls, place and sky are decided.
The sound logic is decided and plays on tones synthesized by code. See `DESIGN.md` for every decision and
why.

This page is the toy. It is free and it is meant to stay a sandbox. A separate, more serious game is on the
roadmap and has not been started. Real instruments, the recordings and a different title belong to that
game, not to this page.

## Run it

```
npm install
npm run dev
```

Open the address it prints and click once to give the page the keyboard and start the sound.

| Command | What it does |
|---|---|
| `npm run dev` | Serves the page with live reload |
| `npm test` | Runs the tests for the core rules |
| `npm run build` | Type-checks, then writes a static site to `dist/` that any web server can host |
| `npm run typecheck` | Type-checks without building |

`make check` verifies the repository, as CI does: it type-checks, runs the tests, builds the page, serves
it, and fetches the page, its script and the sky images. `make setup` installs the exact packages first, and
`make help` lists the rest.

The toy is not open source: all rights are reserved (`LICENSE.md`). The sky images and the fonts keep their
own terms, given in `CREDITS.md`.

The page must come from a web server. Browsers will not let a page opened straight from disk hand an image
to the graphics card, so the sky would be missing.

## Controls

| Key | What it does |
|---|---|
| W A S D | Move. Let go and the sprite swings to a stop |
| Space | Rise and expand |
| Shift (or C) | Dip and shrink |
| 1 2 3 | Camera and control scheme: Steer, Sidestep, Lead (Lead is the chosen one) |
| M | Sound on and off |
| T | Tuning panel. "Copy settings" gives you the current values as JSON |

## Layout

| Path | What is there |
|---|---|
| `src/core/` | The rules, as pure TypeScript: movement and Catch, the chord zones, the breath, the sprite's height |
| `tests/` | Tests that pin those rules |
| `web/index.html` | The page: drawing, sound, input and the tuning panel. It calls the core |
| `web/public/` | The two sky images, served as they are |
| `sketches/flat-toy/` | The first flat sketch, kept because the Catch feel was found there |
| `tools/convert_starmap.py` | Rebuilds the two sky images from NASA's source file |
| `docs/recording-session.md` | Plan for the guitar test session, which is early work on the game |
| `DESIGN.md` | Decisions, tuned values, open questions, parked ideas |
| `CREDITS.md` | Sky credit and what it requires |

## How it is put together

The core is a set of pure functions of state, input and a time step. It has no clock, no randomness and no
DOM, so the same inputs always give the same result and it can be tested like any other code.

- `movement.ts` advances the sprite and the camera's follow.
- `chords.ts` decides which chord sounds and when, and reports that as events. It makes no sound. The
  guitarist counts in three and only changes anything on a 1: the hand moves to a new shape, or it strums.
- `breath.ts` is the slow cycle behind the glow and the return of the open chord.
- `height.ts` turns the three height settings and the rise and dip keys into the sprite's height.

The page owns everything that cannot be pure. Each frame it reads the keyboard, calls the core, turns chord
events into sound, and draws.

## Ethos

No AI-generated art or audio assets. Visuals are drawn by code at runtime or come from real data (the star
map). Sound in the toy is synthesized by code. The game will use real instruments, played and recorded by a
person.

The ideas and the decisions are Michael's. The code was written by an AI assistant (Claude) in conversation
with him.

## Review standard

This project is exempt from the Five Gates, the review rubric its author holds his other projects to. It is
exempt as a project below that standard, and it makes no claim to have passed the gates.

What is known to be missing:

- The tests were written after the code, not before it.
- Branch coverage and mutation score have not been measured.
- No independent reviewer has scored any change. Pull requests merge on the author's own review.

## Known limits

- Only movement, chords, breath and height are in the core. Sparks, wisps, the idle jitter, drawing and sound are
  still inline in the page and still use `Math.random`, so they are not tested.
- The page steps the core with the display's frame time, capped at 33 ms. The core gives nearly the same
  result at any step (a test checks 60 against 120 steps a second), but a machine slower than 30 frames a
  second runs the toy in slow motion. A fixed step with interpolated drawing is a later decision.
- Nothing tests the page itself. It has been run in a headless Chromium and seen in the claude.ai viewer.
  No other browsers, no phones.
- The tones are synthesized, and that is the toy's sound. Nobody has tuned them as a finished instrument.
- The lines at the bottom of `index.html` that mention `window.claude` only matter inside the claude.ai
  viewer. They do nothing here.

## Next steps

1. Open up the sandbox: expose the settings that are still fixed in the code, starting with the movement
   feel, and widen the ranges.
2. Move sparks, wisps and jitter into the core behind a seeded random source.
3. Move the page's script into typed modules, and add a test that drives the page in a browser.
4. The opening: last light, a campfire dying to embers, one ember lifting off.

For the game, later and with no deadline: the guitar test session (see `docs/recording-session.md`).
