# Fire Sprite: design record

What has been decided, the values that were tuned by hand, what is still open, and what was set aside.
Written 5 December 2026, after the first two days of sketching. Updated 6 December 2026.

## The idea

You are a fire sprite: a single point throwing sparks, like a sparkler, gentle. The whole point is to move
and make the sparks dance. Like Flower, but far simpler. No story, only something pretty and peaceful.

Three rules that shape everything:

- **Keep it simple.** Prefer ideas that make the one verb (moving) richer over ideas that add new verbs.
- **No AI-generated art or audio assets.** Art and sound made by code at runtime are fine. Real data is
  fine. In the game, sound is real instruments played by a person.
- **Say plainly how it was made.** The ideas and the decisions are Michael's. The code was written by an AI
  assistant (Claude) in conversation with him. Neither half of that is hidden.

## Decided

### Movement: "Catch"

Drift while you steer. Let go and the sprite swings to a stop a short way ahead, on a spring.
Five feels were compared in the flat sketch (Glide, Drift, Tether, Settle, Catch). Catch won.
What that showed: the long coast was not the fun part. The fun is the release.

| Value | Setting |
|---|---|
| Speed scale | 9. The code calls this `maxSpeed`, which is misleading: it is a scale, not a cap |
| Thrust | 1.3 x the speed scale per second |
| Drag | 1.1 per second |
| Cruising speed | About 10.5 units per second at 60 frames a second (thrust over drag, times the scale) |
| Speed limit | 1.6 x the speed scale, 14.4 units per second. Ordinary play peaks at about 13.5, in the lunge of a stop |
| Rest point on release | position + velocity x 0.22 s |
| Spring to the rest point | stiffness 38, damping 3.2 (underdamped) |

Measured from the code, releasing at cruising speed:

- The rest point is about 2.3 units ahead.
- The sprite overshoots it by a little over half that distance, about 1.3 units.
- It then swings back and forth, each swing a bit under half the size of the last, and is at rest in
  about 3.4 seconds.

An earlier version of this record said "one visible overshoot". That was wrong: three or four swings are
large enough to see. The tests in `tests/movement.test.ts` pin the real numbers.

### Platform

A web page, written in TypeScript. Chosen over a game engine because the toy already runs there, sharing it
is a link, and testing is ordinary tooling. Gamepads work in browsers too.

This is the toy's platform. The game's platform is not decided (see "The game").

### The toy and the game

Decided 6 December. These are two separate things.

- **The toy** is this web page. It is free and it stays a sandbox: a playground to keep for good. Every
  setting gets exposed for anyone to play with, including the ones that are fixed in the code today, with
  ranges wide enough to see what happens when everything is turned up to 11. The values tuned by hand stay
  as the defaults and as the reset.
- **The game** is a separate, later piece of work. It is on the roadmap and not started. It is meant to be
  more serious than "here is a thing, pay me money", and it will take time and resources. That is where the
  investment in graphics, sound and design goes.

Why split them: the game can leave cleanly, and the toy never has to grow up.

What belongs to which, decided 6 December:

| | The toy | The game |
|---|---|---|
| Sound | Tones synthesized by code. This is its sound for good, not a stand-in | Real instruments through real amps, with real room noise |
| Name | Fire Sprite | Open. See "Title" |
| The Moab trip and its recordings | No | Yes |
| Processing after recording | Does not apply | On the computer, with industry-standard tools |

The toy is the inspiration and the playground. A private copy of it is still the place to audition
recordings against the chord wheel. They are not published in it.

Exposed in the tuning panel today: sparks, reach, linger, fall, glow, wisps, scrub, idle jitter, camera
distance, sky brightness, the sprite's three heights, tempo, beats per breath, the sound's levels, and three
of the chord settings (how long a strum rings, the sticky border, the beats in a bar, the level of the
muted note). Not exposed yet: the movement feel (speed,
thrust, drag, the Catch spring), the rest of the chord wheel (the re-strum gap, the flight speed threshold,
the wheel's rotation), colours and spark temperatures.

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
  "low": 1, "float": 3, "high": 5,
  "tempo": 60, "breath": 12, "vol": 0.4, "ring": 5, "sticky": 8, "bar": 3, "again": 4, "ghost": 0.06, "muffle": 350,
  "bed": 0.6, "pad": 0.6
}
```

Three of these are design choices, not only looks:

- `fall: -0.6` makes sparks rise like embers. They no longer land on the clay and glow out. That code
  still exists and never triggers at this setting.
- `sky: 1.35` makes the sky a co-star. At lower values the toy is about the sprite alone.
- `distance: 4.5` brings the camera close and almost level with the sprite.

`low`, `float` and `high` are the sprite's heights in feet: where Shift dips to, where it floats, and where
Space rises to. The 1 ft to 5 ft range is Michael's. The float height of 3 ft is a suggestion that has not
been tuned by feel yet. Before 6 December these were fixed in the code at about 1.6 ft, 4.1 ft and 8.2 ft.

### Breath

- One slow cycle drives the sprite's glow, its pool of light on the ground, and the return of the open
  chord. The breath in takes two fifths of the cycle, the breath out the rest.
- Tempo is 60 beats per minute. **60 is the floor.** It was chosen as a calm tempo, not for any claimed
  effect on the body.
- A breath is 12 beats, so 12 seconds.

### Sound

The logic is decided and is shared by the toy and the game. In the toy the tones are synthesized by code,
and they stay that way. The real guitar described below belongs to the game.

- Tuning: **FACGCE**. The open strings stack in thirds (F A C E G), so almost any combination is consonant.
- At rest: the open strings, F major 9, strummed at the start of every breath in.
- Moving: the direction you travel picks a zone, and so a chord. A strummed chord is held by a sustain layer
  until you let go. Then the pluck rings out and the open strings return. When the strum comes is the
  guitarist's business: see "The guitarist counts in three" below.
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
- The chord logic ignores the backwards swing at the end of a Catch stop, and the leftover drift when you
  reverse: until the sprite is really going the way it is pushed, the push is what counts.
- **The guitarist counts in three, and only changes anything on a 1.** Decided 6 December. The breath is
  twelve beats, so it is four bars of 3/4: a slow waltz at 60 beats per minute. What the player does is a
  request, and the guitarist answers on the next 1. They are calm. They are not in a hurry.
  - **The hand moves.** On a 1, if the sprite is travelling in a different zone from the shape the hand is
    on, the hand moves to the new shape. While the old chord is still ringing, that is all: you hear a quiet,
    muted eighth note of the new chord behind the old one, and the old one rings on.
  - **The guitarist strums.** On a 1, if a strum has been asked for and the hand is already on the right
    shape, they strum it. So after a change of direction the earliest sequence is: hand moves on one 1,
    strum on the next.
  - **With nothing ringing there is nothing to protect**, so the hand moves and strums on the same 1.
  - **Who asks for a strum.** The first movement from rest, with any key. After that, W or S in Lead and
    Steer, where A and D mostly turn you. In Sidestep all four keys ask. A press is remembered until it is
    played.
  - **Holding a strum key keeps the guitarist playing, unhurried.** While W or S is down (any of the four
    in Sidestep), the chord is strummed again every four bars, walking through that zone's voicings. That is
    once a breath: let the chord decay, breathe, strum. Holding forward is playing the chords of the zone
    you are in. The number of bars is a setting. A new chord after the hand moves does not wait those bars,
    and neither does a fresh press. Let the key go and the strumming stops, even if you are still
    travelling.
  - The muted note as the hand moves is very quiet and muffled: the brightness is filtered off and it
    fades in so the pick is not heard. Its level and how muffled it is are settings. It goes to the room
    but not through the delay, so it is heard once. With the echo on it, it read as several notes.
  - A chord counts as still ringing while it is held, for 5 seconds after a strum, and for 2 seconds after
    it is let go.
  - Strumming the same shape again takes that zone's next voicing.
  - The border between zones is sticky by 8 degrees.
  - The line at the top of the page follows the guitarist: what is sounding, where the hand is, and whether
    a strum is coming.
  - The number of beats in a bar is a setting. At 1, everything lands on any beat.
  - How we got here, all on 6 December. Found by playing: W, S, W, S strummed each chord over the last, and
    opposite directions are the two chords on the wheel with no notes in common. Tried and dropped: sliding
    the sounding notes to the new chord (the guitarist reacting to the player); then timers, a 5 second
    ring and a 2.5 second dwell before any change (it worked, but the timing did not fit any bar). Writing
    one held chord out as sheet music showed that six beats is two bars of 3/4. The earlier versions are in
    the history of pull request 4.
- All chord timing is measured on the simulation's clock, not the sound card's.
- The feeling to aim for: **you are on the porch, listening to someone play in the living room.**
- A little delay (one dotted-eighth echo at the tempo) and a little fuzz on the open chord. In the toy both
  are synthesized and adjustable. For the game they are added after recording, not baked into the takes.
- Target timbre for the game: a warm Telecaster, mic'd through an amp in a room. Warmth comes from the whole
  chain (neck pickup, clean amp, soft touch, distance), not only from the guitar.

### The opening

Fade in on the desert as the last light leaves the sky. A lone campfire dwindles to embers as full dark
arrives and the stars come out. One ember pops up. That is the sprite. The campfire fades away.

## Open questions

- **A fixed time step?** The page steps the rules with the display's frame time. A fixed step with
  interpolated drawing would make play identical on every machine, at the cost of touching the feel.
- **Six zones or eight?** Six fits the chain of thirds. Eight would give every keyboard direction its own
  chord, at the cost of two chords from outside the chain.
- **Which guitar and which microphone position?** A question for the game, to be settled by ear after the
  test session. Candidates: a second-hand Telecaster, still to be found, and a Fender Tim Armstrong
  acoustic-electric that may already be in the family. Whatever is used needs a working neck pickup and has
  to hold FACGCE, which raises two strings above standard.
- **Does the campfire fade completely?** A faint ember bed left behind would be the only landmark on the
  plain: a home to return to, and possibly an ending.
- **Fuzz on which layer?** Currently on the open-chord bed. It may have been meant for the sustain layer.
- **Camera height.** The chosen distance puts the camera nearly level with the sprite.
- **How does a held chord sustain?** A strummed chord dies in seconds. The sketch uses a plain synth pad as
  a stand-in for strings.
- **The sprite's float height.** The three heights are sliders now, each from a quarter of a foot to 12 ft.
  The range for our own tuning is agreed: about 1 ft at the lowest and 5 ft at the highest. Lower than that
  starts to feel like racing, or like miniatures. The float default of 3 ft is provisional until it has
  been tuned by feel.
- **Do the toy and the game share code?** The recordings, the name and the trip are settled (see "The toy
  and the game"). Whether the game builds on the toy's tested core or starts fresh is not.
- **Which chords belong opposite each other?** Opposite zones share no notes. With the calm guitarist that
  no longer clashes, but the pairs were never chosen by ear. At the guitar: hold one shape, let it ring,
  move to the other, and strum. Which pairs are worth having across the wheel?
- **Is a bar too long to wait?** At 60 beats per minute the first strum can be up to three seconds after
  setting off, and a change of chord takes a bar more. The "beats in a bar" slider is there to find out by
  feel.
- **Can a strum be starved?** While the sprite keeps turning, each 1 finds it in a new zone, so the hand
  moves again and the strum is put off. In Lead, holding S makes the sprite arc, and in one test the strum
  came 12 seconds after the key. It may be right (you get the strum when you settle on a direction) or it
  may feel broken. Not yet judged by ear.
- **Should the sustain layer let go between held strums?** The request was to let the chord decay fully
  before the next strum. The pluck does decay, but the sustain layer holds the chord for as long as the
  sprite is moving, so there is no real quiet. Setting "Sustain layer" to 0 shows what full decay sounds
  like. If that is the sound, the layer should fade with the strum instead of holding.
- **Should a remembered strum ever be forgotten?** A press is kept until it is played, even if the player
  has stopped. That can put a strum several seconds after the sprite came to rest.
- **Where does processing stop?** Many current audio tools include features that generate or rebuild sound
  (noise removal, "enhance", automatic mastering). Which of those are acceptable under the first rule has
  not been discussed. Raised by Claude, not yet answered.
- **Do the design limits hold in the sandbox?** The 60 beats per minute floor is a rule for our own tuning.
  Whether a visitor may go below it is not decided.

## The game (parked)

Parked by Michael on 5 December. Nothing here is built. It is written down so it is not lost.

One night, in real time.

- It runs from last light to first light at the pace of a real night.
- It plays continuously. There is no pausing and no resuming. "If you want to see the sunrise you have to
  earn it."
- The campfire is home, and it has a pull that is tied to the light. As the light fades the spark escapes.
  As dawn approaches the fire pulls the spark back.
- That needs more of a fixed map than the toy's endless plain. Probably acceptable.
- It is likely more than a browser game. Steam has been discussed as its home.
- It is closer to an art piece than to a product.

Sound for it:

- Real instruments through real amps in a real room, room noise included. Processing afterwards is done on
  the computer with industry-standard tools.
- The session needs a script, not a list of chords. The waltz rule means recording placings (the muted
  note as the hand lands), strums over a ringing chord, re-strums and ring-outs, in time. To be written
  later.
- The guitar test session (`docs/recording-session.md`) is early work on the game. It depends on when the
  player is free and on having the right instruments, and it has no deadline.
- One uninterrupted night of ambience, recorded outside Moab. Two microphones on one sandbagged stand: one
  near the ground, because that is where the sprite spends most of its time, and one about 5 ft up. Wind
  covers on both. The equipment can be rented.
- The sky in the game would be set to the night that was recorded.

## Title

"Fire Sprite" is the toy's name and stays the toy's name. It is also the working title of the game, whose
real title is open. Everything below is about the game.

- **"Ember" has the right feel.** It is slow, warm and low, and it evokes the calm this is going for. In the
  opening the player is, literally, an ember leaving the fire.
- **The bare word is crowded.** A role-playing game with exactly that title has been on Steam since 2016,
  there are trademark filings on the word for game software, and several studios and a JavaScript framework
  use it. Checked 5 December 2026. Which filings are still live was not checked.
- **Direction one: "Ember" plus a second word.** Floated, none checked for collisions: Ember Hour, Slow
  Ember, Lone Ember, Ember Drifting, An Ember Outside Moab.
- **Direction two, Michael's preferred one if it can be done properly: a word or phrase in the local Ute
  dialect** that an English speaker can say comfortably.
  - It is asked for, not taken from a dictionary. The approach goes through a tribe's language or cultural
    program, with something playable to show.
  - Their time is paid for. The credit is worded the way they want. The spelling and the pronunciation are
    theirs to settle. A recording of a speaker saying the word, with permission, would fit the rule about
    real recordings.
  - It also recognizes whose land the piece is set on. How that is worded is theirs to shape as well.
  - It is a choice, and it is one they can say no to. If there is resistance, there is no going round it.
  - Which Ute tribe has the closest tie to the Moab area is a question to ask them, not one to assume.
  - Suggested and not yet agreed: unease from anyone with standing counts as a no.
- The repository keeps the name `fire-sprite` whatever the title becomes.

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
- A night that passes, ending at first light. This grew into "The game", above.
- Drawing the roughly 9,000 naked-eye stars from catalogue data as points.

## Things learned the hard way

- A browser opened from disk cannot give an image to WebGL. Serve the folder.
- The page caps its frame time, so a slow machine runs the simulation slow. One test failed for that
  reason alone.
- The Catch gives the sprite a short forward lunge when you let go. Set off again before the lunge is over
  and the extra speed is kept. Tap four or more times a second and it compounds without end: the sprite
  left at millions of units a second. Found on 6 December by clicking fast on the sky. A speed limit just
  above the fastest ordinary lunge stops it and changes nothing else.
- Arranging the wheel so neighbours share two notes means opposite zones share none. A reversal is the
  harshest change the wheel can make, and it is also the easiest one to do by accident.
- Picking the chord from current velocity at the moment of setting off is wrong, because the sprite may
  still be swinging from the last stop. Use the direction being pushed.
- Software guitars cap retuning at two semitones down per string in at least one product, and FACGCE raises
  two strings. A real guitar avoids the problem.
