---
name: react-ui
description: Build or change screens and components of the medlib study app (apps/miniapp, React 19 + Vite). Use when adding a screen, tab, route, component, style, or user-facing text, or when changing how something looks in the app.
---

# Study app UI

The app is one static build that runs as a Telegram Mini App and as a normal website. It has no
UI library, no CSS framework and no state library, on purpose: keep it that way.

## Where things go

| What                         | Where                                                        |
| ---------------------------- | ------------------------------------------------------------ |
| A screen                     | `src/screens/<Name>.tsx`, a named function component         |
| A piece used by 2+ screens   | `src/components/ui.tsx` (`Header`, `Segmented`, `ProgressBar`…) |
| Logic, calculations, parsing | `src/lib/*.ts` as plain functions, with tests in `test/`     |
| Texts                        | `src/lib/i18n.ts`, in both `uk` and `en`                     |
| Styles                       | `src/styles.css`                                             |

A screen reads state and calls functions from `src/lib`. If you are writing an `if` about
business rules inside JSX, move it to `src/lib` and test it.

## Adding a screen

1. Create the component in `src/screens`. Start it with `<Header title=… parent=… />`; `parent`
   is the route the back arrow goes to.
2. Add the route in `src/App.tsx` (`withCatalog` if it needs the question catalog, `labScreen`
   if not). Routes are hash paths read with `useRoute()`; move with `navigate("/path")`.
3. If the screen is not directly under a tab, check `parentOf` in `App.tsx` so the Telegram back
   button goes to the right place.
4. Add every text to both dictionaries in `i18n.ts`. The `en` dictionary is typed by the `uk`
   one, so a missing key fails the typecheck.

## State and data

- App state comes from `useAppState()` and changes only through `actions` in `src/lib/store.ts`.
  Use `useState` for things that live and die with one screen (a picked option, a search box).
- Load JSON with the loaders in `src/lib/data.ts` through `useAsync(key, load)`, and render
  `<Loading />` and `<ErrorState onRetry=… />` for the other two states.
- Avoid `useEffect` for anything that can be computed during render. Use it for subscriptions,
  timers and the DOM, and always return the cleanup.
- Talk to Telegram only through `src/lib/tg.ts`. Every function there is safe to call in a
  browser, where it does nothing.

## Styles

- Use the CSS variables at the top of `styles.css` (`--bg`, `--card`, `--line`, `--text`,
  `--muted`, `--primary`, `--tint`, `--ok`, `--bad`, `--radius`). Never write a colour in a
  component or add a colour that exists only for one theme: define it for light and for dark.
- Reuse the existing blocks before adding a class: `.hero`, `.card`, `.list` + `.row`,
  `.row-icon`, `.btn btn--primary`, `.note`, `.badge`, `.stack`.
- Design for a phone first (about 360 px wide). Nothing may scroll sideways, and content must
  not hide behind the floating tab bar.
- Icons come from `lucide-react`, size 20 in rows and 22 in headers.

## Accessibility

- Something you tap is a `<button type="button">`, not a `div` with `onClick`.
- An icon-only button has an `aria-label` from the dictionary.
- Do not show state with colour alone; add text or an icon.

## Check it

1. `pnpm check` and `pnpm build:miniapp`.
2. `pnpm dev:miniapp` and open the screen at phone width in **both themes and both languages**.
   Ukrainian strings are longer; make sure nothing overflows.
3. Reload the page on the new route: a deep link must open the same screen.
