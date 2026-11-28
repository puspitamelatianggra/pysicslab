# CLAUDE.md

Fermionsplus (repo: PhysicsLab): a self-study website for Indonesian high-school (SMA) physics and math, with lessons, embedded virtual labs, quizzes, and XP/level/streak gamification. The UI text, code comments, and content are all in **Bahasa Indonesia**, so keep new user-facing text and comments in Indonesian.

## Commands

```bash
npm run dev        # Vite dev server
npm run build      # production build → dist/
npm run typecheck  # tsc --noEmit (the only automated check; there are no tests or linter)
```

## Stack

React 18 + TypeScript (strict), Vite 6, Tailwind CSS v4 (via `@tailwindcss/vite`, configured in CSS rather than a config file), react-router-dom v6 with **`HashRouter`** (URLs look like `#/materials/physics/1`), framer-motion, lucide-react icons (plus `@tabler/icons-react` in the Lab and simulations, for its science glyphs), recharts, date-fns (`id` locale), and Supabase for auth and cloud data.

## Architecture

### Two runtime modes ([src/App.tsx](src/App.tsx))
- **Local mode**: used when `isSupabaseConfigured()` is false. There is no login, every route is open, and progress lives in `localStorage` (key `fermionsplus_progress`) through [src/utils/storage.ts](src/utils/storage.ts).
- **Supabase mode**: `/dashboard`, `/quiz`, and `/leaderboard` require login. A logged-in user gets the right-hand [Sidebar](src/components/Sidebar.tsx), and `main` gets `lg:pr-96`. Cloud data goes through [src/utils/supabaseStorage.ts](src/utils/supabaseStorage.ts).

Pages decide at runtime which backend to use: when Supabase is configured *and* a user is signed in they call the `*Cloud` / Supabase functions, and otherwise they fall back to `storage.ts`. If you add a progress feature, implement it in **both** storage modules.

[src/lib/supabase.ts](src/lib/supabase.ts) holds the hard-coded project URL and anon key. When those are not configured, it exports a stub client that returns no data. Tables: `students`, `quiz_scores`, `chapter_progress`, `activities`. Their TS interfaces are in the same file. No SQL or migrations are kept in this repo.

### Gamification rules (keep both modules in sync)
- Finishing a chapter gives +10 XP. A quiz gives `score * 5` XP.
- `level = floor(xp / 100) + 1`.
- The streak goes up when `last_active` was yesterday and resets to 1 otherwise. Dates use `getLocalDate()`, which gives the local date and avoids UTC.
- After XP changes, dispatch `window` event `XP_UPDATED_EVENT` (`'xp-updated'`) so the Sidebar refreshes.
- Wrap slow Supabase calls with `withTimeout()`.

### Routes
`/`, `/login`, `/dashboard`, `/materials`, `/materials/physics`, `/materials/math`, `/materials/{physics|math}/:id` (one [MaterialDetail](src/pages/MaterialDetail.tsx) serves both and checks the subject from the pathname), `/lab`, `/quiz`, `/leaderboard`.

## Content (most edits happen here)

All content is static TypeScript under [src/data/](src/data/). Many data files begin with an Indonesian "how to edit" comment block written for non-programmers. Keep those blocks and keep them accurate.

- **Types**: [materials.ts](src/data/materials.ts) defines `Material { id, title, description, icon, color, chapters }` and `Chapter { chapterId, title, content, formula?, example?, videoUrl? }`.
- **Subject indexes**: [physics-materials.ts](src/data/physics-materials.ts) and [math-materials.ts](src/data/math-materials.ts) only import chapters and list them in order. Each one's header comment has a file tree. Update that tree when you add chapters.
- **Chapter files**: there is one file per chapter, at `src/data/{physics|math}/<topic>/<slug>.ts`. Each exports a camelCase `const` of type `Chapter`.
- **ID conventions**: physics material ids are `1, 2, …` and math ids are `101, 102, …`. A `chapterId` is `"<materialId>-<n>"` (for example `"1-2"`, `"103-1"`). Chapter ids are what progress gets stored under, so **never renumber existing ones**.
- **Adding a chapter**: copy an existing chapter file, rename the file and the variable, import it into the subject index, and append it to the right `chapters` array.

### Chapter `content` HTML format
`content` is a template-literal HTML string rendered with `dangerouslySetInnerHTML` inside `.materi-content`. Copy the structure of a finished chapter such as [gerak-lurus.ts](src/data/physics/mekanika/gerak-lurus.ts):
- `<header class="materi-header">` holds `<span class="mapel">`, `<h1>`, and `<p>`.
- `<nav class="daftar-isi">` holds a table of contents with `#id` links. MaterialDetail intercepts these and scrolls smoothly, because otherwise HashRouter would treat them as routes.
- Each topic is a `<section class="bagian" id="…">` with `<div class="bagian-judul"><span class="nomor">N</span><h2>…</h2></div>`.
- Formula boxes use `.rumus` with `.rumus-judul`, one or more `.rumus-isi` holding **MathML** (`<math display="block" aria-label="…">`, with an Indonesian `aria-label`), and `.keterangan` with `<dl>` and units in `<span class="satuan">`.
- Other classes: `ul.poin`, `ol.langkah`, `.kartu`, `.catatan` / `.catatan.info`, `.istilah`, `.tabel-wrap`, `.ringkasan`, `.cabang`. Figures use `figure.gambar` (optionally `.lebar`) with `.gambar-isi` and `figcaption`.
- Images are SVGs in [public/images/](public/images/), referenced as `/images/<name>.svg`, with descriptive Indonesian `alt` text.
- The styles for these classes are in [src/index.css](src/index.css) under `.materi-content …`. If you add a class, add its CSS there too.

Older or stub chapters (for example [listrik-statis.ts](src/data/physics/listrik-magnet/listrik-statis.ts)) still use plain `<h3>`/`<p>` with the optional `formula` and `example` plain-text fields, which appear as separate boxes below the content. New chapters should use the rich format.

### Other data
- [quizzes.ts](src/data/quizzes.ts): `Quiz { id, title, materialId, questions }`. `correctAnswer` is a 0-based index, and `difficulty` is `"mudah" | "sedang" | "sulit"`.
- [simulations.ts](src/data/simulations.ts): external (PhET) simulations only, shown in an iframe modal in the lower section of the Lab page. `icon` is a key (`"target"`, `"kotak"`, …) mapped to a Tabler icon in [Lab.tsx](src/pages/Lab.tsx), not an emoji.

## Simulations ([src/simulations/](src/simulations/))

The Lab's own simulations. Each one exists so a student can find **how quantities relate** (raise X, watch Y rise, fall, or stay the same), so every simulation has a "Selidiki hubungan" panel and auto-checked challenges, not just an animation.

- [registry.ts](src/simulations/registry.ts) lists every simulation (`slug`, `bidang`, `chapterIds`, `siap`, lazy `komponen`) and has the Indonesian how-to header with the file tree. Keep it accurate. `siap: false` shows a "Segera hadir" card that cannot be opened.
- Routes: `/lab` (list, [Lab.tsx](src/pages/Lab.tsx)) and `/lab/:slug` ([LabSimulasi.tsx](src/pages/LabSimulasi.tsx)). A chapter whose `chapterId` is in a simulation's `chapterIds` shows a "Coba simulasinya" card in MaterialDetail, and the simulation page links back with `?bab=<chapterId>`.
- One file per simulation at `src/simulations/sims/<bidang>/<slug>.tsx` (default export), plus a card image at `public/images/sim/<slug>.svg` (viewBox `0 0 320 200`). **Copy [gerak-parabola.tsx](src/simulations/sims/mekanika/gerak-parabola.tsx)**: it is the reference for file layout, physics-first structure, and tone.
- Import only from the two barrels: `../../engine` (loop, canvas drawing helpers, number formatting, colors) and `../../ui` (`SimShell`, `Panggung`, `PlayBar`, `Slider`, `Pilihan`, `Sakelar`, `Bacaan`, `GrafikHidup`, `RumusHidup`, `SelidikiHubungan`, `Tantangan`). Don't hand-roll controls or layout in a simulation file.
- State pattern: slider values in `useState`; anything that changes every step in `useRef`, advanced inside `useSimLoop`'s fixed-`DT` callback; the `gambar` function passed to `<Panggung>` runs every frame and must read time from the ref (not from render state, which only refreshes about 12 times a second through `loop.denyut`).
- Physics lives in plain exported functions above the component so it can be checked against known answers. Use closed-form results where they exist, and `g = 10 m/s²`.
- Stage look: white stage, flat fills (lime, coral, ice gray, `--sim-biru` cobalt for cold/negative), dark 2–2.5px outlines, no gradients, glows, soft shadows, or emoji. The grid is a ruler with numbered axes, never decoration. Coral is never a text color on the stage either: use `label(..., { latar })` to put a lime/coral block behind dark text. (`warnaSim()` keys are still named `lime`/`oranye`/`krem`; they now hold lime/coral/ice gray.)
- Numbers use `angka()` / `angkaTetap()` (Indonesian decimal comma). Icons come from `@tabler/icons-react`.
- Simulations do not give XP and store nothing.

## Styling

The site uses a playful **sticker-collage** look: a cool ice-gray canvas, flat high-saturation color blocks, large rounded corners, soft layered shadows, slight tilts, and springy hover. Token names are kept from the earlier neobrutalism.dev setup (`main`, `accent`, `background`, …) so existing classes keep working; only the values changed. Color values live in `:root` in [src/index.css](src/index.css) and are mapped to Tailwind classes through `@theme inline`:

| Token / class | Value | Use |
|---|---|---|
| `bg-background` | ice gray `#EDF1F5` | page background (set on `body`), tinted surfaces inside white cards |
| `bg-secondary-background` | white | cards, panels, inputs, menus |
| `text-foreground` | `#111827` | text (also `text-main-foreground`) |
| `text-muted` | `#4B5563` | secondary text on white/gray/lime/mustard/mint |
| `bg-main` | lime `#B8F300` | active states, tags, formula boxes, math |
| `bg-accent` / `bg-accent-soft` | coral `#FF4D2D` / `#FFE1DA` | main action buttons (Masuk, CTA, quiz, mark complete), wrong answers, alerts, streak, physics |
| `bg-cobalt` / `bg-cobalt-soft` | `#1D5CE5` / `#DCE7FC` | big feature stickers, chapter header, section numbers, table headers, focus ring |
| `bg-mustard` | `#FCD227` | XP chips, quiz/score stickers, `.catatan` |
| `bg-berry` | `#6E3572` | gamification band, Sidebar header, XP badge |
| `bg-mint` | `#38D39F` | correct answers, success messages, "level" stickers |
| `border-border` | `rgb(17 24 39 / 0.12)` | faint hairline only; stickers normally have no border |
| `border-border-kuat` | `#6B7280` | input outlines (must stay ≥3:1) |
| `shadow-shadow-sm` / `shadow-shadow` / `shadow-shadow-lg` | soft layered shadows | resting / card / hover-lifted |
| `rounded-base` | 24px | cards (big panels use `rounded-[28px]`, small boxes `rounded-[20px]`, buttons/chips/inputs `rounded-full`) |

Text contrast rules:
- White text on cobalt and berry (`text-white/90` is fine for secondary lines).
- Dark `text-foreground` on lime, mustard, mint, white and the gray background.
- Coral: dark text for normal-size text. White on coral (~3.3:1) is allowed **only** for large bold text (24px+, or 19px+ extrabold), as in the hero CTA and the "Streak 7 hari!" sticker.
- Never use colored text on white/gray except dark foreground. To highlight, put a colored block behind dark (or white, per the rules above) text. Icons on light surfaces use `text-foreground fill-<color>`.

Sticker utilities (in `@layer components` in index.css, so Tailwind utilities still override them):
- `.stiker`: radius + soft shadow + springy transition. `.stiker-goyang` on a grid tilts its children alternately (−2°, +1.5°, −1°) from `sm` up and straightens/lifts a hovered `a`, `button` or `.bisa-disorot` child. Below 640px there is no tilt.
- `.stiker-lepas` (homepage hero only): tilt comes from the `--miring` CSS variable; it is full strength from `xl` (absolute collage around the headline) and a quarter of it below `xl` (stickers flow in a grid under the headline). Decorative hero stickers are `aria-hidden`.
- `.isian`: white pill input with a `border-kuat` outline and a cobalt focus ring. `.pil`: `border-radius: 9999px`. `.bintang`: starburst clip-path.
- `html, body` have `overflow-x: clip`, so tilted stickers never cause horizontal scroll.

Rules:
- Hover = lift, not press: `hover:-translate-y-1 hover:shadow-shadow-lg` (small controls use `-translate-y-0.5`). The default transition easing is a spring (`--default-transition-timing-function`); `prefers-reduced-motion` turns it off.
- No black outlines, hard offset shadows, or gradients. Colored full-width sections are rounded panels inside the page container, not edge-to-edge bands.
- Physics is paired with coral and math with lime (homepage headline highlights, subject tiles).
- Page wrappers (`min-h-screen`) get no background color of their own. They inherit it from `body`.
- Don't reintroduce color names such as `bg-lime` or `text-dark`, and don't use the default Tailwind palette (`red-500`, `gray-400`…).
- Recharts and the quiz score ring take hex values directly; keep them in sync with the tokens.

Fonts:
- Everything uses Plus Jakarta Sans (`--font-sans`; `font-display` points to the same family). `h1`–`h6` are 800 with `letter-spacing: -0.03em`; UI labels use 500–600.
- `font-base` (500) and `font-heading` (800) are font **weights**, not families. `body` uses 500, and `.materi-content` uses 400 so long paragraphs stay light.
- Don't set fonts inline with `style={{ fontFamily }}`. The font loads from Google Fonts in [index.html](index.html). The background color there is set on `body` only, not on `html`.

`Material.color` holds a flat background class for the chapter icon circle (`"bg-main"`, `"bg-mustard"`, `"bg-mint"`, `"bg-accent"`, `"bg-cobalt-soft"`, `"bg-accent-soft"`), not a gradient.

The chapter SVG illustrations in `public/images/` still use the old lime `#C5FA00` / orange `#FF6B00` / cream `#FFF7ED`; recoloring them is a pending follow-up.

Dark mode is not implemented yet. To add it, add a `.dark { --background: …; … }` block next to `:root`, and keep `.materi-content .gambar` white, because the chapter SVGs use dark strokes and have no background of their own.
