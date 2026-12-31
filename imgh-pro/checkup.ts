import { signal } from "@preact/signals";
import type { Good } from "./goods";
import { many, sized } from "./parts";
import type { Problem } from "./problems";

// A free look at the store's own main photos, in the browser. It finds what is wrong before anyone has to say it.

export interface Finding {
  problem: Problem;
  said: string;
  goods: Good[];
}

interface Seen {
  back: "plain" | "busy" | "";
  shape: "square" | "portrait" | "landscape";
  small: boolean;
}

const LOOKED_AT = 36;
const AT_ONCE = 6;
const SIDE = 32;
const EDGE = 2;
const SMALL = 800;

const seen = signal<Record<string, Seen>>({});
const asked = new Set<string>();

const median = (values: number[]) => values.sort((a, b) => a - b)[values.length >> 1];

// Only the edge counts: a plain background is nearly one color all around.
function backOf(image: any): Seen["back"] {
  const canvas = (globalThis as any).document.createElement("canvas");
  canvas.width = SIDE;
  canvas.height = SIDE;
  const pen = canvas.getContext("2d");
  pen.drawImage(image, 0, 0, SIDE, SIDE);
  const { data } = pen.getImageData(0, 0, SIDE, SIDE);
  const edge: number[][] = [];
  for (let i = 0; i < SIDE * SIDE; i++) {
    const x = i % SIDE;
    const y = Math.floor(i / SIDE);
    if (Math.min(x, y, SIDE - 1 - x, SIDE - 1 - y) < EDGE) edge.push([...data.slice(i * 4, i * 4 + 4)]);
  }
  if (edge.filter((dot) => dot[3] < 128).length > edge.length / 2) return "plain";
  const middle = [0, 1, 2].map((part) => median(edge.map((dot) => dot[part])));
  const close = edge.filter((dot) => middle.every((value, part) => Math.abs(dot[part] - value) < 26));
  const share = close.length / edge.length;
  return share > 0.7 ? "plain" : share < 0.5 ? "busy" : "";
}

async function lookAt(url: string): Promise<Seen> {
  const image = new (globalThis as any).Image();
  image.crossOrigin = "anonymous";
  // Shopify never enlarges a photo, so one that comes back smaller than asked is small itself.
  image.src = sized(url, SMALL);
  await image.decode();
  const { naturalWidth: wide, naturalHeight: tall } = image;
  const ratio = wide / tall;
  return {
    back: backOf(image),
    shape: ratio > 1.08 ? "landscape" : ratio < 0.93 ? "portrait" : "square",
    small: Math.max(wide, tall) < SMALL,
  };
}

export async function lookOver(goods: Good[]): Promise<void> {
  const line = goods
    .flatMap((good) => good.photos.slice(0, 1))
    .slice(0, LOOKED_AT)
    .filter((url) => !asked.has(url));
  line.forEach((url) => asked.add(url));
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let url = line.shift(); url; url = line.shift()) {
        try {
          const found = await lookAt(url);
          seen.value = { ...seen.value, [url]: found };
        } catch {
          // One photo that cannot be read is no reason to stop.
        }
      }
    }),
  );
}

export function findings(goods: Good[]): Finding[] {
  const shown = goods.filter((good) => good.photos.length > 0);
  const look = (good: Good) => seen.value[good.photos[0]];
  const busy = shown.filter((good) => look(good)?.back === "busy");
  const small = shown.filter((good) => look(good)?.small);
  const single = shown.filter((good) => good.photos.length === 1);
  const shapes = new Set(shown.flatMap((good) => look(good)?.shape ?? []));
  const said = (found: Good[], what: string, one: string, more: string) =>
    `${many(found.length, what)} ${found.length === 1 ? one : more}`;
  const all: Finding[] = [
    {
      problem: "background",
      said: said(busy, "main photo", "has a busy background", "have a busy background"),
      goods: busy,
    },
    {
      problem: "small",
      said: said(small, "main photo", "is small and may look blurry", "are small and may look blurry"),
      goods: small,
    },
    {
      problem: "match",
      said: `Your main photos have ${shapes.size} different shapes`,
      goods: shapes.size > 1 ? shown : [],
    },
    {
      problem: "more",
      said: said(single, "product", "has only one photo", "have only one photo"),
      goods: single,
    },
  ];
  return all.filter((finding) => finding.goods.length > 0);
}
