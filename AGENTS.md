# Akasztófa Bajnokság – útmutató kódoló ágenseknek

Kompetitív, magyar nyelvű, többjátékos betűjáték (2–10 fő). A teljes specifikáció: `docs/Akasztofa_Bajnoksag_Codex_handoff_v1.1.md`. Ellentmondás esetén a handoff dönt; ha a kód eltér tőle, jelezd.

## Felépítés (pnpm monorepo)

- `packages/engine` – tiszta, determinisztikus szabálymotor. Nincs hálózat, adatbázis, valós óra; a véletlen injektált (`Rng`). Minden szabályváltozás ide kerül, tesztekkel.
- `packages/protocol` – kliens–szerver üzenetek, `PROTOCOL_VERSION`, bejövő üzenet ellenőrzése. Protokolltörő változásnál emeld a verziót.
- `packages/content` – feladványok és pontozótábla: `data/source/*.csv` (Google Sheet export) → `data/seed/content_hu.json` (`pnpm content:import`). Validátor: `pnpm content:validate`. Többnyelvű (Babelgram) fogalmak: `data/source/babel/*.xlsx` (kategóriánként egy fül) → `data/babel/concepts.json` + `import_report.md` (`pnpm content:babel`); több fájl egyesül, a hibás nyelvi változat kimarad.
- `apps/server` – Node.js WebSocket-szerver (Render). Szerveroldali időzítés, szobák, munkamenetek.
- `apps/client` – Expo (React Native) kliens Androidra, iOS-re és webre egy kódbázisból, Expo Routerrel. Lásd `apps/client/AGENTS.md`.

## Szabályok

- A szerver a hiteles: a kliens csak szándékot küld (tipp, hosztművelet). A nyilvános állapot (`publicView`) soha nem tartalmazhat megfejtést, rejtett helpert vagy más játékos függő tippjét – ezt teszt védi.
- Relatív importok kiterjesztés nélkül (`./match`, nem `./match.js`): a Metro így tudja feloldani.
- A felhasználói szövegek magyarul, közérthetően.
- Kész előtt: `pnpm typecheck && pnpm test`.
- Titkos kulcs, `.env` nem kerülhet a repóba.
