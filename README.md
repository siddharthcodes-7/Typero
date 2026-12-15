# Typero
Typero is a React and TypeScript typing platform for words and code in Python, JavaScript, C++, and Java. The Obsidian and Aveno themes use the original WebGL2 Liquid Glass components. Press **Ctrl+B** to toggle navigation and choose a theme directly on the rail.

```sh
npm ci
npm run dev
npm run build
npm test
```

Vite builds the deployable app to `dist/`. The Playwright suite exercises the production build and captures both themes. It uses an installed Chrome browser.

## Practice and progression

- The Hand Gesture Course has 29 units and 435 tasks. Regular tasks require 90% accuracy, and each unit ends with a 92% mastery checkpoint. Complete an achievement to print its certificate or save it as a PDF. **Free Code Practice** opens the snippet trainer with the same 3D hands.
- **Analytics & Heatmap** shows net and raw WPM, consistency, errors, and missed bigrams. **Weak Keys** draws words or code lines from the selected language and difficulty, prioritizing matches for your problem keys when the corpus contains them.
- Completed runs build the Daily Streak. Peak WPM and Lethal wins unlock cars, trails, and hand materials in **Garage & Skins**. Use **Share Result Card** after a test or race to copy or download a 1200 × 630 PNG.

## Race VS

Open **Race**, choose Words or a code language, and press **Start Race**. Use **Create Private Track** to get a four-letter room code and invite link. Friends can open the invite or enter the code, then press **Start Race** during the same countdown. Open lanes fill with bots marked **BOT**.

You can fill an open lane during the countdown if you start soon after the host. Lethal Mode ends your run after the first typo and saves it as **DNF (Lethal)**. Best WPM and the Hall of Fame use completed races. The leaderboard saves results in the current browser.

Private tracks work across tabs on the same origin. Supabase Realtime enables private tracks across devices. Deployments with an existing WebSocket relay can still set `window.TYPERO_RACE_WS_URL` before `race-vs.js` loads. The relay forwards JSON messages with `protocol: "typero-race-v1"` to its other clients. Use `wss://` on HTTPS deployments.

## Optional Supabase setup

1. Run [cloud/typero.sql](cloud/typero.sql) in your project's SQL editor to create the progress tables, score table, and row-level policies.
2. Set `url` and `anonKey` in [files/js/cloud-config.js](files/js/cloud-config.js) using your project URL and a public publishable or `anon` key. With blank values, practice, progression, and same-origin races use browser storage and BroadcastChannel.
3. Enable GitHub, Google, or both in Supabase Auth and allow your deployed Typero page URLs under **Redirect URLs**. Use **Account / Cloud Sync** in the sidebar to sign in. Signed-in sessions sync the username, streak, course progress, telemetry, and scores. [Supabase redirect URL setup](https://supabase.com/docs/guides/auth/redirect-urls)
4. Allow public Realtime channels if you want room codes to work across devices. A room code identifies a casual race, and global scores use client-reported results. Daily rankings reset at midnight UTC. [Supabase Realtime protocol](https://supabase.com/docs/guides/realtime/protocol)
