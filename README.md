# PrimSieb Mobile

A science playground for the phone: watch a star live and die, fly through the solar system, bend light around a black hole, and benchmark your device with prime numbers. Built with TypeScript, WebGL2 and Capacitor, in German and English.

![Eight stars rendered by the star-life page, including a young Sun, a red dwarf, a red giant and a protostar](docs/star-activity.jpg)

## What is inside

- **Star life** – a stellar model from brown dwarfs to stars of several hundred solar masses. Radius, temperature, colour, convection, spots, flares, corona and wind are all derived from the star's inner state, not animated separately. Includes an HR diagram, star clusters and the element yield at the end.
- **Solar system** – planets, moons and small bodies on real orbits (JPL elements), space missions, known stars in the sky, and the future of the Sun.
- **Singularity** – a ray-traced black hole on the GPU.
- **Benchmarks** – prime sieve (CPU), matrix maths (GPU), memory, and a full device check with a score.
- **Games** – small prime-number games and *Sternenfall*, a roguelike with slot-machine combat.
- **Math lab, number checker, leaderboard** – pi, Fibonacci, n-body, Collatz, Miller-Rabin.

## Install on an iPhone

Every push to `main` builds an unsigned IPA with GitHub Actions (artifact `PrimSieb-iPhone-ipa`). Sideload it with a tool such as Sideloadly. The steps are in [IPHONE_SIDELOAD.md](IPHONE_SIDELOAD.md) (German).

Android: `npm run android`, then open the `android` folder in Android Studio. See [STORE_ANLEITUNG.md](STORE_ANLEITUNG.md) (German).

## Development

Requires Node.js 22.

```sh
npm install
npm run dev      # local dev server
npm run build    # type check + production build
npm run ios      # build and sync the iOS project (needs a Mac to compile)
npm run android  # build and sync the Android project
```

The worldwide leaderboard is optional. To use it, deploy the Cloudflare Worker in `server/` (see `server/ANLEITUNG.md`) and copy `.env.example` to `.env`. Never commit `.env` or signing keys.

## Contribute

New here? Pick a [good first issue](https://github.com/clean09/prim-ipa/labels/good%20first%20issue) or a [help wanted](https://github.com/clean09/prim-ipa/labels/help%20wanted) task and read [CONTRIBUTING.md](CONTRIBUTING.md).

## Licence

The source code is released under the [MIT Licence](LICENSE).

Third-party content in `public/` keeps its own licence and is **not** covered by MIT:

| Content | Source | Licence |
| --- | --- | --- |
| Planet maps and Milky Way (`public/solar/tex`) | Solar System Scope | CC BY 4.0 |
| Star catalogue (`public/solar/tex/bsc5.bin`) | Yale Bright Star Catalogue, 5th ed. | public data |
| Sky backgrounds (`public/sf/img/sky_*`) | NASA photographs, recoloured | public domain (NASA media guidelines) |
| Textures (`public/sf/img`) | Poly Haven | CC0 |
| Music and sound effects (`public/sf/music`, `public/sf/sfx`) | OpenGameArt.org, per-file list in [CREDITS.md](CREDITS.md) | CC0 |

Orbit data: JPL. Pole orientations: IAU. Build tooling in `android/` (Gradle wrapper) is Apache-2.0.
