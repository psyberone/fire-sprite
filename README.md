# Fire Sprite

A small, peaceful toy. You are a fire sprite, a gentle sparkler, drifting over the desert outside Moab, Utah,
under the real night sky. There is no story and no goal. You move, and the sparks dance.

Status: a working sketch. The feel, camera, controls, place and sky are decided. The sound logic is decided
and plays on placeholder tones until a real guitar is recorded. See `DESIGN.md` for every decision and why.

## Run it

The sketch is one HTML file plus two sky images. It needs a web server, because browsers will not let a page
opened straight from disk hand an image to the graphics card.

```
cd web
python3 -m http.server 8000
```

Then open http://localhost:8000 and click once to give the page the keyboard and start the sound.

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
| `web/` | The current sketch: `index.html`, `sky-4k.jpg`, `sky-8k.jpg` |
| `sketches/flat-toy/` | The first flat sketch, kept because the Catch feel was found there |
| `tools/convert_starmap.py` | Rebuilds the two sky images from NASA's source file |
| `docs/recording-session.md` | Plan for the guitar test session |
| `DESIGN.md` | Decisions, tuned values, open questions, parked ideas |
| `CREDITS.md` | Sky credit and what it requires |

## Ethos

No AI-generated art or audio assets. Visuals are drawn by code at runtime or come from real data (the star
map). Sound will be a real guitar, recorded by a person.

## Known limits of the sketch

- Everything lives in one file: simulation, drawing, sound and random numbers are tangled together. It cannot
  be unit-tested as it stands. The first step toward a real build is pulling the simulation into a pure core
  with a fixed time step and a seeded random source.
- The tones are synthesized stand-ins. Judge the behaviour, not the timbre.
- It has only been checked in a headless Chromium and in the claude.ai viewer. No other browsers, no phones.
- The lines at the bottom of `index.html` that mention `window.claude` only matter inside the claude.ai
  viewer. They do nothing when served locally.

## Next steps

1. Decide whether this stays a web page or moves into a game engine. Everything after depends on it.
2. Pull the simulation out and write tests that pin the settled behaviour: Catch, the chord zones, the breath.
3. Guitar test session (see `docs/recording-session.md`), then wire recordings in place of the synth.
4. The opening: last light, a campfire dying to embers, one ember lifting off.
