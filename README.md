# Akasztófa Bajnokság

Kompetitív, magyar nyelvű, többjátékos betűjáték baráti társaságoknak (2–10 fő). Mindenki egyszerre tippel betűt egy közös feladványra, a jó betű pontot ér, a rossz vagy kihagyott tipp életbe kerül. A meccs több feladványból álló bajnokság; a végén ugyanabban a szobában indulhat a következő.

Platformok: Android, iOS és teljes értékű webes kliens egy kódbázisból (Expo), valamint opcionális közös kijelző (tévé/laptop, 16:9).

A részletes specifikáció: [docs/Akasztofa_Bajnoksag_Codex_handoff_v1.1.md](docs/Akasztofa_Bajnoksag_Codex_handoff_v1.1.md).

## Állapot

**1. fázis – játszható prototípus (vendégmód).** Működik:

- szoba létrehozása, csatlakozás kóddal vagy linkkel (`/j/KÓD`), közös kijelző (`/d/KÓD`)
- lobby: szabályok (életek, tippidő, feladványszám, kategóriák), játékos eltávolítása
- szerveroldali időzítés, egyidejű tippelés, pontozás, életek, rejtett tippek, magyar billentyűzet (35 betű, W-vel)
- inaktív játékos kiléptetése („Még itt vagy?” figyelmeztetéssel), helyfoglalás szakadáskor, újracsatlakozás
- szervezői szünet, lezárás, átadás (kilépéskor azonnal, szakadáskor 15 mp után)
- meccs vége: rangsor, közös győzelem, „Maradok a következőre”, új bajnokság ugyanabban a szobában
- tesztállomány: 577 feladvány a Google Sheetből, ebből 570 a játékban (7 kézi átnézésre vár)

Még nincs: fiókok és belépés (Supabase), profil és statisztika, nyilvános szobalista, fióktörlés, adatkezelési tájékoztató, végleges grafika és hangok, áruházi kiadás.

## Felépítés

| Mappa | Tartalom |
| --- | --- |
| `packages/engine` | Szabálymotor – tiszta, tesztelt logika, hálózat nélkül |
| `packages/protocol` | Kliens–szerver üzenetek |
| `packages/content` | Feladványok, pontozótábla, importáló és ellenőrző |
| `apps/server` | Valós idejű WebSocket-szerver (Render) |
| `apps/client` | Expo-alkalmazás: Android, iOS, web |
| `docs` | Specifikáció |

## Helyi futtatás (fejlesztőknek)

Előfeltétel: Node.js 22 és pnpm (`corepack enable`).

```bash
pnpm install
```

```bash
pnpm dev:server
```

```bash
pnpm dev:web
```

A webes kliens a `http://localhost:8081` címen nyílik meg. Telefonon az Expo Go alkalmazással a `pnpm dev:client` QR-kódját beolvasva lehet kipróbálni (ugyanazon a wifin; a szervercímet ilyenkor az `EXPO_PUBLIC_SERVER_URL` változóban kell megadni, lásd `apps/client/.env.example`).

Ellenőrzések: `pnpm typecheck`, `pnpm test`, `pnpm content:validate`.

## Tartalom frissítése

1. A Google Sheet `Puzzle_HUN` és `Char_HUN` lapját CSV-be exportáljuk: `packages/content/data/source/`.
2. `pnpm content:import` – elkészíti a játék által használt `content_hu.json`-t.
3. `pnpm content:validate` – kilistázza a duplikátumokat, perjeles változatokat, kényes kifejezéseket, félig kitöltött segítőket.

A kényes kifejezést tartalmazó és a duplikált feladványok kézi jóváhagyásig kimaradnak a játékból.

## Élesítés

- **Szerver és web:** a `render.yaml` Blueprint két szolgáltatást hoz létre: a WebSocket-szervert (teszteléshez ingyenes, élesben Starter csomag) és a statikus webes klienst. Az egyedi domain (`hangmanquiz.artifictiongames.com`) DNS-beállítása a Render felületén adható meg.
- **Mobil:** EAS Build és Submit (`apps/client/eas.json`). Csomagazonosító: `com.artifictiongames.hangmanquiz`.
