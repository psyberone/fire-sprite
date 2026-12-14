# Fire Sprite

A small, peaceful web toy: a fire sprite drifting under the real night sky. `DESIGN.md`
records every decision and why.

## Checking a change

Run `make setup` once, then `make check`: the type check, the tests for the core rules, and
`web`, which builds the page, serves it, and fetches the page, its script and the sky images.
`make help` lists the words.

## How a change lands

A pull request to `main` whose `check / required` passes; the owner merges it. Nobody pushes to `main` directly.

## Rules for this repository

- All rights reserved (`LICENSE.md`). The sky images and the fonts keep their own terms; the
  sky's credit line stays on screen (`CREDITS.md`).
- No AI-generated art or audio assets. Visuals are drawn and sounds synthesized by code.
