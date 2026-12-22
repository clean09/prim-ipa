# Contributing to PrimSieb Mobile

Thanks for helping. Small, clear changes are the easiest to review. Look for issues labelled `good first issue` or `help wanted`, and say in the issue that you want to take it.

## Set up

You need Node.js 22 and git. You do **not** need a Mac or a phone: almost everything can be tried in a desktop browser.

```sh
git clone https://github.com/clean09/prim-ipa.git
cd prim-ipa
npm install
npm run dev      # prints a local address, open it in the browser
```

In Chrome or Edge, open the developer tools and switch on the phone view (device toolbar) to see the app at phone size.

Native builds (`npm run ios`, `npm run android`) need a Mac or Android Studio. You do not need them for most issues; the iPhone build runs on GitHub Actions.

## Check your change

```sh
npm run build    # type check (tsc) and production build
```

This must pass before you open a pull request. There is no automatic test suite yet (see the issues). Please also try your change in the browser: both languages (Settings, language) and the page you touched.

## Where things are

| Folder | What is in it |
| --- | --- |
| `src/main.ts`, `src/pages/` | App start, navigation, one file per page |
| `src/core/` | Settings and storage, language (`i18n.ts`), prime sieve (`sieve.ts`), big-number maths (`bigmath.ts`), leaderboard client |
| `src/workers/` | Web Workers for the sieve and the maths |
| `src/star/`, `src/solar/`, `src/gl/` | Star life, solar system, WebGL code (black hole, matrix test, n-body) |
| `src/games/`, `src/rogue/` | The small games and the roguelike Sternenfall |
| `src/ui/` | Small DOM helpers (`dom.ts`), help texts, animations |
| `server/` | Optional leaderboard (Cloudflare Worker) |
| `android/`, `ios/` | Native shells made with Capacitor |
| `public/` | Textures, music and images. Each has its own licence (see README) |

## Language

The app is German and English. Every text the user sees needs both, written as `L('Deutsch', 'English')` from `src/core/i18n.ts`. Code comments may be German or English.

## Pull requests

- One topic per pull request. Mention the issue (`Fixes #12`).
- Keep the diff small. No reformatting of files you did not change.
- Write what you changed and how you tried it. A screenshot helps for visible changes.
- Never commit `.env`, keys (`*.p8`, `*.jks`, `*.keystore`), `.apk` or `.ipa` files.
- Only add images, sounds or fonts if you can show their licence, and add them to the table in the README.
- Your contribution is released under the MIT licence of the project.

## Using AI tools

AI help is welcome. If an AI tool wrote a large part of your change, say so in the pull request. You are still responsible for the result: read it, run it, and be ready to explain it.
