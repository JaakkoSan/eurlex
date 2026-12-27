# PROJECT.md: eurlex-mcp

Oma Claude-liitin EU-säädöksille ja EU-tuomioistuimen ratkaisuille. Tehty 31.10.2026 Finlex-liittimen mallilla.

## Päätökset

- Lähteenä EU:n julkaisutoimiston Cellar (sisältöneuvottelu CELEX-numerolla ja SPARQL), koska se ei vaadi rekisteröitymistä. EUR-Lexin verkkosivut vastaavat automaattisille pyynnöille botintorjunnan haasteella (202), joten niitä ei käytetä. EUR-Lexin SOAP-palvelu vaatisi rekisteröitymisen.
- Cloudflare Worker, tilaton MCP (Streamable HTTP, JSON-vastaukset). Ei ajonaikaisia riippuvuuksia.
- Ei tallennusta. Välimuisti vain Cloudflaren Cache API:ssa ja isolaatin muistissa.
- Oletuksena uusin jo voimassa oleva konsolidoitu teksti; tulevat versiot merkitään näkyvästi.
- Asiakirja jäsennetään kerran hakemistoksi ja tallennetaan osina (ilmaistason 10 ms CPU-raja). Osien määrä on rajattu, koska jokainen tallennus on alipyyntö (enintään 50).
- Rakenteinen tulos (v1.4.0): jokaisella työkalulla on `outputSchema` (juuri `type: object`, `oneOf` onnistunut tulos tai `{ virhe }`) ja vastauksessa `structuredContent` tekstin rinnalla. Teksti muodostetaan täydestä datasta ennallaan, ja rakenteinen kopio sovitetaan skeemaan ja rajataan (merkkijono 300 merkkiä, nimet 1000, artiklan, liitteen ja tuomion kohtien teksti 50 000 eli sama raja kuin tekstitulosteessa, listat 50-200 alkiota; rajattu merkkijono päättyy merkkiin …). Virhekoodit: `syote`, `ei_loydy`, `raja`, `lahde`, `yleinen`; virheen `viesti` on sama kuin virheen teksti. Lähde-olio `{ nimi, linkki, haettu }`. Vapaat arvot (laji, tila, näkymä) ovat tavallisia merkkijonoja, eivät enumeja.
- Rakenteinen tulos lisättiin olemassa olevaan MCP-koodiin (`src/index.js`, `src/tools.js`) eikä liitintä siirretty yhteiseen runkoon: siirto olisi muuttanut protokollakäyttäytymistä (Origin-tarkistus, syötteen tarkistus ennen hakua, virhetekstit), ja tekstitulosteiden piti pysyä täsmälleen ennallaan.
- Runkosiirto (v1.5.0, tunnus 39, koodiajon vaihe 2): MCP-käsittely on yhteisessä rungossa (`src/mcp-runko.js`, mcp-runko 1.3.1, kopio jaa-runko.mjs:llä, ei muokata tässä repossa). Työkalut pysyvät `TOOLS` + `callTool`-muodossa rungon vanhalla polulla, joten tools/list ja työkalujen tulosteet (teksti ja structuredContent) ovat täsmälleen ennallaan (verrattu ennen/jälkeen: initialize-ohje, tools/list, virhevastaukset). Muutokset: protokolla 2025-11-25 ja 2026-07-28 tuettu, Origin-tarkistus (vieras Origin 403; claude.ai ja Originiton pyyntö kelpaavat), julkinen /mcp tai salainen polku `MCP_PATH_SECRET` kuten ennen, käyttöraja (SESSION_LIMITER, IP_LIMITER) kuten ennen, mutta rajan täyttyessä virhe on pelkkä teksti ilman structuredContentia. User-Agent pysyy ennallaan. `test/runko.mjs` (ei verkkoa) tarkistaa kopion eheyden ja käytöksen.
- Uudelleenkäytön ehdot: komission päätös 2011/833/EU (luettu Cellarista 31.10.2026): uudelleenkäyttö sallittu kaupallisesti ja ei-kaupallisesti maksutta (4 ja 9 artikla), ehtoina lähteen mainitseminen ja merkityksen vääristämättä jättäminen (6 artikla).

## Rakenne

- `src/index.js`: MCP-protokolla ja käyttörajoitus
- `src/tools.js`: työkalujen määrittelyt ja toteutus, version valinta, hakemiston osat
- `src/cellar.js`: säädös- ja tuomioviitteen tulkinta, SPARQL-kyselyt, asiakirjan haku
- `src/doc.js`: XHTML/HTML-asiakirjan jäsennys kappaleiksi ja hakemistoksi (artiklat, johdanto-osa, liitteet, sisällysluettelo, muutosmerkintöjen selite; tuomioista numeroidut kohdat, väliotsikot ja tuomiolauselma)
- `src/products.js`: Safety Gate -viikkoraporttien ja EUDAMED-rajapinnan haku ja jäsennys
- `src/skeemat.js`: rakenteisen tuloksen skeemat (outputSchema), sovitus skeemaan ja rajaus
- `src/http.js`: HTTP, Cache API ja isolaatin muistivälimuisti
- `src/xml.js`: pieni XML-jäsennin (sama kuin Finlex-liittimessä)
- `test/smoke.mjs`: savutesti oikeaa rajapintaa vasten (myös rakenteisen tuloksen tarkistus)
- `test/offline.mjs` ja `test/rakenne.mjs`: verkottomat tarkistukset (työkalumäärittelyt, rakenteinen tulos korvikevastauksilla, sovitus ja rajaus)

## Muutokset

- 31.10.2026 v1.0: hae_eu_saadoksia, eu_saados_tiedot, hae_eu_artikla, etsi_eu_saadoksesta.
- 31.10.2026 v1.0.1: säädöksen tunnistus, perustiedot ja versiot yhtenä välimuistimerkintänä; sisällysluettelo omana osanaan (vähemmän välimuistilukuja kutsua kohden, tuotannossa artiklahaku oli 7–12 ms).
- 31.10.2026 v1.1.0: EU-tuomioistuimen ratkaisut: hae_eu_tuomioita (tulkitun säädöksen ja artiklan mukaan tai otsikon sanoilla) ja eu_tuomio (tuomiolauselma, kohdat, sanahaku). Ennen vuotta 1999 annettujen asetusten numero kahdella vuosinumerolla (N:o 2913/92).
- 1.11.2026 v1.2.0: tuotevaroitukset (EU Safety Gate -viikkoraportit suomeksi, haku sanalla, viivakoodilla, tuoteluokalla ja ilmoittajamaalla) ja eu_laiterekisteri (EUDAMEDin julkinen rajapinta: laite UDI-DI:llä, toimija ja laitteet SRN:llä, toimijahaku nimellä). CosIngille ei löytynyt virallista avointa lähdettä, joten se jätettiin pois.
- 1.11.2026 v1.3.0: komission säädösehdotukset: hae_eu_ehdotuksia ja eu_ehdotus (menettely, tila, vaiheet, hyväksytty säädös, muutettavat säädökset). hae_eu_artikla ja etsi_eu_saadoksesta toimivat COM-tunnuksella; eu_saados_tiedot ohjaa ehdotuksen eu_ehdotus-näkymään. Monitiedostoiset kieliversiot (Cellarin 300-vastaus) yhdistetään.
- 8.12.2026 v1.4.0: rakenteinen tulos (`structuredContent` ja `outputSchema`) kaikille kymmenelle työkalulle; tekstitulosteet ennallaan (vertailu vanhaan koodiin 205 kutsulla, 0 eroa). Virhe- ja tyhjät tulokset myös rakenteisina.
- 11.12.2026 v1.5.0: siirto yhteiseen runkoon (mcp-runko 1.3.1; koodiajon vaihe 2, tunnus 39); tools/list ja työkalujen tulosteet ennallaan, uutena protokollat 2025-11-25 ja 2026-07-28 sekä Origin-tarkistus. Testit: `test/runko.mjs` ja koko sarja.
- 27.12.2026 v1.6.0: eu_laiterekisteri ei enää hae laitteita. Komission rajapinta poisti `udi`-osoitteen (404), ja liitin näytti sen takia jokaisesta laitteesta "ei laitetta EUDAMEDissa" ja valmistajasta "laitteita 0". Nyt UDI-haku kertoo, ettei laitetta tarkistettu, ja antaa linkin verkkohakuun; 404 lähteestä on lähdevirhe eikä tyhjä tulos. Koko aineiston lataus (yli 1 Gt päivässä) vaatisi oman tietokannan: ei tehty.
- 27.12.2026 v1.6.0: komission ehdotusten tila ja hyväksytty säädös puuttuivat satunnaisesti, koska julkaisutoimiston SPARQL-osoitteen osa palvelimista antaa menettelyn tiedot vajaina. Vajaa vastaus haetaan nyt uudelleen (enintään 8 kertaa), vain täysi jää muistiin, ja jos tietoa ei saada, vastaus sanoo sen.
