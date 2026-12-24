# Reef Blocks

A 10x10 block puzzle under the sea, made for [Tinkerbin](https://tinkerbin.co.uk).

Drag coral pieces onto the seabed. Fill a whole row or column to clear it and set a school of fish free. Clear a row **and** a column with one piece for a turtle bonus, and keep clearing on every move to build a combo. The game ends when none of your three pieces fit.

- **Play:** classic endless game with your best score saved.
- **Daily Reef:** everyone gets the same pieces today, so you can compare scores.
- The end screen shows your score, lines, combo and a reef full of the fish you freed.

Play it at **https://plan2pixel.github.io/reef-blocks/**

## Runs anywhere

- No sign-in, no server, no pop-ups, so it works inside a sandboxed iframe.
- Phone upright, landscape and the 16:9 Tinkerbin player. On touch screens the piece floats above your finger so you can see where it lands.
- Best scores in `localStorage`. Sound waits for your first tap and has a mute button.
- Pause with ❚❚, P or Esc. It pauses by itself when you switch tabs.

## Develop

```bash
npm install
npm run dev
npm run build
```

Vite and TypeScript with no runtime libraries. MIT licence.
