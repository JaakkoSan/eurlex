// Offline-tarkistus (ei verkkoa): palvelin vastaa initialize- ja tools/list-kutsuihin ja jokaisella työkalulla on
// nimi, kuvaus ja syöteskeema. Live-savutesti on erillinen: node test/smoke.mjs (työnkulku live-savu).
import worker from "../src/index.js";

let id = 0;
async function rpc(method, params) {
  const res = await worker.fetch(new Request("https://example.test/mcp", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params }),
  }), {});
  return res.json();
}
function check(cond, label) {
  console.log(`${cond ? "OK  " : "FAIL"} ${label}`);
  if (!cond) process.exitCode = 1;
}

const init = await rpc("initialize", { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "offline", version: "1" } });
check(!!init.result?.serverInfo?.name, "initialize antaa palvelimen nimen");
const list = await rpc("tools/list", {});
const tools = list.result?.tools ?? [];
check(tools.length > 0, `tools/list antaa työkaluja (${tools.length})`);
check(new Set(tools.map((t) => t.name)).size === tools.length, "työkalujen nimet ovat yksilöllisiä");
for (const t of tools) {
  check(!!t.name && !!t.description && t.inputSchema?.type === "object", `työkalu ${t.name}: nimi, kuvaus ja syöteskeema`);
  check(t.outputSchema?.type === "object", `työkalu ${t.name}: tulosskeema (outputSchema)`);
}
// Rakenteinen tulos (korvikevastauksilla): ks. test/rakenne.mjs
await import("./rakenne.mjs");
