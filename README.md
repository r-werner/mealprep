<img src="assets/icon.svg" width="64" height="64" alt="">

# MaasPrep — Maastricht Student Budget Meal-Prep App

Cross-platform React Native + Expo mobile application (iOS, Android, and Web) designed for students living in **Maastricht, Netherlands**. Generates budget-capped weekly meal-prep plans, optimizes shared perishable supermarket packs to minimize food waste, tracks pantry inventory, imports custom recipes, and provides an offline-first aisle-grouped shopping list and distraction-free Cook Mode.

## Features Implemented (MVP)

- **Modular Local JSON Price & Recipe Databases (`src/data/`)**
  - `src/data/ingredients.json`: 44 Dutch supermarket staples mapped to realistic Dutch pack sizes (`500g` kipfilet, `1kg` pasta, `400g` canned beans, `450g` frozen spinach, `500g` magere kwark, etc.), supermarket aisles, shelf-life/perishability metadata, per-100g nutrition, and price tiers across **Albert Heijn**, **Lidl**, **Jumbo**, and **Aldi**.
  - `src/data/recipes.json`: **30 student-friendly Dutch recipes** across breakfasts, quick lunches, batch-cook dinners, and fast snacks, all using metric units (`g`, `ml`, `°C`) with equipment tags and embedded Cook Mode timers.
  - `src/data/supermarkets.json`: Maastricht supermarket metadata, local branches, and aisle ordering.
- **Offline-First Device Storage (`src/store/storage.ts`)**
  - Persists weekly planner configuration, pantry inventory, imported recipes, active weekly plan, shopping checklist state, and multi-week nutrition history via `AsyncStorage` so the app works reliably inside supermarkets with poor cell reception.
- **5-Tab Thumb-Friendly Mobile Navigation (`app/(tabs)/`)**
  1. **Plan** — Fast weekly configuration sheet (euro budget cap, Maastricht supermarkets, people count, occasion, meal slots, kitchen equipment filter, effort/prep style), persistent budget progress bar, batch-cook leftover scheduling (`Cook Sun → Eat Mon & Tue Lunch`), swipeable daily schedule + full week overview, and 1-tap meal swaps.
  2. **Pantry** — Smart natural-language quick-add (`"300g rice, 4 eggs, olive oil, half a jar of pesto"`), 1-tap student staples, searchable Dutch catalog, and automatic shopping list subtraction & savings tracking.
  3. **Recipes** — Searchable & filterable library + **Daily Bite-inspired Custom Recipe Importer** supporting recipe URLs (Schema.org JSON-LD extraction), pasted raw captions/text (with automatic imperial-to-metric conversion), and camera roll/photo screenshots.
  4. **Shop** — In-store mode grouped by supermarket aisle or store, exact Dutch package counts & shelf labels, live basket total vs. budget cap, shared-pack utilization indicators, collapsible *Skipped — Already in Pantry* section, and leftover-to-pantry restocking.
  5. **Nutrition** — Rolling 4-week macronutrient & micronutrient balance view (vegetables, fiber, iron, healthy fats, ingredient variety) with actionable, cheap Maastricht supermarket additions (`+ Add to Shop`).
- **Hands-Free Cook Mode (`app/cook/[id].tsx`)**
  - Screen wake-lock (`expo-keep-awake`), live serving scaler, tap-to-complete metric ingredients & steps, Focus Step view, and multiple concurrent countdown timers with haptic alerts.

## Sharing with Students (Zero-Friction Installable PWA)

The easiest distribution path for both students (iOS & Android) and maintenance is hosting **MaasPrep** as an **offline-first Progressive Web App (PWA)**:

- **How students install it (15 seconds, no App Store needed):**
  1. Open the hosted HTTPS link on their phone.
  2. **Android (Chrome):** Tap the in-app **Install** button (or menu → *Add to Home Screen*).
  3. **iPhone (Safari):** Tap **Share → Add to Home Screen**.
  4. All assets, recipes, Dutch supermarket prices, and Ionicons fonts are precached by `sw.js`, and pantry/shopping lists persist on-device — works offline inside Albert Heijn, Lidl, Jumbo, and Aldi.
- **How to host it for free (auto-updates on every push):**
  - **Vercel / Cloudflare Pages / Netlify (Recommended — keeps this GitHub repo private):** Connect `r-werner/mealprep` — `vercel.json` and `netlify.toml` are preconfigured (`npm run build:pwa` → `dist`), publishing a public HTTPS link students can open and install with zero login.
  - **GitHub Pages (if you make the repo public):** Copy `docs/github-pages-workflow.yml` to `.github/workflows/deploy-pages.yml` and enable **Settings → Pages → Source: GitHub Actions** to publish at `https://<user>.github.io/mealprep/`.

## Getting Started

```bash
npm install
npm run typecheck
npm test
npm run build:pwa  # Builds offline-first PWA in dist/ (with manifest, icons & sw.js)
npm start          # Launch Expo Dev Server (Expo Go on iOS/Android)
npm run web        # Preview in browser
```

## Updating Supermarket Prices

All prices, pack sizes, and Dutch store labels live in [`src/data/ingredients.json`](src/data/ingredients.json) with schema versioning (`schemaVersion: "1.0.0"`). Edit pack sizes or euro prices per store (`ah`, `lidl`, `jumbo`, `aldi`) or add new ingredients without modifying app logic.
