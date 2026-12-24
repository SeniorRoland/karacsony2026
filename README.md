# Szenteste a falu felett

Böngészős 3D játék (Three.js): a Télapó szánját két rénszarvas, köztük Rudolf húzza egy havas esti falu felett.

**Játék: https://seniorroland.github.io/karacsony2026/**

A `main` ágra feltöltött változások maguktól kikerülnek az oldalra.

- `npm install`: függőségek telepítése
- `npm run dev`: fejlesztői szerver (http://localhost:5199)
- `npm run build`: az egyfájlos játék elkészítése (`dist/index.html`), amely dupla kattintással, internet nélkül is fut

Forrás: `src/main.js` (repülés, kamera, játékmenet, minőségi szintek), `src/village.js` (domborzat, falu, fenyők),
`src/reindeer.js`, `src/sleigh.js` (rénszarvasok, szán, Télapó), `src/sdf.js` (szerves formák és szőr),
`src/atmosphere.js` (ég, köd, hóesés), `src/audio.js` (szintetizált hangok).
