# Typero
Typero is a minimalist typing practice web app for programmers built around real LeetCode solutions in Python, JS, C++, and Java. Features auto-indentation, custom Time &amp; Lines modes, live WPM/accuracy stats, missed-symbol tracking, and instant AMOLED Black &amp; Liquid Glass themes.

## Race VS

Run `python -m http.server 3000` from the repo root, then open [Race VS](http://localhost:3000/files/race-vs.html). Choose Words or a code language and press **Start Race**. To race another tab on the same origin, choose the same passage type, language, and Lethal setting in both tabs, then press Start Race in each. Open lanes fill with bots marked **BOT**.

You can fill an open lane during the countdown if you start soon after the host. Lethal Mode ends your run after the first typo and saves it as **DNF (Lethal)**. Best WPM and the Hall of Fame use completed races. The leaderboard saves results in the current browser.

For cross-device races, set `window.TYPERO_RACE_WS_URL` to your WebSocket relay URL before `files/race-vs.js` loads. The relay should forward JSON text messages with `protocol: "typero-race-v1"` unchanged to the other connected Race VS clients. Use `wss://` on HTTPS deployments. This protocol is for casual races and trusts client-reported scores. The static app includes no relay or shared score database.
