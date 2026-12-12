# Akasztófa Bajnokság – fejlesztési handoff v1.1

Dátum: 2026. december 12.  
Termékgazda: Csaba Királyházi / Overon Games  
Állapot: a 2026. december 11-i egyeztetés elfogadott döntései, kiegészítve a december 12-i vizuális visszajelzéssel és a december 12-i felülvizsgálat döntéseivel (lásd 15. fejezet). A dokumentum átadható a kódoló ügynöknek a megvalósítás elindításához.

## 1. Feladat a kódoló ügynöknek

Valósítsd meg a játék első, teljes értékű, legfeljebb tízfős baráti bajnokságát Android- és iOS-alkalmazással, teljes értékű webes játékosklienssel és opcionális közös webes kijelzővel. Haladj az alábbi fázisokon végig, a részletes munkabontást és a technológiai megvalósítást önállóan alakítsd ki a 9. fejezet elfogadott keretein belül. A funkciók és működési szabályok alkotják a termékkövetelményt.

Csaba egyedül, változó időráfordítással, AI-val támogatott fejlesztéssel dolgozik. Órabecslés, heti kapacitásvállalás és dátumokhoz kötött ütemezés készítése kimarad. A haladás mércéje a demonstrálható működés és az elfogadási feltételek teljesülése.

Az alapok elkészülte után folytasd a következő fázissal. Rutinszerű implementációs döntésekhez válassz dokumentált, könnyen módosítható megoldást. Valódi termékdöntést érintő hiányt, költségnövekedést vagy szükséges külső hozzáférést jelezz pontosan. Külső akadály esetén készíts el minden ettől független részt, és add meg a hátralévő konkrét teendőt.

## 2. Források és elsőbbség

Elsőbbségi sorrend: (1) ez a handoff v1.1, (2) a GDD v1.0 és a Fejlesztési terv v1.0, (3) a v0.9 korábbi javaslatai. A két Google-dokumentum 2026. december 12-én v1.0-ra frissült a jelen döntésekkel. Ütközés esetén ez a fájl az irányadó.

- [GDD v1.0](https://docs.google.com/document/d/1RBithD6I2AsMsBMzGox_jGLf1v_nvCZbTrMtH4l0FWg/edit?usp=sharing)
- [Fejlesztési terv v1.0](https://docs.google.com/document/d/1UAEPEk9l1yBX9DLNw1dS_UTJORecE7O87Ga3l5Mm1hw/edit?usp=sharing)
- [Tesztfeladvány-tábla (Hangman puzzle: Puzzle_HUN, Char_HUN, CONSTANTS)](https://docs.google.com/spreadsheets/d/1rFWEswzERY7D94qSu8izg4rzxh1LjKg4oiLCEmBYJ88/edit?usp=sharing)
- Elfogadott fekvő kijelző-látványterv (csatolt kép)

A meglévő Unity-prototípus élményreferencia. Új kódbázissal indulunk, a régi implementáció újrahasznosításától függetlenül.

## 3. Termék és kiadási határok

Kompetitív, magyar nyelvű betűjáték. Mindenki ugyanazt a feladványt látja, egyszerre választ egy betűt, majd közös kiértékelés és felfedés történik. A ritkább betűk értékesebbek. Több feladvány összpontszáma dönti el a meccs eredményét. A kockázatvállalás a játék alapmechanikája: a kivárás nem büntetlen.

| Terület | Elfogadott irány |
| --- | --- |
| Első teljes játékmód | Kis baráti bajnokság, 2–10 játékos |
| Játékoskliensek | Telepíthető Android- és iOS-alkalmazás, valamint teljes értékű webes játékoskliens. A három egyenrangú, koncepcionálisan is, nem csak a tesztidőszakra |
| Tesztterjesztés | Google Play tesztcsatorna és Apple TestFlight, céges fejlesztői fiókokkal. Webes kliens közvetlen linkkel |
| Közös kijelző | Opcionális webes kijelző, minden meccshez automatikusan |
| Kapcsolat | Első kiadásban internetes játék, központi hiteles állapottal |
| Domain | artifictiongames.com/hangmanquiz (részletek a 9. fejezetben) |
| Későbbi módok | Bot elleni gyakorlás, kétfős külön párbajmód, nagy rendezvényes bajnokság, egy eszközön több játékos |
| Későbbi kapcsolatopció | Helyi routeres LAN-játék, helyi szerverrel, internet nélkül |

A kétfős játék az első baráti módban is működik. A nagy bajnokságban is teljes közös felfedés az alkotói irány. A gyors, akár 1–3 tippciklusos feladványmegoldás szándékolt lehet.

A webes kliens szerepe: meghívó linkről telepítés nélkül, azonnal be lehet szállni. Aki telepítette az alkalmazást, a link az alkalmazásban nyílik meg. A store-ból telepíthetőség önmagában nem igazolja a stabilitást, azt valódi eszközteszt igazolja.

## 4. Alapjátékmenet

### Feladványok és előnézet

- Egyszerre egy aktív feladvány van.
- A játékos látja a kategóriát, a szóhosszakat és a betűhelyeket. A szóközök, írásjelek és számok azonnal láthatók.
- A helper opcionális: nem minden feladványhoz tartozik. Ha van, egy címkéből és a hozzá tartozó segítő szövegből áll, például „RENDEZŐ” és egy rendező neve. A segítő szöveg betűi is rejtetten indulnak, és a tippelt karakterekkel fedődnek fel. Helper nélküli feladványnál a segítőpanel elmarad, a felület ehhez értelmesen alkalmazkodik.
- Az aktív feladvány alatt a következő egy vagy két feladvány előnézete látható, kategóriával, szóhosszakkal, betűhelyekkel és (ha van) a helper címkéjével, rejtett segítő szövegével.
- A következő feladványokban a tippek még nem fednek fel betűt. Saját felfedésük az aktiválásukkor indul.
- Új feladványhoz friss, teljes betűkészlet tartozik. Az előző feladványban használt betű ismét választható.
- A több, egyszerre aktív feladvány későbbi kísérlet.

### Tippciklus

- Minden aktív játékos ugyanabban az időablakban választ egy karaktert.
- A választás a visszaszámlálás végéig módosítható. A határidőig utolsóként szerver által elfogadott választás érvényes.
- A többi játékos függőben lévő tippje a kiértékelésig rejtett.
- A szerver a ciklus végén azonos kiinduló állapotból értékeli ki az összes tippet, majd közösen frissül a feladvány, a helper, a pont és az élet.
- Egy feladvány korábbi ciklusában már felhasznált karakter újra nem tippelhető. Azonos ciklusban többen is választhatják ugyanazt a betűt.
- A saját választás szerveres visszaigazolását a felület jelezze.
- Passz gomb nincs: a tipp nélkül lejárt ciklus kihagyott tippnek számít.
- [DÖNTÉS, játékteszt után] Nincs korai körzárás: a tippciklus akkor is kivárja a határidőt, ha mindenki tippelt, hogy a betű a határidőig átgondolható és módosítható legyen.
- [DÖNTÉS, játékteszt után] Ütem: két tippciklus között 6 mp-es kiértékelő ablak mutatja, ki mit tippelt és mennyi pontot kapott. Feladványok között felugró ablak mutatja a megfejtést, az állást és a feladványon szerzett pontokat; a „Jöhet az új feladvány” gombbal zárul, és ha minden jelen lévő játékos megnyomta, azonnal indul a következő. 30 mp után csengő hang, villogó gomb és 10 mp-es visszaszámlálás figyelmeztet, utána automatikusan indul a következő feladvány.

### Pontozás és életek

| Esemény | Pont | Élet |
| --- | --- | --- |
| A betű a főfeladványban szerepel | Betűérték × főfeladványbeli előfordulások száma | Változatlan |
| Többen ugyanazt a helyes betűt választják ugyanabban a ciklusban | Minden érintett teljes pontot kap | Változatlan |
| A betű hiányzik a főfeladványból (helper-only találat is) | 0 | −1 |
| Kimaradt tipp, beleértve a kapcsolatszakadás miatt kihagyott ciklust | 0 | −1 |
| Feladvány végi automatikus teljes felfedés | 0 | Változatlan |

A kimaradt tipp életvesztése szándékos: a kivárás nem lehet kockázatmentes taktika, és így az inaktív játékos legfeljebb néhány ciklus után kiesik az adott feladványból, nem tartja fel a többieket. A szerver nem tudja megkülönböztetni a szándékos kihagyást a hálózati hibától, ezért a kapcsolatszakadás is ugyanígy számít. A felület a ciklus végén egyértelműen jelezze, ha a játékos tipp nélkül maradt és ezért életet vesztett.

Az első kiadás alap pontozást tartalmaz. Záróbetű-, hibátlansági és sorozatbónusz későbbi ötletelés és teszt tárgya.

A szervező állítja a kezdő életszámot, például 1, 2, 3 vagy 5 életre. A beállítás minden résztvevőnél azonos. Nulla életnél a játékos az aktuális feladvány végéig néző, pontjai megmaradnak. A következő feladványt ismét teljes élettel kezdi.

### Inaktív játékos kiléptetése

- Ha egy játékos két egymást követő feladványban, amelyben aktív résztvevő volt, egyetlen tippet sem küld, a szerver kilépteti a meccsből. Három életnél ez legalább hat egymást követő kihagyott ciklust jelent. Néző (0 élet) állapotban, szünetben és feladványok közötti szakaszban eltöltött idő nem számít.
- Az első teljesen kihagyott feladvány után a játékos eszközén figyelmeztetés jelenik meg („Még itt vagy?”), amely egy érintéssel nyugtázható. A nyugtázás nem tipp, a számlálót nem nullázza, csak jelzi, hogy a következő feladványban tippelnie kell.
- A kiléptetésről rövid közös értesítés jelenik meg. A kiléptetett játékos helye felszabadul. Szabad hely esetén visszatérhet a korábbi pontjaival, a következő feladványtól.
- A szabály a szervezőre is vonatkozik. Kiléptetésekor a szervezői jogosultság a 5. fejezet szerint azonnal átadódik.

### Lezárás és eredmény

- A feladvány zárul, ha minden főbetű felfedett, ha minden aktív játékos élet nélkül maradt, vagy ha a konfigurált véges cikluslimit elfogyott (tesztalap: 30).
- A záróciklusban minden érvényes tipp pontozódik a feladvány lezárása előtt.
- Minden meccsnek saját ranglistája van. Pontazonosságnál közös helyezés (1., 1., 3.). A közös első hely mindegyik érintettnek győzelemnek számít a profilban.
- A profil gyűjti a győzelmeket, a részvételeket és az eredménytörténetet.
- Eltérő hostbeállításokkal játszott meccsek összpontjából közös globális versenyrangsor az első kiadásban nem készül.

### Meccs vége és következő bajnokság

- Az utolsó feladvány után a meccseredmény-képernyő mutatja a helyezéseket, a pontokat, a saját eredményt és a megosztási lehetőséget. A vendég itt kapja meg a regisztrációs vagy belépési ajánlatot (7. fejezet).
- A szervező és minden játékos ugyanitt felajánlást kap a következő bajnokságra.
- Tesztalap: a szervező „Új bajnokság” gombja ugyanabban a szobában (azonos kóddal, linkkel és kijelző-linkkel) új lobbyt nyit az előző beállításokkal, amelyek a lobbyban módosíthatók. A játékosok „Maradok a következőre” gombbal jelzik részvételüket, és automatikusan az új lobbyba kerülnek. A többiek a lobbyban látják, ki maradt.
- Ha a játékos előbb jelez, mint a szervező, a jelzés megmarad, és az új lobby megnyitásakor bekerül.
- Ha a szervező a meccs végén kilép, a szervezői jog a 5. fejezet szerint átadódik, és az új szervező indíthatja a következő bajnokságot.
- A meccseredmény-képernyő és a következő lobby között a szoba nem jár le, amíg legalább egy résztvevő kapcsolódik (tesztalap: legfeljebb 10 perc tétlenség után zárul).

## 5. Szobák, lobby és szervezés

- Szoba létrehozásakor listázott vagy meghívós láthatóság választható.
- A nyilvános szobalista szobanevet, létszámot és állapotot mutat, például várakozó vagy folyamatban lévő játék.
- Egyszerű, szobanév-részletre szűrő kereső kell. Üres keresővel minden listázott szoba látható.
- A meghívós szobák a listában rejtve maradnak, linkkel vagy kóddal érhetők el.
- Csatlakozás linkkel, szobakóddal és QR-kóddal lehetséges, mobilalkalmazásból és webes kliensből egyaránt. A link telepített alkalmazásnál az alkalmazásban, egyébként a webes kliensben nyílik meg, amely felajánlja az alkalmazás letöltését is, de nem teszi kötelezővé.
- A lobbyban látszanak a résztvevők nevei, avatárjai, a szervező és a közös szabályok.
- A szervező a lobbyban állítja az életeket, tippidőt, feladványszámot és tartalmi választékot. A beállítások a meccs kezdetekor rögzülnek.
- Tippidő: alapértelmezés 10 másodperc, választható 5/8/10/15/20/30 másodperc.
- A pontértékeket és tartalomkonfigurációkat belső adatkezeléssel könnyen lehessen módosítani. A játékos-host saját betűponttábla-szerkesztőjét külön nem kértük.
- A szervező is játszhat, azonos szabályok szerint.
- A szervező a lobbyban és játék közben is eltávolíthat játékost. Az eltávolított játékos az adott meccsbe nem térhet vissza. Az eltávolítás naplózott.
- Késői belépés szabad hely esetén megengedett. Az új játékos az aktuális feladványt nézi, a következőt nulla meccsponttal és teljes élettel kezdi.
- A visszatérő játékos a meccs végéig a saját korábbi pontjaival és aktuális állapotával folytathatja. Új belépőt és visszatérőt külön kezelj.
- Helyfoglalás: a kapcsolatszakadás miatt lecsatlakozott játékos helye a meccs végéig foglalt, késői belépő nem veheti el. Kifejezett kilépés és inaktivitás miatti kiléptetés a helyet felszabadítja, ilyenkor a visszatérés csak szabad hely esetén lehetséges.

### Szünet és szervezőváltás

- Játék közben a szervező szünetet kérhet, folytathat és lezárhatja a meccset.
- A szünetkérés után az aktív feladvány befejeződik. A következő feladvány előtt áll meg a játék.
- A függő szünetkérést és a szünet állapotát minden résztvevő és kijelző látja.
- Rövid hálózati szakadásnál kb. 15 másodperces szervezői türelmi idő van.
- Ha addig nem tér vissza a szervező, a rendszer véletlenszerűen kiválaszt egy kapcsolódó játékost, és átadja neki a szervezői jogosultságot.
- Kifejezett kilépéskor és inaktivitás miatti kiléptetéskor az átadás azonnal történik.
- Az átadásról rövid közös értesítés jelenik meg. A szerver a játékot közben tovább működteti.
- A szervezői szerep átadása és a régi szervező saját játékoskénti visszatérése egymástól külön kezelendő.

## 6. Opcionális közös kijelző

Minden meccs automatikusan kap külön kijelző-linket. A link bármikor megnyitható tévé, tablet vagy laptop böngészőjében, és az aktuális állapothoz csatlakozik. Külön engedélyező kapcsoló szükségtelen. A kijelző minden játékmódhoz használható, és játékosférőhelyet nem foglal.

A közös kijelző mutatja az aktív feladványt, helpert, időzítőt, előnézeteket, pontállást és csatlakozási információt. A szervező a saját eszközén vezérel. A közös kijelzőn tippbevitel nincs. A célelrendezés 16:9, 1920×1080 megjelenítésre méretezve.

A játékos a telefonján vagy a böngészőjében a teljes játékhoz szükséges információt látja: aktív feladvány, helper, előnézet, időzítő, élet, pont, betűválasztás és elérhető pontállás. A közös kijelző nélküli játék teljes értékű.

## 7. Vendég, profil és belépés

- Gyors vendégcsatlakozás névvel és avatárral, mobilalkalmazásból és webről is.
- Tartós profil regisztrációval, szerkeszthető névvel, győzelmekkel és meccstörténettel.
- Körülbelül 20–30 választható alapavatár. Saját kép feltöltése csak regisztrált profillal, egyszerű kivágással és egységes megjelenítéssel.
- A játékos nevét és avatárját a társak játék közben és a ranglistán látják.
- Belépési módok az első kiadásban: e-mail és jelszó, Google, Sign in with Apple. A Facebook-belépés későbbi bővítés.
- A meccs végén a vendég néhány lépésben regisztrálhat, vagy meglévő fiókba jelentkezhet be, és megőrizheti az elért eredményt.
- A vendégnév, avatár, pontszám, helyezés és esetleges győzelem az új vagy meglévő profilhoz kapcsolható.
- Ugyanazt a meccseredményt egyszer írjuk jóvá. A tulajdonjogot a szerver ellenőrzi, más játékos eredménye nem igényelhető.

### Fiók, adatkezelés és store-megfelelés (kötelező feladatok)

- Fióktörlés az alkalmazáson belül és a webes kliensben is, adatainak törlésével (Apple és Google Play követelmény).
- Adatkezelési tájékoztató elkészítése és közzététele a domainen, linkkel az alkalmazásból, a webes kliensből és a store-adatlapokról. A szöveg tervezetét a kódoló ügynök készíti el a ténylegesen gyűjtött adatok alapján, a végleges jóváhagyás Csabáé.
- Store-adatlapokhoz szükséges adatkezelési nyilatkozatok (Google Play Data safety, Apple App Privacy) és korhatár-besorolás előkészítése.

### Felhasználói tartalom és moderálás

- Saját avatár, játékosnév és listázott szobanév felhasználói tartalom. Minimális moderálás kötelező:
  - Saját kép csak regisztrált profillal.
  - Játékos és avatár bejelentése játék közben és a ranglistán, egyszerű okválasztással. A bejelentések belső listába kerülnek.
  - Szervezői eltávolítás (5. fejezet).
  - Alap trágárságszűrő a játékosnevekre és szobanevekre.
  - Bejelentett saját avatár elrejthető és alapavatárra cserélhető belső művelettel.

## 8. Tartalomkezelés

A feladványadatbázist és betöltési folyamatot a kódoló AI alakítja ki. Csaba a későbbi adatmódosításokat és új csomagokat is az AI-n keresztül szeretné kezelni. Első kiadáshoz külön kézi tartalomszerkesztő adminfelület nem kötelező. Ez a játék létrehozásának szervezői beállítófelületétől külön funkció.

A jelenlegi táblázat (Puzzle_HUN, 577 sor a v0.9 szerint) **tesztállomány**. A teljes feladványbázist még össze kell állítani, a helperekkel együtt. Ez önálló, AI-támogatott tartalomgyártási feladat:

- A kódoló ügynök kialakítja a tartalomgyártási folyamatot: jelöltgenerálás, helper-javaslat, automatikus ellenőrzés, emberi jóváhagyásra előkészített lista, import.
- A helper opcionális mező. Filmcímnél tipikusan a rendező. Más kategóriánál csak akkor kerüljön helper, ha van értelmes, ellenőrizhető segítő adat.
- AI által javasolt tényadat (pl. rendező) csak ellenőrzött státusszal kerülhet éles tartalomba.

Kötelező automatikus ellenőrzés: duplikáció, hiányzó adat, ismeretlen karakter, hibás vagy félig kitöltött helperpár, hosszlimit. A perjeles, zárójeles alternatív szövegváltozatokat és az érzékeny tartalmat (pl. sztereotip közmondások) szerkesztői döntésre kell jelölni. Meccsen belül egy rögzített tartalom- és ponttáblaverzió érvényes.

A Char_HUN ponttábla 34 karaktert tartalmaz, a W hiányzik (ellenőrizve 2026.12.12.). A W tesztértéke 8 pont, éles tartalom előtt jóváhagyandó.

A kezdeti nyelv magyar. Filmcím és közmondás az induló fő kategória. Új kategória megfelelően ellenőrzött tartalommal bővíthető. A szövegek ékezeteit és szóhatárait őrizd meg.

## 9. Technikai és költségirány

### Elfogadott technológia

- **Kliensek:** Expo (React Native) + TypeScript. Egy kódbázisból készül az Android-, az iOS- és a webes játékoskliens. A közös kijelző a webes build része vagy azonos komponenseket használó webes nézet.
- **Játékszerver:** Node.js + TypeScript, tartósan futó WebSocket-szerver a Renderen, az egyetlen hiteles játékállapot-kezelő.
- **Adat, hitelesítés, fájltárolás:** Supabase (Postgres, Auth, Storage).
- **Játékmotor:** tiszta TypeScript csomag hálózat, tárolás és valós óra nélkül, amelyet a szerver használ, és később a LAN-szerver is használhat.
- **Mobil build és terjesztés:** EAS Build (iOS build Mac nélkül, felhőben), EAS Submit a Play- és TestFlight-feltöltéshez, EAS Update a tesztelők gyors frissítéséhez.
- **Monorepo:** pnpm workspace, tesztekkel és CI-jal.

Indoklás: a TypeScript-motor közös a szerverrel és minden klienssel, a webes játékoskliens ugyanabból a kódból készül, az iOS build Mac nélkül is elérhető.

### Kódtár

- GitHub, a Ysahyarik fiók alatt. Javasolt név: `akasztofa-bajnoksag` (privát). Létrehozása a fejlesztés első lépése.

### Domain és linkek

- Elsődleges cím: **artifictiongames.com/hangmanquiz**.
- Javasolt útvonalak: `/hangmanquiz` nyitóoldal és webes kliens, `/hangmanquiz/j/<KÓD>` meghívó, `/hangmanquiz/d/<azonosító>` közös kijelző, `/hangmanquiz/adatkezeles` adatkezelési tájékoztató.
- Technikai feltétel: az alkalmazásba nyíló linkekhez (iOS Universal Links, Android App Links) a gyökérdomain `/.well-known/` mappájában kell két fájlt kiszolgálni, és a `/hangmanquiz` útvonalat a webes kliens tárhelyére kell irányítani. Ha az artifictiongames.com jelenlegi tárhelye ezt nem engedi, tartalékként egy aldomain (pl. `hangmanquiz.artifictiongames.com`) használható, és a `/hangmanquiz` útvonal arra irányít át. Ennek ellenőrzése az első fázis része.

### Költség és üzemeltetés

- Fejlesztéshez és zárt teszthez elfogadott cél: kb. 7 USD/hó Render-alapdíj, ingyenes Supabase-kerettel. Megrendelés előtt az aktuális csomagokat és korlátokat ellenőrizni kell. Az EAS ingyenes buildkeretét is ellenőrizni kell.
- Az ingyenes Supabase-projekt inaktivitás miatti szüneteltetése ellen ütemezett életjel-feladat fut (2–3 naponta egy könnyű adatbázis-művelet). A korábbi projektben ez működött, itt újra be kell állítani és dokumentálni.
- 50–100 fős tesztelői körrel és egyszerre 4–5, legfeljebb tízfős szobával számolunk. A teljes tesztelői létszám és az egyidejű játékosszám külön adat.
- A kis szerver kapacitását mérés igazolja. Automatikus fizetős bővítés vagy más előfizetés aktiválása külön költségdöntés.
- Helyi fejlesztés legyen lehetséges. Éles hozzáférések nélkül is fusson demonstrálható helyi változat és automatizált ellenőrzés.
- A játékállapotot, határidőt, pontozást, életet és jogosultságot a szerver hitelesíti. A teljes megoldás és a jövőbeli rejtett feladványszöveg szerveroldalon marad.
- Protokollverzió-ellenőrzés: elavult tesztbuild vagy webes kliens csatlakozásakor a szerver frissítést kér.
- Hibagyűjtés (crash és szerverhiba) a tesztidőszaktól.

### Hozzáférések

Céges Google Play és Apple Developer fiók rendelkezésre áll. Csaba minden szükséges hozzáférést megad, amikor szükségessé válik. A kódoló ügynök jelezze előre, melyik lépéshez milyen hozzáférés kell (Expo-fiók, App Store Connect API-kulcs, Google Play szolgáltatásfiók, Supabase, Render, Google OAuth, Apple Sign in, domain-/tárhelykezelés).

## 10. Vizuális döntés, 2026. december 12.

Az elfogadott fekvő webes kijelző a vizuális kiindulás. A nagy betűmező, a jól elkülönülő pontállás és az ott látható avatárok rendben vannak. A színvilág és olvashatóság mobilra és a webes játékosnézetre adaptálható.

A korábbi három mobilképen látható kisállatos, növényi cirádás, mesekönyvszerű arculatot Csaba elvetette. A mobil- és webes játékosklienshez új, letisztultabb megjelenés szükséges. A fekvő képen jóváhagyott avatárok használhatók, a mobilképek dekoratív növényeit és állatos főillusztrációját el kell hagyni.

A generált képek arculati referenciák. Szövegeik, billentyűzetük, pontértékeik és egyéb részleteik nem felülírható játékszabályok. A közös kijelző célelrendezése 16:9, 1920×1080 megjelenítésre is megfelelően méretezve.

## 11. Megvalósítási fázisok és készültség

Az alábbiak szállítandó működések, a részletes fejlesztési sorrend az ügynök döntése. A teljes első kiadás a 4. fázis végére áll össze.

| Fázis | Szállítandó eredmény | Elfogadási feltétel |
| --- | --- | --- |
| 1. Játszható alap | Szoba létrehozás és csatlakozás, feladvány, helper, közös időzítés, módosítható betűválasztás, pont és élet (kimaradt tipp életvesztéssel), eredmény és következő feladvány. Telepíthető Android- és iOS-tesztbuild, működő webes játékoskliens. Domain- és linkellenőrzés | Két valódi telefonon, valamint telefon + böngésző párosításban ugyanaz a meccs helyesen lefut. A kimaradt tipp életet vesz, az azonos jó tipp mindenkinek teljes pontot ad |
| 2. Teljes baráti bajnokság | 2–10 játékos, hostbeállítások, előnézetek, opcionális webkijelző, visszatérés és helyfoglalás, késői belépés, szünet, véletlenszerű szervezőváltás, inaktív játékos kiléptetése, szervezői eltávolítás, meccsvégi „következő bajnokság” | Teljes meccs lejátszható közös kijelzővel és nélküle, vegyes mobil/webes résztvevőkkel. A visszatérés megőrzi az állapotot, a késői belépő a következő feladványnál indul, az inaktív játékos két feladvány után kiléptetődik, a következő bajnokság ugyanazzal a társasággal elindítható |
| 3. Belépés és közösségi alap | Listázott/meghívós szobák, név szerinti kereső, profil, készlet- és saját avatár, e-mail/Google/Apple belépés, vendégeredmény megőrzése, fióktörlés, bejelentés és névszűrő, adatkezelési tájékoztató | A szobalista és a meghívós csatlakozás működik. A vendégeredmény új és meglévő profilhoz is egyszer jóváírható. A fióktörlés mobilon és weben működik |
| 4. Stabil zárt teszt | Tartalomgyártási és importfolyamat, ellenőrzött induló tartalom, valós eszköztesztek, megszakításos próbák, terhelési próba, kiadható tesztbuild, store-adatlap adatkezelési nyilatkozatai, fejlesztői átadás | Play tesztterjesztésre és TestFlightra kész csomagok, élesített webes kliens. Külső hozzáférés esetén feltöltés, ennek hiányában pontosan dokumentált fennmaradó külső lépések. A mérési eredményeket és ismert korlátokat rögzítettük |

### Terhelési próba

Az első működő szerver után kell elvégezni. Lépésenként egy, három, majd öt tízfős szobát szimulálj. Az ötven egyidejű játékosos terhelést legalább fél órán át tartsd fenn. A tesztprogram betűket választ és módosít, kihagy, valamint megszakadást és visszatérést is modellez. Közös kijelző csatlakozása is szerepeljen a próbában.

Mérd az elfogadási késleltetést, cikluszárási pontosságot, hibaarányt, pont- és állapotegyezést, visszatérést, CPU- és memóriahasználatot. A mérés célja a kis szolgáltatási csomag megfelelőségének eldöntése, előre vállalt kapacitásígéret nélkül.

### Minden fázis közös minőségi feltételei

- A teljes megoldás, rejtett helperérték és jövőbeli feladvány kliensből előre nem olvasható ki.
- Az ismételt hálózati üzenet pontot vagy eredményt nem dupláz.
- A késve érkező tipp kezelése egységes és látható.
- Mobilon és böngészőben a feladvány, a saját állapot és a betűválasztás használható méretben elérhető.
- A szervező és a kijelző jogosultsága elválik a tartalomkezeléstől.
- Újracsatlakozáskor az aktuális szerverállapot helyreáll.
- A szükséges beállítások, helyi indítás, tartalomimport és tesztbuild készítése rövid dokumentációból megismételhető.
- A fejlesztési előrehaladás és a még hiányzó külső lépések külön láthatók. Teszteletlen eszközre vagy fel nem töltött buildre ne jelents kész állapotot.

## 12. Fennmaradó részletszabályok és induló alapok

Az ügynök dokumentált, módosítható tesztalapokat választhat. Ezek ideiglenes alapok, nem új, elfogadott termékdöntések.

| Téma | Használható induló alap / teendő |
| --- | --- |
| Kezdő beállítás | 3 élet, 10 feladvány, 10 mp tippidő |
| Helper-only találat | Felfed a helperben, pontot nem ad, és hibának számít (−1 élet), mert a főfeladványból hiányzik. Ezt a súgó és a tesztek is tegyék egyértelművé |
| Karaktermodell | Karakterenkénti tippelés, pl. GY = G és Y. Ékezetes karakterek külön maradnak (35 karakter W-vel). A generált mobilbillentyűzet részleteitől függetlenül ezt vedd tesztalapnak |
| Betűpontok | A Char_HUN ponttáblája az alap. W = 8 pont jelölt tesztérték, éles tartalom előtt jóváhagyandó |
| Feladványzárás | Minden főbetű felfedett, minden aktív játékos élet nélkül maradt, vagy a 30 ciklusos limit elfogyott |
| Holtverseny | Közös helyezés, pl. 1., 1., 3. A közös első hely győzelemnek számít |
| Mindenki távozott | A szerverhibától és tudatos meccslezárástól elkülönített, dokumentált türelmi idő (tesztalap: 60 mp) és megszakítás |
| Megszakított meccs | Elkülönített állapot, félkész meccsből automatikus győzelem ne keletkezzen |
| Vendég hostjog | Vendég meghívós szobát hozhat létre. Listázott szoba létrehozása regisztrált profilhoz kötött. Jól elkülönített, módosítható jogosultsági beállításként kezeld |
| Következő bajnokság | A 4. fejezet tesztalapja szerint, ugyanabban a szobában |
| Inaktív kiléptetés | Két egymást követő aktív feladvány tipp nélkül, figyelmeztetéssel az első után |
| Tényleges tesztadat | Kisebb, ellenőrzött és jelölt seedkészlettel indulhatsz. A teljes tartalombázis nem előfeltétele a technikai szeletnek |
| iOS belépési követelmények | Sign in with Apple az első kiadás része. Az aktuális platformkövetelményeket a megvalósításkor ellenőrizd |

## 13. Későbbre megőrzött irányok

Bot elleni gyakorlás, külön párbajmód és rangsorolt szabályrendszer, százfős rendezvény, egy eszközön több játékos, offline LAN, egyszerre több aktív feladvány, bónuszok, Facebook-belépés, további nyelvek, monetizáció és prémium funkciók külön fejlesztési bővítések. Az első baráti kiadás alapja tegye lehetővé ezek későbbi hozzáadását, kész megvalósításukat ez az átadás még nem kéri.

## 14. Bemásolható indítóüzenet a kódoló ügynöknek

> Olvasd el az Akasztofa_Bajnoksag_Codex_handoff_v1.1.md fájlt és a munkamappa vonatkozó instrukcióit. Valósítsd meg az első teljes, legfeljebb tízfős baráti kiadást a handoff fázisain végighaladva, Expo (React Native) + TypeScript kliensekkel, Node.js játékszerverrel (Render) és Supabase-szel. Már az első játszható szelethez Android- és iOS-tesztbuild, valamint teljes értékű webes játékoskliens tartozik. A részletes feladatbontást alakítsd ki önállóan. Órabecslést és naptári ütemezést nem kérünk. A handoffban elfogadott működési szabályokat tartsd meg, a jelölt ideiglenes részleteket dokumentált tesztalapként kezeld. Külső fiók-, aláírás- vagy költségakadálynál pontosan jelöld a hiányzó lépést, és közben folytasd a független feladatokat. A szakaszok végén röviden számolj be a működő eredményről, ellenőrzéséről és fennmaradó korlátairól.

## 15. Változásnapló

### v1.1 – 2026. december 12. (felülvizsgálati döntések)

1. Kimaradt tipp: 0 pont és −1 élet, kapcsolatszakadás esetén is. Passz gomb nincs.
2. Inaktív játékos kiléptetése két egymást követő, tipp nélküli aktív feladvány után, figyelmeztetéssel.
3. Teljes értékű webes játékoskliens a mobilalkalmazások mellett, koncepcionálisan is egyenrangú.
4. Belépés: e-mail/jelszó, Google, Sign in with Apple. Facebook később.
5. Kötelező feladat: fióktörlés (alkalmazás és web), adatkezelési tájékoztató, store-adatkezelési nyilatkozatok.
6. Moderálás: saját avatár csak regisztráltnak, bejelentés, szervezői eltávolítás, név- és szobanévszűrő.
7. A lecsatlakozott játékos helye a meccs végéig foglalt.
8. Helper opcionális. A jelenlegi 577 soros táblázat tesztállomány, a teljes feladványbázist helperrel együtt kell létrehozni.
9. Tippidő: alap 10 mp, választható 5/8/10/15/20/30 mp.
10. Meccs vége: a szervező és minden játékos felajánlást kap a következő bajnokságra ugyanabban a szobában.
11. Technológia: Expo (React Native) + TypeScript, Node.js szerver Renderen, Supabase, EAS.
12. Kódtár: GitHub, Ysahyarik fiók. Domain: artifictiongames.com/hangmanquiz.
13. Supabase-inaktivitás: ütemezett életjel-feladat.
14. Céges Google Play és Apple Developer fiók rendelkezésre áll, a hozzáférések igény szerint érkeznek.

## 16. Kiegészítés v1.1 után: név és játékmódok (döntések)

**Név:** a játék nemzetközi neve **Babelgram** (egy m-mel). A HANGMAN és a SCRABBLE betűiből kirakott név; a Bábel-utalás a többnyelvű játékmódot jelzi. Az áruházi alcím nyelvenként lokalizált (pl. „Babelgram – Akasztófa Bajnokság”). Külön domain és védjegy egyelőre nincs: a játék a `babelgram.artifictiongames.com` alatt fut, az Artifiction csatornáin promotálva; védjegy és saját domain a játék sikere esetén. A csomagazonosító (`com.artifictiongames.…`) az első áruházi feltöltés előtt véglegesítendő.

**Játékmódok:**

1. **Classic** – egy nyelv mindenre (feladvány, segítség, billentyűzet, felület). Az eredeti játék.
2. **Babelgram** – a feladványok fordulónként más-más nyelven érkeznek a latin betűs európai nyelvek közül. Első kiadás: magyar, angol, német, francia, spanyol, olasz, lengyel (bővíthető). A szervező checkboxokkal kivehet nyelveket; alapból mind aktív.
   - A segítség alapból a játékos saját (felületi) nyelvén jelenik meg. Opció (nehezítés): a segítség a feladvány nyelvén.
   - Saját nyelvű segítségnél a segítség betűire nem lehet tippelni, és a „csak a segítségben szerepel” szabály nem érvényes. A segítség **arányosan** nyílik: amekkora hányada felfedett a feladványnak, akkora hányada a segítségnek is, nyelvtől és hossztól függetlenül. A felnyíló lapkák véletlenszerűek (azonos nyelvű játékosoknál ugyanazok). Rossz tipp nem fed fel semmit.
   - Szólásoknál a segítség a játékos nyelvén a helyi megfelelő; filmeknél a rendező.
   - Közös kijelzőn a segítség nyelvei néhány másodpercenként váltakoznak a jelen lévő játékosok nyelvei között.
3. **Babelgram Hardcore** – minden írásrendszer (arab, héber, kínai, koreai, görög, cirill…). „Hamarosan” jelöléssel szerepel; ugyanazok a segítségopciók.

**Tartalommodell:** egy fogalom több nyelvi változattal (`packages/content/src/babel.ts`). Filmeknél a hivatalos helyi cím (ellenőrizhető forrásból, pl. Wikidata vagy helyi Wikipédia – a gépi fordítás kitalált címeket adhat), szólásoknál a helyi megfelelő; ha nincs megfelelő, az a nyelv kimarad. Minden változat anyanyelvi jóváhagyás után kerül élesbe.

**Ábécé nyelvenként:** ami a nyelv ábécéjében önálló betű, az külön billentyű (HU: Á, É…; PL: Ą, Ł…; ES: Ñ; DE: Ä, Ö, Ü, ẞ); a nem önálló mellékjelek az alapbetűre vonódnak össze (FR/IT/ES ékezetek). Felfedéskor az eredeti karakter látszik. Betűpontok nyelvenként: magyar a kézi táblázatból, a többi betűgyakoriságból számolva (ideiglenes).
