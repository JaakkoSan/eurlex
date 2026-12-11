// Runkosiirron testit (ei verkkoa): rungon kopion eheys sekä salainen polku, Origin, protokolla ja käyttöraja
// samoin kuin ennen runkoa. Ajo: node test/runko.mjs
import { readFileSync } from "node:fs";
import worker, { ASETUKSET, SERVER_INFO } from "../src/index.js";
import { luoPalvelin, tarkistaKopio } from "../src/mcp-runko.js";
import pkg from "../package.json" with { type: "json" };

function check(cond, label) {
  console.log(`${cond ? "OK  " : "FAIL"} ${label}`);
  if (!cond) process.exitCode = 1;
}

const kopio = await tarkistaKopio(readFileSync(new URL("../src/mcp-runko.js", import.meta.url), "utf8"));
check(kopio.ok, `runkokopio ehjä (versio ${kopio.versio})`);
check(SERVER_INFO.version === pkg.version, "palvelimen versio luetaan package.jsonista");

let id = 0;
const viesti = (method, params) => JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params });
const pyynto = (polku, { method = "POST", body, headers = {} } = {}) =>
  new Request(`https://example.test${polku}`, {
    method,
    headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream", ...headers },
    body: method === "POST" ? (body ?? viesti("initialize", { protocolVersion: "2025-06-18" })) : undefined,
  });

// Julkinen /mcp ja juuri.
{
  const r = await worker.fetch(pyynto("/mcp"), {});
  const j = await r.json();
  check(r.status === 200 && j.result?.serverInfo?.name === SERVER_INFO.name, "julkinen /mcp vastaa initializeen");
  check(j.result?.protocolVersion === "2025-06-18", "vanha protokolla neuvotellaan ennallaan");
  const j2 = await (await worker.fetch(pyynto("/mcp", { body: viesti("initialize", { protocolVersion: "2025-11-25" }) }), {})).json();
  check(j2.result?.protocolVersion === "2025-11-25", "runko neuvottelee myös 2025-11-25:n");
  check((await worker.fetch(pyynto("/mcp", { method: "GET" }), {})).status === 405, "GET /mcp: 405");
  check((await worker.fetch(pyynto("/mcp", { method: "DELETE" }), {})).status === 405, "DELETE /mcp: 405");
  const juuri = await worker.fetch(new Request("https://example.test/"), {});
  check(juuri.status === 200 && (await juuri.text()).includes("Ei julkista sisältöä"), "juuri: ei julkista sisältöä");
  const robots = await worker.fetch(new Request("https://example.test/robots.txt"), {});
  check((await robots.text()).includes("Disallow: /"), "robots.txt kieltää kaiken");
  check((await worker.fetch(pyynto("/muu"), {})).status === 404, "tuntematon polku: 404");
  const ping = await (await worker.fetch(pyynto("/mcp", { body: viesti("ping") }), {})).json();
  check(!!ping.result && !ping.error, "ping");
  const mm = await (await worker.fetch(pyynto("/mcp", { body: viesti("eiole/metodi") }), {})).json();
  check(mm.error?.code === -32601, "tuntematon metodi: -32601");
  const tl = await (await worker.fetch(pyynto("/mcp", { body: viesti("tools/list") }), {})).json();
  check(tl.result?.tools?.length === ASETUKSET.tools.length, `tools/list antaa kaikki ${ASETUKSET.tools.length} työkalua`);
}

// Salainen polku: kun MCP_PATH_SECRET on asetettu, vain /mcp/<salaisuus> vastaa.
{
  const env = { MCP_PATH_SECRET: "testisalaisuus-123456" };
  check((await worker.fetch(pyynto("/mcp"), env)).status === 404, "salainen polku käytössä: /mcp antaa 404");
  const r = await worker.fetch(pyynto(`/mcp/${env.MCP_PATH_SECRET}`), env);
  check(r.status === 200 && (await r.json()).result?.serverInfo?.name === SERVER_INFO.name, "salainen polku vastaa");
  check((await worker.fetch(pyynto("/mcp/vaara-salaisuus-123"), env)).status === 404, "väärä salaisuus: 404");
}

// Origin: vieras Origin torjutaan, claude.ai ja Originiton pyyntö kelpaavat.
{
  check((await worker.fetch(pyynto("/mcp", { headers: { Origin: "https://vieras.example" } }), {})).status === 403, "vieras Origin: 403");
  check((await worker.fetch(pyynto("/mcp", { headers: { Origin: "https://claude.ai" } }), {})).status === 200, "claude.ai Origin: 200");
}

// Käyttöraja: täysi SESSION_LIMITER tai IP_LIMITER estää työkalukutsun, mutta ei muita metodeja.
{
  const taysi = { limit: async () => ({ success: false }) };
  const kutsu = (env) => worker.fetch(pyynto("/mcp", { body: viesti("tools/call", { name: ASETUKSET.tools[0].name, arguments: {} }), headers: { "Mcp-Session-Id": "s1" } }), env);
  for (const [nimi, env] of [["IP_LIMITER", { IP_LIMITER: taysi }], ["SESSION_LIMITER", { SESSION_LIMITER: taysi }]]) {
    const j = await (await kutsu(env)).json();
    const teksti = JSON.stringify(j);
    check((j.result?.isError === true || !!j.error) && /minuutti|raja|Liian/i.test(teksti), `${nimi} täynnä: työkalukutsu estetty (${teksti.slice(0, 90)}...)`);
  }
  const lista = await (await worker.fetch(pyynto("/mcp", { body: viesti("tools/list"), headers: { "Mcp-Session-Id": "s1" } }), { IP_LIMITER: taysi })).json();
  check(Array.isArray(lista.result?.tools), "käyttöraja ei estä tools/list-kutsua");
}

// Testitila (tarkistaTulokset): ei rungon yhteensopivuusvaroituksia.
{
  const varoitukset = [];
  luoPalvelin({ ...ASETUKSET, tarkistaTulokset: true, varoita: (v) => varoitukset.push(v) });
  check(varoitukset.length === 0, `rungon testitila ilman varoituksia${varoitukset.length ? ": " + varoitukset.join(" | ").slice(0, 300) : ""}`);
}
