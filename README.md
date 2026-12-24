# Szenteste a falu felett

Böngészős 3D játék (Three.js): a Télapó szánját két rénszarvas, köztük Rudolf húzza egy havas esti falu felett.

**Játék: https://seniorroland.github.io/karacsony2026/**

- `npm install`: függőségek telepítése
- `npm run dev`: fejlesztői szerver (http://localhost:5199)
- `npm run build`: az egyfájlos játék elkészítése (`dist/index.html`), amely dupla kattintással, internet nélkül is fut

Forrás: `src/main.js` (repülés, kamera, játékmenet, minőségi szintek), `src/village.js` (domborzat, falu, fenyők),
`src/reindeer.js`, `src/sleigh.js` (rénszarvasok, szán, Télapó), `src/sdf.js` (szerves formák és szőr),
`src/atmosphere.js` (ég, köd, hóesés), `src/audio.js` (szintetizált hangok).

## Fejlesztés és kiadás

Minden fejlesztés a `develop` ágra kerül először. Az oldalra csak a `main` ágon lévő, `vX.X.X` formátumú tag tesz ki új verziót.
A `main` védett: csak pull requesttel frissülhet, közvetlenül nem lehet rá feltölteni.

```
gh pr create --base main --head develop --title "v1.2.3" --body ""
gh pr merge develop --merge
git switch main
git pull
git tag -a v1.2.3 -m "v1.2.3"
git push origin v1.2.3
git switch develop
```

A tag feltöltése után a GitHub Actions elkészíti a játékot, frissíti az oldalt, és létrehozza a GitHub Release-t.
Hibás formátumú vagy nem a `main` ágon lévő tagből nem lesz kiadás.
Verziószám: nagy átalakításnál az első, új funkciónál a második, javításnál a harmadik szám nő.
