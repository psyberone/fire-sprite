# Fire Sprite: design record

What has been decided, the values that were tuned by hand, what is still open, and what was set aside.
Written 5 December 2026, after the first two days of sketching.

## The idea

You are a fire sprite: a single point throwing sparks, like a sparkler, gentle. The whole point is to move
and make the sparks dance. Like Flower, but far simpler. No story, only something pretty and peaceful.

Two rules that shape everything:

- **Keep it simple.** Prefer ideas that make the one verb (moving) richer over ideas that add new verbs.
- **No AI-generated art or audio assets.** Procedural art is fine. Real data is fine. Sound is a real
  instrument played by a person.

## Decided

### Movement: "Catch"

Drift while you steer. Let go and the sprite swings to a stop a short way ahead, on a spring.
Five feels were compared in the flat sketch (Glide, Drift, Tether, Settle, Catch). Catch won.
What that showed: the long coast was not the fun part. The fun is the release.

| Value | Setting |
|---|---|
| Thrust | 1.3 x top speed per second |
| Drag | 1.1 per second |
| Rest point on release | position + velocity x 0.22 s |
| Spring to the rest point | stiffness 38, damping 3.2 (underdamped) |
| Top speed (plain sketch) | 9 units per second |

Measured from the code, releasing at top speed (about 10.6 units per second):

- The rest point is about 2.3 units ahead.
- The sprite overshoots it by a little over half that distance, about 1.3 units.
- It then swings back and forth, each swing a bit under half the size of the last, and is at rest in
  about 3.4 seconds.

An earlier version of this record said "one visible overshoot". That was wrong: three or four swings are
large enough to see. The tests in `tests/movement.test.ts` pin the real numbers.

### Platform

A web page, written in TypeScript. Chosen over a game engine because the toy already runs there, sharing it
is a link, and testing is ordinary tooling. Gamepads work in browsers too.

### Camera and controls

- Camera sits behind and above the sprite, like a racing game's chase view.
- The camera follows on a soft leash, so a swoop moves the sprite within the frame.
- Control scheme: **Lead**. Movement is relative to the camera, and the camera drifts round behind the
  direction of travel. Chosen over Steer (racing-style turning) and Sidestep (fixed camera). Two people
  tried all three and agreed independently.
- W A S D to move. Space rises and expands. Shift or C dips and shrinks. Ctrl is avoided because Ctrl+W
  closes a browser tab.
- Gamepad support is wanted later. Releasing an analog stick should suit Catch well.

### The sprite

- Sparks idle slowly, with an occasional soft pop.
- Idle jitter is a noise-kicked spring, slowed to 0.7 of its first speed.
- Faster movement throws more sparks, farther, hotter, and stretches them into streaks.
- The glow breathes (see "Breath").

### The place

- Endless desert and scrubland outside Moab, Utah. Very sparse dry scrub and faint grit.
- The clay is nearly colourless at night. Its red only shows inside the sprite's light, so the warm glow
  travels with you.
- Wisps: pale lights drifting at different depths. They breathe slowly, brighten when the sprite is near,
  get carried along by a fast pass and drift home. They also do a structural job: on a clean plain they are
  what tells you that you are moving.
- Chasing wisps turned out to be fun. It is deliberately unrewarded. The moment a wisp can be caught, the
  toy has a goal.
- Peaceful, never eerie: flicker that breathes and never strobes, a dark that is not total, wisps that are
  indifferent or friendly and never flee or follow.

### The sky

- NASA's Deep Star Maps 2020, 8k, wrapped around the camera. It is rendered from star catalogues, not
  photographed, which suits the ethos.
- Seen from Moab: latitude 38.5733 N, local sidereal time 18.27 h, about 11 pm on 30 July.
- The opening view faces south, into the galactic centre. North shows the Big Dipper and Polaris.
- The sky turns at its true rate.
- The credit line must stay on screen (see `CREDITS.md`).

### Tuned values (the current defaults)

```json
{
  "controls": "Lead",
  "sparks": 1.05, "reach": 1.8, "linger": 1, "fall": -0.6, "glow": 0.8,
  "wisps": 1, "scrub": 0.5, "jitter": 0.7, "distance": 4.5, "sky": 1.35,
  "tempo": 60, "breath": 12, "vol": 0.4, "ring": 5, "dwell": 2.5, "sticky": 8, "bed": 0.6, "pad": 0.6
}
```

Three of these are design choices, not only looks:

- `fall: -0.6` makes sparks rise like embers. They no longer land on the clay and glow out. That code
  still exists and never triggers at this setting.
- `sky: 1.35` makes the sky a co-star. At lower values the toy is about the sprite alone.
- `distance: 4.5` brings the camera close and almost level with the sprite.

### Breath

- One slow cycle drives the sprite's glow, its pool of light on the ground, and the return of the open
  chord. The breath in takes two fifths of the cycle, the breath out the rest.
- Tempo is 60 beats per minute. **60 is the floor.** It was chosen as a calm tempo, not for any claimed
  effect on the body.
- A breath is 12 beats, so 12 seconds.

### Sound

The logic is decided. The tones are placeholders.

- Tuning: **FACGCE**. The open strings stack in thirds (F A C E G), so almost any combination is consonant.
- At rest: the open strings, F major 9, strummed at the start of every breath in.
- Setting off: the direction you push picks a zone and strums its chord. A sustain layer holds it until you
  let go. Then the pluck rings out and the open strings return.
- Six heading zones, arranged so neighbours share two notes (the chain of thirds inside the tuning):

  | Heading | Chord |
  |---|---|
  | South, toward the galactic centre | F |
  | South-west | A minor |
  | West and north-west | C |
  | North | E minor |
  | North-east | G |
  | East and south-east | D minor |

- Zone borders are rotated 7.5 degrees so no keyboard direction sits exactly on one. The rough join
  (G to D minor) is at east.
- Each zone has three voicings that rotate, so a return visit never repeats exactly.
- In flight the chord changes only after it has rung for 5 seconds and the new zone has been held for
  2.5 seconds, with an 8 degree sticky border.
- The chord logic ignores the backwards swing at the end of a Catch stop.
- All chord timing (the 5 second ring, the 2.5 second dwell, the 1.2 second re-strum gap) is measured on
  the simulation's clock, not the sound card's.
- The feeling to aim for: **you are on the porch, listening to someone play in the living room.**
- A little delay (one dotted-eighth echo at the tempo) and a little fuzz on the open chord. Both are added
  in the toy, not baked into recordings, so they stay adjustable.
- Target timbre: a warm Telecaster, mic'd through an amp in a room. Warmth comes from the whole chain
  (neck pickup, clean amp, soft touch, distance), not only from the guitar.

### The opening

Fade in on the desert as the last light leaves the sky. A lone campfire dwindles to embers as full dark
arrives and the stars come out. One ember pops up. That is the sprite. The campfire fades away.

## Open questions

- **A fixed time step?** The page steps the rules with the display's frame time. A fixed step with
  interpolated drawing would make play identical on every machine, at the cost of touching the feel.
- **Six zones or eight?** Six fits the chain of thirds. Eight would give every keyboard direction its own
  chord, at the cost of two chords from outside the chain.
- **Which guitar and which microphone position?** To be settled by ear after the test session.
- **Does the campfire fade completely?** A faint ember bed left behind would be the only landmark on the
  plain: a home to return to, and possibly an ending.
- **Fuzz on which layer?** Currently on the open-chord bed. It may have been meant for the sustain layer.
- **Camera height.** The chosen distance puts the camera nearly level with the sprite.
- **How does a held chord sustain?** A strummed chord dies in seconds. The sketch uses a plain synth pad as
  a stand-in for strings.

## Parked ideas

- Light painting: trails that linger, stops as the ink.
- The release rings a chord on piano.
- Wisps as the six strings, sounding when you pass.
- Sparks as high, quiet harmonics.
- Shrink and expand as an in-breath and out-breath you control.
- An echo sprite that replays your last phrase.
- A second player on the same keyboard.
- Invisible weather that bends the sparks.
- Sparkler chemistry: metal salts changing the spark colour.
- A night that passes, ending at first light.
- Drawing the roughly 9,000 naked-eye stars from catalogue data as points.

## Things learned the hard way

- A browser opened from disk cannot give an image to WebGL. Serve the folder.
- The page caps its frame time, so a slow machine runs the simulation slow. One test failed for that
  reason alone.
- Picking the chord from current velocity at the moment of setting off is wrong, because the sprite may
  still be swinging from the last stop. Use the direction being pushed.
- Software guitars cap retuning at two semitones down per string in at least one product, and FACGCE raises
  two strings. A real guitar avoids the problem.
