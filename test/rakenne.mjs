// Rakenteisen tuloksen (structuredContent + outputSchema) offline-testit: ei verkkoa.
// Safety Gate ja EUDAMED ajetaan korvikevastauksilla; sovitus, rajaus ja virhemuoto yksikkötestataan suoraan.
// Cellar-työkalujen rakenne tarkistetaan live-savutestissä (node test/smoke.mjs).
import { TOOLS, callTool } from "../src/tools.js";
import { TULOSSKEEMAT, sovita, mahduta, VIRHEKOODIT } from "../src/skeemat.js";
import { tarkista } from "./skeematarkistin.mjs";

function check(cond, label) {
  console.log(`${cond ? "OK  " : "FAIL"} ${label}`);
  if (!cond) process.exitCode = 1;
}

// ---------- Korvikevastaukset: Safety Gate ja EUDAMED ----------

const sgRaportti = (n) =>
  `<root>${[1, 2, 3].map((i) => `<notifications><caseNumber>SR/0${n}${i}00/26</caseNumber><reference>https://example.test/${n}${i}</reference><category>${i % 2 ? "Kosmetiikka" : "Lelut"}</category><product>Geelilakka</product><brand>Merkki${i}</brand><name>Nimi &amp; Co</name><barcode>400638133393${i}</barcode><riskType>Kemiallinen</riskType><danger>Sisältää TPO-ainetta ${"x".repeat(i === 2 ? 1500 : 10)}</danger><measures>Viranomaisen määräämien toimenpiteiden kohteena olevan talouden toimijan tyyppi: JälleenmyyjäToimenpideluokka: Myynnin kieltoVoimaantulopäivä: 15/05/2026</measures><description>${"y".repeat(i === 2 ? 5000 : 20)}</description><notifyingCountry>Suomi</notifyingCountry><level>Vakava riski</level></notifications>`).join("")}</root>`;
const sgLista = `<r>${[1, 2].map((n) => `<weeklyReport><reference>2026/${n}</reference><publicationDate>0${n}/05/2026</publicationDate><URL>https://ec.europa.eu/safety-gate-alerts/api/download/weeklyReport/${n}/xml/fi</URL></weeklyReport>`).join("")}</r>`;
const toimijat = [
  { ACTOR_ID: "FI-MF-000000001", VERSION: 1, NAME: "Testi Oy", ABBREVIATED_NAME: "Testi", ACTOR_TYPE: "Manufacturer", STATUS: "Active", ACT_ADDR_CITY_NAME: "Helsinki", ACT_ADDR_COUNTRY_NAME: "Suomi" },
];
const laitteet = [
  { PRIMARY_DI: 123456789012, VERSION_NUMBER: 1, BASIC_UDI: "BU1", TRADE_NAME: "Laite", DEVICE_NAME: "Laite A", MF_NAME: "Testi Oy", MF_SRN: "FI-MF-000000001", RISK_CLASS_ID: 1, APPLICABLE_LEGISLATION_ID: 1, STERILE: "1", DEVICE_CRITERION: "LEGACY" },
];
const viitteet = [
  { CODE: "RISK_CLASS_ID", ID: 1, VALUE: "I luokka" },
  { CODE: "APPLICABLE_LEGISLATION_ID", ID: 1, VALUE: "MDR (asetus (EU) 2017/745)" },
];

const alkuperainenFetch = globalThis.fetch;
globalThis.fetch = async (input) => {
  const u = new URL(typeof input === "string" ? input : input.url);
  if (u.host === "ec.europa.eu") return new Response(u.pathname.includes("/list/") ? sgLista : sgRaportti(Number(u.pathname.match(/weeklyReport\/(\d+)\//)[1])));
  if (u.host === "api.datalake.sante.service.ec.europa.eu") {
    const p = u.searchParams;
    const tyyppi = u.pathname.split("/").pop();
    const value = tyyppi === "reference" ? viitteet : tyyppi === "actors" ? toimijat.filter((a) => !p.get("ACTOR_ID") || a.ACTOR_ID === p.get("ACTOR_ID")) : laitteet.filter((d) => !p.get("PRIMARY_DI") || String(d.PRIMARY_DI) === p.get("PRIMARY_DI"));
    return new Response(JSON.stringify({ value }));
  }
  return new Response("", { status: 503 });
};

async function kutsu(nimi, args) {
  const r = await callTool(nimi, args);
  return { ...r, teksti: r.content.map((c) => c.text).join("\n") };
}
const sk = (nimi, r) => tarkista(TULOSSKEEMAT[nimi], r.structuredContent);

// 1. outputSchema on jokaisella työkalulla: juuri type object, oneOf tulos/virhe
for (const t of TOOLS) {
  const o = t.outputSchema;
  check(o?.type === "object" && Array.isArray(o.oneOf) && o.oneOf.length >= 2, `${t.name}: outputSchema (juuri object, oneOf tulos/virhe)`);
  const v = o.oneOf.at(-1).properties?.virhe?.properties?.koodi?.enum;
  check(JSON.stringify(v) === JSON.stringify(VIRHEKOODIT), `${t.name}: virhekoodit ${VIRHEKOODIT.join("|")}`);
}

// 2. Safety Gate: rakenne vastaa skeemaa, teksti ennallaan, rajaus
{
  const r = await kutsu("tuotevaroitukset", { kategoria: "kosmetiikka", viikkoja: 2 });
  const d = r.structuredContent;
  check(!r.isError && sk("tuotevaroitukset", r).length === 0, `tuotevaroitukset: rakenne skeeman mukainen ${sk("tuotevaroitukset", r).slice(0, 3)}`);
  check(d.osumia === 4 && d.halytykset.length === 4 && d.lahde.nimi && d.lahde.linkki && d.lahde.haettu, "tuotevaroitukset: osumat ja lähde {nimi, linkki, haettu}");
  check(d.halytykset.every((x) => (x.kuvaus ?? "").length <= 1001 && (x.vaara ?? "").length <= 1001), "tuotevaroitukset: pitkät kentät rajattu");
  check(r.teksti.includes("SR/01100/26") && r.teksti.includes("Lähde: EU Safety Gate"), "tuotevaroitukset: teksti sisältää numeron ja lähteen");
  // Teksti käyttää täyttä dataa: kuvaus katkaistaan tekstissä 300 merkkiin (trimTo), ei rakenteen rajaan.
  const tyhja = await kutsu("tuotevaroitukset", { hakusana: "ei-ole-tata", viikkoja: 2 });
  check(tyhja.structuredContent.osumia === 0 && tyhja.structuredContent.halytykset.length === 0 && sk("tuotevaroitukset", tyhja).length === 0, "tuotevaroitukset: ei osumia -> tyhjä lista, ei virhe");
}

// 3. EUDAMED: kaikki kolme hakutapaa
{
  const a = await kutsu("eu_laiterekisteri", { udi_di: "123456789012" });
  check(!a.isError && sk("eu_laiterekisteri", a).length === 0 && a.structuredContent.laitteet[0].udi_di === "123456789012", `eu_laiterekisteri udi_di: rakenne (udi_di merkkijonona) ${sk("eu_laiterekisteri", a).slice(0, 3)}`);
  check(a.structuredContent.laitteet[0].ominaisuudet.includes("steriili") && a.structuredContent.laitteet[0].saados.includes("legacy"), "eu_laiterekisteri: ominaisuudet ja säädös");
  const b = await kutsu("eu_laiterekisteri", { srn: "FI-MF-000000001" });
  check(sk("eu_laiterekisteri", b).length === 0 && b.structuredContent.toimija.srn === "FI-MF-000000001" && b.structuredContent.laitteita_yhteensa === 1, "eu_laiterekisteri srn: toimija ja laitteet");
  const c = await kutsu("eu_laiterekisteri", { valmistaja: "testi", maa: "FI" });
  check(sk("eu_laiterekisteri", c).length === 0 && c.structuredContent.toimijat.length === 1, "eu_laiterekisteri valmistaja: toimijat");
  const d = await kutsu("eu_laiterekisteri", { udi_di: "000" });
  check(sk("eu_laiterekisteri", d).length === 0 && d.structuredContent.laitteet.length === 0 && /ei laitetta/.test(d.structuredContent.huomautus), "eu_laiterekisteri: ei laitetta -> tyhjä lista ja huomautus");
}

// 4. Virheet: sama teksti, rakenteinen virhe oikealla koodilla
{
  const tapaukset = [
    ["tuotevaroitukset", { hakusana: "a" }, "syote"],
    ["eu_laiterekisteri", {}, "syote"],
    ["eu_laiterekisteri", { srn: "abc" }, "syote"],
    ["eu_laiterekisteri", { valmistaja: "testi", maa: "Atlantis" }, "syote"],
    ["hae_eu_saadoksia", {}, "syote"],
    ["hae_eu_artikla", { saados: "2016/679" }, "syote"],
    ["eu_ehdotus", { ehdotus: "" }, "syote"],
    ["eu_tuomio", { tuomio: "foo" }, "syote"],
  ];
  for (const [n, args, koodi] of tapaukset) {
    const r = await kutsu(n, args);
    const v = r.structuredContent?.virhe;
    check(r.isError && v?.koodi === koodi && v.viesti === r.teksti && sk(n, r).length === 0, `${n} ${JSON.stringify(args)}: virhe ${koodi}, viesti = teksti`);
  }
  // Lähdevirhe (Cellar ei vastaa: korvike palauttaa 503) -> lahde
  const r = await kutsu("hae_eu_saadoksia", { hakusana: "tietosuoj" });
  check(r.isError && r.structuredContent?.virhe?.koodi === "lahde" && /ei vastannut/.test(r.teksti), "lähdevirhe: koodi lahde");
  const tuntematon = await callTool("ei_ole_tyokalu", {});
  check(tuntematon.isError && tuntematon.structuredContent === undefined && tuntematon.content[0].text === "Tuntematon työkalu: ei_ole_tyokalu", "tuntematon työkalu: vanha teksti");
}

// 5. Sovitus: ei-merkkijonoarvot, tyhjät, ääriarvot (150 000 merkin kentät)
{
  const s = TULOSSKEEMAT.hae_eu_artikla;
  const iso = "x".repeat(150_000);
  const d = sovita(
    { lahde: { nimi: iso, linkki: iso, haettu: "t" }, tunnus: 123, celex: iso, eli: "   ", nimi: iso, nimen_kieli: "fi", voimassa: "kyllä", kieli: "fi", versio: { laji: "x", celex: "c", paiva: "", tulevat_paivat: [iso], huomautus: iso }, osa: "artikla", numero: 6, otsikko: iso, teksti: iso, muutosmerkinnat: iso },
    s,
  );
  check(d.tunnus === "123" && d.numero === "6", "sovita: luku -> merkkijono");
  check(d.eli === null && d.versio.paiva === null, "sovita: pelkät välilyönnit ja tyhjä -> null kun skeema sallii");
  check(d.teksti.length === 50_001 && d.teksti.endsWith("…"), "sovita: artiklan teksti rajattu 50 000 merkkiin");
  check(d.celex.length === 301 && d.nimi.length === 1001 && d.otsikko.length === 601 && d.lahde.linkki.length === 2001, "sovita: muut merkkijonot rajattu (300, nimi 1000, otsikko 600, linkki 2000)");
  check(d.versio.tulevat_paivat[0].length === 301 && d.versio.huomautus.length === 1001, "sovita: listan alkiot ja huomautus rajattu");
  const lista = sovita({ virhe: { koodi: "syote", viesti: "v".repeat(5000) } }, TULOSSKEEMAT.eu_ehdotus);
  check(lista.virhe.viesti.length === 2001, "sovita: virheen viesti rajattu 2000 merkkiin");
  const iso2 = sovita({ saadokset: Array.from({ length: 500 }, (_, i) => ({ tunnus: String(i), celex: "c", paiva: null, voimassa: null, nimi: "n" })), lahde: { nimi: "a", linkki: "b", haettu: "c" }, sivu: "2", lisaa: true, huomautus: null }, TULOSSKEEMAT.hae_eu_saadoksia);
  check(iso2.saadokset.length === 50 && iso2.sivu === 2, "sovita: lista rajattu ja merkkijono -> kokonaisluku");
}

// 6. Ääriarvot kaikille työkaluille: skeemasta muodostettu täysi data (150 000 merkin kentät, 500 alkion listat)
{
  const taytto = (sk, avain = "") => {
    if (sk.anyOf) return taytto(sk.anyOf.find((a) => a.type !== "null") ?? sk.anyOf[0], avain);
    if (sk.type === "string") return "x".repeat(150_000);
    if (sk.type === "integer") return 7;
    if (sk.type === "boolean") return true;
    if (sk.type === "array") return Array.from({ length: 500 }, () => taytto(sk.items, avain));
    if (sk.type === "object") return Object.fromEntries(Object.entries(sk.properties ?? {}).map(([k, v]) => [k, taytto(v, k)]));
    return null;
  };
  for (const [nimi, sk] of Object.entries(TULOSSKEEMAT)) {
    for (const [i, haara] of sk.oneOf.filter((h) => !h.properties?.virhe).entries()) {
      const d = mahduta(sovita(taytto(haara), sk));
      const koko = JSON.stringify(d).length;
      const v = tarkista(sk, d);
      check(koko <= 60_000 && v.length === 0 && (d.lahde?.nimi ?? "x").length > 0, `${nimi}[${i}]: 150 000 merkin kentät ja 500 alkion listat mahtuvat budjettiin (${koko} merkkiä) ${v.slice(0, 2)}`);
    }
  }
  const pitkaVirhe = mahduta(sovita({ virhe: { koodi: "yleinen", viesti: "v".repeat(150_000) } }, TULOSSKEEMAT.eu_tuomio));
  check(JSON.stringify(pitkaVirhe).length <= 60_000 && pitkaVirhe.virhe.koodi === "yleinen", "virheen viesti mahtuu budjettiin");
}

// 7. Rakenne skalaarikentässä: merkkijonoksi tai null (EUDAMED-kentät, joiden tyyppi poikkeaa)
{
  const sk = TULOSSKEEMAT.eu_laiterekisteri;
  const d = sovita(
    {
      lahde: { nimi: "a", linkki: "b", haettu: "c" },
      haku: "toimijat",
      toimija: null,
      toimijat: [{ nimi: { a: 1 }, lyhenne: { b: 2 }, tyyppi: ["x"], srn: ["FI"], tila: ["Active"], alv_tunnus: null, osoite: { k: "v" }, puhelin: [1, 2], verkkosivu: null }],
      toimijoita_yhteensa: { n: 1 },
      laitteita_yhteensa: [3],
      laitteet: [{ udi_di: 5, basic_udi: null, nimi: "n", malli: { m: 1 }, tuotenumero: null, valmistaja: null, valmistaja_srn: null, valtuutettu_edustaja: null, valtuutetun_srn: null, riskiluokka: null, saados: null, markkinatila: null, ensimmainen_markkinamaa: null, emdn: null, erityinen_tyyppi: null, ominaisuudet: [] }],
      haku_verkossa: "u",
      huomautus: { h: 1 },
    },
    sk,
  );
  const t = d.toimijat[0];
  check(t.nimi === '{"a":1}' && t.lyhenne === '{"b":2}' && t.tila === '["Active"]' && t.alv_tunnus === null, "sovita: olio tai lista merkkijonokentässä -> JSON-merkkijono");
  check(d.toimijoita_yhteensa === null && d.laitteita_yhteensa === null && d.laitteet[0].malli === '{"m":1}', "sovita: olio tai lista lukukentässä -> null, malli -> merkkijono");
  const alku = tarkista(sk, d);
  check(alku.length === 0, `sovita: skalaarisovituksen jälkeen skeeman mukainen ${alku.slice(0, 3)}`);
}

// 8. EUDAMED-vastaus odottamattomilla tyypeillä kulkee työkalun läpi skeeman mukaisena
{
  toimijat.push({ ACTOR_ID: "FI-MF-000000002", VERSION: 1, NAME: "Outo Oy", ABBREVIATED_NAME: { x: 1 }, ACTOR_TYPE: "Manufacturer", STATUS: ["Active"] });
  laitteet.push({ PRIMARY_DI: 55, VERSION_NUMBER: 1, DEVICE_MODEL: { a: 1 }, TRADE_NAME: "T", MF_SRN: "FI-MF-000000001" });
  const r = await kutsu("eu_laiterekisteri", { valmistaja: "outo", maa: "FI" });
  check(!r.isError && sk("eu_laiterekisteri", r).length === 0, `eu_laiterekisteri: odottamattomat kenttätyypit -> skeeman mukainen ${sk("eu_laiterekisteri", r).slice(0, 2)}`);
  const l = await kutsu("eu_laiterekisteri", { udi_di: "55" });
  check(!l.isError && sk("eu_laiterekisteri", l).length === 0 && l.structuredContent.laitteet[0].malli === '{"a":1}', "eu_laiterekisteri: DEVICE_MODEL-olio -> merkkijono");
}

globalThis.fetch = alkuperainenFetch;
