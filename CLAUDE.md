# Munkafolyamat

- Minden fejlesztés először a `develop` ágra kerül. Közvetlenül a `main` ágra ne commitolj.
- A `main` csak a `develop` beolvasztásával frissül (`git merge --ff-only develop`), kiadáskor.
- Verziót kizárólag a `main` ágon lévő commitra tett `vX.X.X` formátumú tag ad ki (lásd README, „Kiadás”).
- Kiadást (main frissítése, tag feltöltése) csak a felhasználó kérésére indíts, mert azonnal kikerül a nyilvános oldalra.
- Már feltöltött verzió tagjét ne mozgasd és ne töröld: javításhoz új verziószám kell.
