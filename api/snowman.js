import sharp from "sharp";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const root = new URL("../assets/snowman/", import.meta.url);
export const choices = Object.freeze({
  colour: ["white", "pink", "blue", "green", "purple"],
  hat: ["none", "cowboy", "cap", "santa", "lady", "crown"],
  scarf: ["none", "black", "blue", "green", "pink", "yellow"],
  eyes: ["none", "blue", "brow", "brown", "green", "red"],
  mouth: ["none", "kiss", "pearls", "rocks", "tongue", "zipper"],
  buttons: ["none", "black", "blue", "green", "pink", "red"],
  nose: ["none", "carrot"]
});
const prefixes = {hat:"hat", scarf:"scarf", eyes:"eye", mouth:"mouth", buttons:"buttons"};
const files = new Map();
function asset(name) {
  if (!files.has(name)) {
    const pending = readFile(fileURLToPath(new URL(name, root)));
    files.set(name, pending);
    pending.catch(() => files.delete(name));
  }
  return files.get(name);
}
function choice(query, key, fallback) {
  const value = query[key] ?? fallback;
  if (typeof value !== "string" || !choices[key].includes(value)) {
    throw new Error("Invalid " + key + ". Choose: " + choices[key].join(", "));
  }
  return value;
}
export function stageForHeight(height) {
  if (height === 0) return 0;
  if (height <= 20) return 1;
  if (height <= 50) return 2;
  if (height <= 200) return 3;
  if (height <= 600) return 4;
  if (height <= 1000) return 5;
  return 6;
}
export async function renderSnowman(query = {}) {
  const raw = query.height ?? "0";
  if (typeof raw !== "string" || !/^\d{1,12}$/.test(raw)) throw new Error("Invalid height.");
  const height = Number(raw);
  const stage = stageForHeight(height);
  let base;
  const layers = [];
  if (stage === 0) {
    base = await asset("background.png");
  } else if (stage < 6) {
    const gender = query.gender ?? "neutral";
    if (!["male", "female", "neutral"].includes(gender)) throw new Error("Invalid gender.");
    // A member without either role sees the courtyard, with their height in the embed.
    base = await asset(gender === "neutral" ? "background.png" : gender + "-stage-" + stage + ".png");
  } else {
    base = await asset("snowman " + choice(query, "colour", "white") + ".png");
    // All uploads have a matching full-size canvas: never trim or reposition them.
    for (const key of ["buttons", "scarf", "eyes", "mouth", "nose", "hat"]) {
      const value = choice(query, key, "none");
      if (value !== "none") {
        const name = key === "nose" ? "carrot.png" : prefixes[key] + " " + value + ".png";
        layers.push({input: await asset(name), left: 0, top: 0});
      }
    }
  }
  return sharp(base).composite(layers).webp({quality: 92}).toBuffer();
}
export default async function handler(req, res) {
  if (req.method && !["GET", "HEAD"].includes(req.method)) {
    res.setHeader("Allow", "GET, HEAD");
    return res.status(405).json({error: "Use GET."});
  }
  try {
    const buffer = await renderSnowman(req.query);
    res.setHeader("Content-Type", "image/webp");
    res.setHeader("Cache-Control", "public, max-age=3600, s-maxage=86400");
    return res.status(200).send(req.method === "HEAD" ? undefined : buffer);
  } catch (error) {
    const badRequest = error.message.startsWith("Invalid ");
    res.setHeader("Cache-Control", "no-store");
    return res.status(badRequest ? 400 : 500).json({
      error: badRequest ? error.message : "Could not load snowman artwork. Check the deployed asset files."
    });
  }
}
