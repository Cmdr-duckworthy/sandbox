# Pixel Tide

A 3D pixel-art beach for the browser. Dig, pile and wet the sand, mould towers and walls, cut moats, open sluice gates, and watch the tide reshape it all. There are no timers and no way to lose. Works on a computer or a phone.

Play it at https://cmdr-duckworthy.github.io/sandbox/

![A sandcastle beside the sea at sunset](public/preview.png)

## Controls

| Computer | Action |
| --- | --- |
| Left drag | Use the tool |
| Right drag | Turn and tilt |
| Wheel | Zoom, from the whole beach to single grains |
| W A S D or arrows | Move (Shift for faster) |
| Q / E | Turn |
| 1 to 9 | Pick a tool (again to put it away) |
| 0 | Empty hand |
| [ / ] | Smaller or bigger |
| R | Rotate decor |
| Z | Undo |
| P | Photo mode |
| M or Esc | Menu |

On a phone, one finger uses the tool. Two fingers move the view, pinch to zoom and twist to turn. The arrow button at the top changes the tilt.

## How it works

- Dry sand slumps. Damp sand holds a slope, and packed sand (towers, walls, smoothed sand) stands upright until water washes at its foot.
- Water flows, pools and carries loose sand with it. Waves come in from the open sea, and now and then a big breaker spills, plunges, collapses or surges up the beach and takes castles with it. High tide lets them reach further. The tide goes up and down by itself unless you hold it in the menu.
- To draw a wall, drag from one end to the other. Gates and decor face the way you drag. Tap a gate to open or shut it, and tap decor with the decor tool to pick it up.
- Finds are buried in the sand (look for glints) and wash up on the shore. They become decor, and they unlock tools, decorations and three more beaches. Free build in the menu unlocks everything.
- With an empty hand you can pick up finds and decor without disturbing the sand.
- Each beach is saved in your browser.

## Development

```
npm install
npm run dev
npm test
npm run build
```

`node shots.mjs` takes pictures of the built game at desktop and phone sizes. It needs [Playwright](https://playwright.dev), which is not a dependency.

| File | What is in it |
| --- | --- |
| `src/sim.js` | Sand and water. No graphics, so `test.js` runs it in Node |
| `src/beaches.js` | The shape of each beach |
| `src/ground.js` | Drawing sand and sea |
| `src/props.js` | Finds, decor, tools and scenery |
| `src/tools.js` | What each tool does, previews and undo |
| `src/render.js`, `src/clouds.js` | The look, from [Pixel jet](https://github.com/Cmdr-duckworthy/pixel-jet) |

Pushing to `main` tests, builds and deploys to GitHub Pages.
