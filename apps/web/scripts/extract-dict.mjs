// One-off: pulls the DICT objects out of design/screens/*.dc.html into messages/design.{locale}.json
import fs from "node:fs";
import path from "node:path";

const dir = path.resolve("../../design/screens");
const out = { kk: {}, ru: {}, en: {} };
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".dc.html"))) {
  const html = fs.readFileSync(path.join(dir, f), "utf8");
  const start = html.indexOf("const DICT = {");
  if (start < 0) { console.log("no DICT in", f); continue; }
  let i = html.indexOf("{", start), depth = 0, end = i;
  for (; end < html.length; end++) {
    const ch = html[end];
    if (ch === "'" || ch === '"' || ch === "`") { // skip strings
      const q = ch; end++;
      while (html[end] !== q) { if (html[end] === "\\") end++; end++; }
      continue;
    }
    if (ch === "{") depth++;
    if (ch === "}" && --depth === 0) break;
  }
  const dict = new Function("return " + html.slice(i, end + 1))();
  const ns = f.replace(".dc.html", "");
  for (const [k, v] of Object.entries(dict)) out[k === "kz" ? "kk" : k][ns] = v;
}
for (const l of Object.keys(out)) fs.writeFileSync(`messages/design.${l}.json`, JSON.stringify(out[l], null, 2) + "\n");
console.log(Object.keys(out.ru).join(", "));
