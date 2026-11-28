/**
 * Imports the 3D atlas: BodyParts3D models (GLB) with named parts, and the list of external
 * Sketchfab models.
 *
 * Usage:
 *   node scripts/import-models.mjs <dir-with-parts.json-and-tNN.glb> [medquiz-index.html]
 *
 * Output:
 *   public/models/index.json     list of models: title, part count, file size
 *   public/models/<id>.json      parts of one model: id, type, Latin / Ukrainian / English name
 *   public/models/<id>.glb       the model itself (copied as is)
 *   public/models/external.json  Sketchfab models grouped by system (only with the 2nd argument)
 *
 * Models: BodyParts3D, © The Database Center for Life Science, CC BY-SA 2.1 Japan.
 */
import { copyFileSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

const [srcDir, medquizHtml] = process.argv.slice(2);
if (!srcDir) {
  console.error("Usage: node scripts/import-models.mjs <models-dir> [medquiz-index.html]");
  process.exit(1);
}

/** Short titles; the numbers follow the anatomy course topics. */
const TITLES = {
  t01: ["Хребтовий стовп", "Vertebral column"],
  t02: ["Ребра і крижова кістка", "Ribs and sacrum"],
  t03: ["Кістки мозкового черепа", "Neurocranium bones"],
  t04: ["Клиноподібна і скронева кістки", "Sphenoid and temporal bones"],
  t05: ["Лицевий череп", "Facial skeleton"],
  t06: ["Очна ямка і носова порожнина", "Orbit and nasal cavity"],
  t07: ["Череп у цілому", "Whole skull"],
  t08: ["Кістки верхньої кінцівки", "Upper limb bones"],
  t09: ["Кістки нижньої кінцівки", "Lower limb bones"],
  t10: ["З'єднання тулуба і черепа", "Joints of the trunk and skull"],
  t11: ["З'єднання верхньої кінцівки", "Upper limb joints"],
  t12: ["З'єднання нижньої кінцівки", "Lower limb joints"],
  t13: ["М'язи спини", "Back muscles"],
  t14: ["М'язи грудей і живота", "Chest and abdominal muscles"],
  t15: ["М'язи голови", "Head muscles"],
  t16: ["М'язи шиї", "Neck muscles"],
  t17: ["М'язи верхньої кінцівки", "Upper limb muscles"],
  t18: ["М'язи кисті", "Hand muscles"],
  t19: ["М'язи нижньої кінцівки", "Lower limb muscles"],
  t20: ["М'язи стопи", "Foot muscles"],
};

const outDir = path.join(import.meta.dirname, "..", "public", "models");
mkdirSync(outDir, { recursive: true });

const parts = JSON.parse(readFileSync(path.join(srcDir, "parts.json"), "utf8"));
const models = [];
for (const id of Object.keys(parts).sort()) {
  if (!/^t\d\d$/.test(id)) throw new Error(`Unexpected model id: ${id}`);
  const title = TITLES[id];
  if (!title) throw new Error(`No title for model ${id}`);
  const glb = path.join(srcDir, `${id}.glb`);
  const list = parts[id].map(([partId, type, names]) => {
    if (!/^[\w-]+$/.test(partId)) throw new Error(`Unsafe part id in ${id}: ${partId}`);
    return { id: partId, type, la: names.la, uk: names.uk, en: names.en };
  });
  copyFileSync(glb, path.join(outDir, `${id}.glb`));
  writeFileSync(path.join(outDir, `${id}.json`), JSON.stringify({ id, parts: list }));
  models.push({
    id,
    title: { uk: title[0], en: title[1] },
    parts: list.length,
    types: [...new Set(list.map((p) => p.type))],
    bytes: statSync(glb).size,
  });
}
writeFileSync(path.join(outDir, "index.json"), JSON.stringify({ models }));
console.log(`${models.length} models → ${outDir}`);

if (medquizHtml) {
  const PREFIX = "const ATLAS = ";
  const line = readFileSync(medquizHtml, "utf8")
    .split("\n")
    .find((l) => l.startsWith(PREFIX));
  if (!line) throw new Error(`No "${PREFIX}" line in ${medquizHtml}`);
  const atlas = JSON.parse(line.slice(PREFIX.length).trim().replace(/;$/, ""));
  const groups = [];
  for (const [name, items, tr] of atlas) {
    const list = items
      .filter(([, src]) => /^sf:[0-9a-f]{32}$/.test(src))
      .map(([title, src, itemTr]) => ({
        id: src.slice(3),
        title: { uk: title, en: itemTr?.en ?? title },
      }));
    if (list.length > 0) groups.push({ title: { uk: name, en: tr?.en ?? name }, items: list });
  }
  writeFileSync(path.join(outDir, "external.json"), JSON.stringify({ groups }));
  console.log(`${groups.reduce((n, g) => n + g.items.length, 0)} external models`);
}
