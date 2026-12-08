// Rakenteisen tuloksen (structuredContent) skeemat ja sovitus. Tekstitulosteet muodostetaan täydestä datasta
// tools.js:ssä; tässä tiedostossa vain rakenteisen kopion kuvaus (outputSchema), sovitus skeemaan ja rajaus.

export const VIRHEKOODIT = ["syote", "ei_loydy", "raja", "lahde", "yleinen"];

const S = { type: "string" };
const SN = { anyOf: [{ type: "string" }, { type: "null" }] };
const I = { type: "integer" };
const IN = { anyOf: [{ type: "integer" }, { type: "null" }] };
const B = { type: "boolean" };
const BN = { anyOf: [{ type: "boolean" }, { type: "null" }] };
const lista = (items) => ({ type: "array", items });
const olio = (properties, required = Object.keys(properties)) => ({ type: "object", properties, required });

const LAHDE = olio({ nimi: S, linkki: S, haettu: S });
const VIRHE = olio({ koodi: { type: "string", enum: VIRHEKOODIT }, viesti: S });

/** Skeema: onnistunut tulos (tai useampi muoto) tai { virhe }. Juurella type object. */
const virheTai = (...tulokset) => ({
  type: "object",
  oneOf: [...tulokset, olio({ virhe: VIRHE })],
});

// Säädöksen versio: laji konsolidoitu | alkuperainen | ehdotus (vapaa merkkijono, ei enumia).
const VERSIO = olio({ laji: S, celex: S, paiva: SN, tulevat_paivat: lista(S), huomautus: SN });
const SAADOS = {
  tunnus: S,
  celex: S,
  eli: SN,
  nimi: S,
  nimen_kieli: S,
  voimassa: BN,
  voimassaolo_paattyy: SN,
};

const saadosTiedot = olio({
  lahde: LAHDE,
  ...SAADOS,
  kieli: S,
  versio: VERSIO,
  annettu: SN,
  voimaantulo: lista(S),
  konsolidoidut_versiot: lista(olio({ paiva: S, celex: S, voimassa: B })),
  konsolidoituja_yhteensa: I,
  muuttavat: lista(olio({ tunnus: S, paiva: S, nimi: SN })),
  muuttavia_yhteensa: I,
  kumoavat: lista(olio({ tunnus: S, paiva: S, nimi: SN })),
  rakenne: olio({ artikloja: I, liitteita: I, perustelukappaleita: I }),
  sisallys: SN,
});

const ehdotusTiedot = olio({
  lahde: LAHDE,
  tunnus: S,
  celex: S,
  nimi: S,
  nimen_kieli: S,
  kieli: S,
  annettu: SN,
  valmistellut: SN,
  menettely: SN,
  menettelyn_tyyppi: SN,
  tila: SN,
  hyvaksytty_paiva: SN,
  hyvaksytyt_saadokset: lista(olio({ tunnus: S, celex: S, nimi: SN })),
  muuttaisi: lista(S),
  muuttaisi_yhteensa: I,
  vaiheet: lista(olio({ alkaa: S, paattyy: SN, kertaa: I, nimi: S, toimielin: SN })),
  vaiheita_yhteensa: I,
  menettely_linkki: SN,
  huomautus: S,
});

const TOIMIJA = olio({ nimi: S, lyhenne: SN, tyyppi: SN, srn: S, tila: SN, alv_tunnus: SN, osoite: SN, puhelin: SN, verkkosivu: SN }, ["nimi", "srn"]);
const LAITE = olio(
  {
    udi_di: S,
    basic_udi: SN,
    nimi: S,
    malli: SN,
    tuotenumero: SN,
    valmistaja: SN,
    valmistaja_srn: SN,
    valtuutettu_edustaja: SN,
    valtuutetun_srn: SN,
    riskiluokka: SN,
    saados: SN,
    markkinatila: SN,
    ensimmainen_markkinamaa: SN,
    emdn: SN,
    erityinen_tyyppi: SN,
    ominaisuudet: lista(S),
  },
  ["udi_di", "nimi"],
);

export const TULOSSKEEMAT = {
  hae_eu_saadoksia: virheTai(
    olio({
      lahde: LAHDE,
      sivu: I,
      lisaa: B,
      saadokset: lista(olio({ tunnus: S, celex: S, paiva: SN, voimassa: BN, nimi: S })),
      huomautus: SN,
    }),
  ),
  eu_saados_tiedot: virheTai(saadosTiedot, ehdotusTiedot),
  hae_eu_artikla: virheTai(
    olio({
      lahde: LAHDE,
      ...SAADOS,
      kieli: S,
      versio: VERSIO,
      osa: S,
      numero: S,
      otsikko: SN,
      teksti: S,
      muutosmerkinnat: SN,
    }),
  ),
  etsi_eu_saadoksesta: virheTai(
    olio({
      lahde: LAHDE,
      ...SAADOS,
      kieli: S,
      versio: VERSIO,
      hakusana: S,
      osumat: lista(olio({ kohta: S, ote: S })),
      lisaa: B,
    }),
  ),
  hae_eu_tuomioita: virheTai(
    olio({
      lahde: LAHDE,
      otsikko: SN,
      sivu: I,
      lisaa: B,
      tuomiot: lista(
        olio({
          asianumero: S,
          paiva: SN,
          ecli: SN,
          nimi: S,
          asiasanat: SN,
          tulkitut_kohdat: lista(S),
        }),
      ),
      huomautus: SN,
    }),
  ),
  eu_tuomio: virheTai(
    olio({
      lahde: LAHDE,
      asianumero: S,
      celex: S,
      ecli: SN,
      annettu: SN,
      nimi: S,
      tulkitut_saannot: lista(S),
      nakyma: S,
      tuomiolauselma: SN,
      kohtia_yhteensa: IN,
      rakenne: lista(olio({ otsikko: S, alkaa_kohdasta: I })),
      pyydetyt_kohdat: SN,
      hakusana: SN,
      osumat: lista(olio({ kohta: S, ote: S })),
      osumia_yli_rajan: B,
      teksti: SN,
    }),
  ),
  hae_eu_ehdotuksia: virheTai(
    olio({
      lahde: LAHDE,
      sivu: I,
      lisaa: B,
      ehdotukset: lista(
        olio({
          tunnus: S,
          celex: S,
          paiva: SN,
          menettelyt: lista(S),
          tila: SN,
          hyvaksytyt_saadokset: lista(S),
          nimi: S,
        }),
      ),
      huomautus: SN,
    }),
  ),
  eu_ehdotus: virheTai(ehdotusTiedot),
  tuotevaroitukset: virheTai(
    olio({
      lahde: LAHDE,
      jakso: olio({ alkaa: SN, paattyy: SN, raportteja: I, halytyksia_yhteensa: I }),
      suodattimet: olio({ hakusana: SN, kategoria: SN, maa: SN }),
      osumia: I,
      halytykset: lista(
        olio({
          numero: SN,
          paiva: S,
          kategoria: SN,
          tuote: SN,
          merkki: SN,
          nimi: SN,
          malli: SN,
          viivakoodi: SN,
          era: SN,
          kuvaus: SN,
          riskitaso: SN,
          riskin_tyyppi: SN,
          vaara: SN,
          toimenpiteet: lista(S),
          verkkokauppa: SN,
          ilmoittaja: SN,
          alkuperamaa: SN,
          linkki: SN,
        }),
      ),
      haku_verkossa: S,
      huomautus: SN,
    }),
  ),
  eu_laiterekisteri: virheTai(
    olio({
      lahde: LAHDE,
      haku: S,
      toimija: { anyOf: [TOIMIJA, { type: "null" }] },
      toimijat: lista(TOIMIJA),
      toimijoita_yhteensa: IN,
      laitteita_yhteensa: IN,
      laitteet: lista(LAITE),
      haku_verkossa: SN,
      huomautus: SN,
    }),
  ),
};

// ---------- Sovitus skeemaan ja rajaus ----------
// Ulkoinen data voi olla odottamattoman tyyppistä tai mielivaltaisen pitkää. Rakenteeseen viedään skeemaan sovitettu ja
// rajattu kopio; teksti muodostetaan täydestä datasta, joten tekstitulosteet eivät muutu.

export const MAX_KENTTA = 300;
const MAX_LISTA = 200;
const AVAIN_RAJAT = {
  teksti: 50_000, // säädöksen artikla, liite tai tuomion kohdat: sama raja kuin tekstitulosteessa (50 000 merkkiä)
  sisallys: 20_000,
  tuomiolauselma: 20_000,
  tulkitut_saannot: 1000,
  nimi: 1000,
  viesti: 2000,
  kuvaus: 1000,
  vaara: 1000,
  toimenpiteet: 600,
  otsikko: 600,
  asiasanat: 600,
  osoite: 600,
  huomautus: 1000,
  muutosmerkinnat: 5000,
};
const LISTA_RAJAT = {
  saadokset: 50,
  toimenpiteet: 10,
  tulkitut_saannot: 50,
  tulkitut_kohdat: 30,
  rakenne: 50,
  ominaisuudet: 20,
  tulevat_paivat: 20,
  menettelyt: 10,
  hyvaksytyt_saadokset: 20,
  muuttaisi: 30,
  muuttavat: 15,
  kumoavat: 5,
  voimaantulo: 10, vaiheet: 200, konsolidoidut_versiot: 200, osumat: 100, halytykset: 100, laitteet: 100, toimijat: 100, tuomiot: 50, ehdotukset: 50 };
const URL_AVAIN = /(^|_)(url|linkki|linkki_verkossa|haku_verkossa)$/;

const onTavallinenOlio = (x) => x !== null && typeof x === "object" && Object.getPrototypeOf(x) === Object.prototype;
const sallii = (s, t) => s?.type === t || (Array.isArray(s?.anyOf) && s.anyOf.some((a) => a.type === t));

/** Valitsee skeeman haaran arvon mukaan (oneOf: virhe tai tulos, jonka pakolliset kentät arvolla on; anyOf: arvon tyyppi). */
function haara(s, v) {
  if (!s) return s;
  if (Array.isArray(s.oneOf)) {
    const o = onTavallinenOlio(v);
    if (o && "virhe" in v) return s.oneOf.find((a) => a.properties?.virhe) ?? s.oneOf.at(-1);
    const tulokset = s.oneOf.filter((a) => !a.properties?.virhe);
    return (o && tulokset.find((a) => (a.required ?? []).every((k) => k in v))) || tulokset[0];
  }
  if (Array.isArray(s.anyOf)) {
    const laji = Array.isArray(v) ? "array" : typeof v === "number" ? ["integer", "number"] : typeof v === "string" ? "string" : typeof v === "boolean" ? "boolean" : "object";
    const lajit = [].concat(laji);
    return s.anyOf.find((a) => lajit.includes(a.type)) ?? s.anyOf.find((a) => a.type !== "null") ?? s.anyOf[0];
  }
  return s;
}

function raja(avain, v) {
  const max = AVAIN_RAJAT[avain] ?? (URL_AVAIN.test(String(avain)) ? 2000 : MAX_KENTTA);
  return v.length > max ? `${v.slice(0, max)}…` : v;
}

export function sovita(v, skeema, avain = "") {
  if (v === undefined || v === null) return v === undefined ? null : v;
  const nullable = sallii(skeema, "null");
  const s = haara(skeema, v);
  // Skeema ei salli taulukkoa tai oliota (esim. lähde antoi skalaarin tilalle rakenteen): merkkijonoksi tai null.
  if (s && (s.type || s.anyOf) && ((Array.isArray(v) && s.type !== "array") || (onTavallinenOlio(v) && s.type !== "object"))) {
    if (s.type === "string") return raja(avain, JSON.stringify(v) ?? "");
    return nullable ? null : s.type === "boolean" ? false : s.type === "integer" || s.type === "number" ? 0 : null;
  }
  if (Array.isArray(v)) return v.slice(0, LISTA_RAJAT[avain] ?? MAX_LISTA).map((x) => sovita(x, s?.items, avain));
  if (onTavallinenOlio(v)) {
    const o = {};
    for (const [k, x] of Object.entries(v)) o[k] = sovita(x, s?.properties?.[k], k);
    return o;
  }
  const luku = s?.type === "integer" || s?.type === "number";
  if (typeof v === "string") {
    if (luku) {
      const n = v.trim() === "" ? NaN : Number(v);
      return Number.isFinite(n) ? (s.type === "integer" ? Math.trunc(n) : n) : nullable ? null : 0;
    }
    return v.trim() === "" && nullable ? null : raja(avain, v);
  }
  if (typeof v === "number" || typeof v === "boolean") {
    if (s?.type === "string") return raja(avain, String(v));
    if (luku && typeof v === "number") return Number.isFinite(v) ? (s.type === "integer" ? Math.trunc(v) : v) : nullable ? null : 0;
  }
  return v;
}

// ---------- Kokonaisbudjetti ----------

export const BUDJETTI = 60_000;
const SUOJATTU = "teksti"; // artiklan, liitteen tai tuomion kohtien teksti saa pysyä 50 000 merkin rajassa

function kerays(x, avain, ylempi, ulos) {
  if (typeof x === "string") ulos.push({ laji: "s", ylempi, avain, koko: x.length, suojattu: avain === SUOJATTU });
  else if (Array.isArray(x)) {
    ulos.push({ laji: "a", ylempi, avain, koko: JSON.stringify(x).length, n: x.length });
    x.forEach((y, i) => kerays(y, i, x, ulos));
  } else if (x && typeof x === "object") for (const [k, y] of Object.entries(x)) kerays(y, k, x, ulos);
}

/** Lyhentää pisimpiä kenttiä ja listoja, kunnes tulos mahtuu budjettiin (lähde, virhe ja lyhyet kentät säilyvät). */
export function mahduta(d, budjetti = BUDJETTI) {
  for (let i = 0; i < 400 && JSON.stringify(d).length > budjetti; i++) {
    const ehdokkaat = [];
    kerays(d, null, null, ehdokkaat);
    const sopivat = ehdokkaat.filter((e) => e.ylempi && ((e.laji === "s" && e.koko > 100) || (e.laji === "a" && e.n > 1)));
    const vapaat = sopivat.filter((e) => !e.suojattu);
    const e = (vapaat.length ? vapaat : sopivat).sort((a, b) => b.koko - a.koko)[0];
    if (!e) break;
    if (e.laji === "a") e.ylempi[e.avain] = e.ylempi[e.avain].slice(0, Math.ceil(e.n / 2));
    else {
      const arvo = e.ylempi[e.avain];
      e.ylempi[e.avain] = `${arvo.replace(/…$/, "").slice(0, Math.max(100, Math.floor(arvo.length / 2)))}…`;
    }
  }
  return d;
}
