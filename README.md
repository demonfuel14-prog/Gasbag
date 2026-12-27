# Gasbag

A Solana coin launchpad where every coin is a hot-air balloon. It climbs when people buy and sinks when they sell.

Plain HTML, CSS and JavaScript. There is nothing to build or install. The 3D sky is a small WebGL2 engine written for this site (`js/sky.js`).

- **To put it online and turn on real launches, follow [SETUP.md](SETUP.md).**
- Settings live in `config.js`. With `launchConfig` empty, the site runs in practice mode with made-up coins.

| File | What it does |
| --- | --- |
| `config.js` | Your settings |
| `js/app.js`, `js/rules.js` | Pages |
| `js/sky.js`, `js/art.js` | 3D sky and balloon artwork |
| `js/curve.js` | Price maths, matched to the on-chain settings |
| `js/practice.js` | Practice market |
| `js/live.js`, `js/wallet.js` | Real launches and trades through Meteora's Dynamic Bonding Curve program |
| `worker/worker.js` | Cloudflare server for pictures and the Solana connection |
| `tests/` | `node tests/unit.mjs` checks the maths and the server. `tests/ui.cjs` clicks through every page (needs Playwright) |

If you change the numbers in `js/curve.js`, make new launch settings on the owner page. Settings already made on-chain never change.

Fonts: Erica One and National Park, both under the SIL Open Font License (texts in `assets/fonts`).
