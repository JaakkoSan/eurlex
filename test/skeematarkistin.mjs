// Pieni skeematarkistin testeille: type, properties, required, items, anyOf, oneOf ja enum. Palauttaa virheiden luettelon.

export function tarkista(skeema, arvo, polku = "$") {
  const virheet = [];
  const tyyppiOn = (t) =>
    t === "null" ? arvo === null
      : t === "array" ? Array.isArray(arvo)
        : t === "object" ? arvo !== null && typeof arvo === "object" && !Array.isArray(arvo)
          : t === "integer" ? Number.isInteger(arvo)
            : typeof arvo === t;
  if (skeema.anyOf) {
    if (!skeema.anyOf.some((a) => tarkista(a, arvo, polku).length === 0)) virheet.push(`${polku}: ei anyOf-haaraa`);
    return virheet;
  }
  if (skeema.oneOf) {
    const hyvat = skeema.oneOf.filter((a) => tarkista(a, arvo, polku).length === 0).length;
    if (hyvat !== 1) virheet.push(`${polku}: ei oneOf-haaraa`);
    return virheet;
  }
  if (skeema.type && !tyyppiOn(skeema.type)) return [`${polku}: tyyppi ${skeema.type}, arvo ${JSON.stringify(arvo)?.slice(0, 60)}`];
  if (skeema.enum && !skeema.enum.includes(arvo)) virheet.push(`${polku}: ei enum-arvo`);
  if (skeema.type === "object") {
    for (const k of skeema.required ?? []) if (!(k in arvo)) virheet.push(`${polku}.${k}: puuttuu`);
    for (const [k, s] of Object.entries(skeema.properties ?? {})) if (k in arvo) virheet.push(...tarkista(s, arvo[k], `${polku}.${k}`));
  }
  if (skeema.type === "array" && skeema.items) arvo.forEach((x, i) => virheet.push(...tarkista(skeema.items, x, `${polku}[${i}]`)));
  return virheet;
}
