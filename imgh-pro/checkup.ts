import { signal } from "@preact/signals";
import type { Good } from "./goods";
import { look, suggestSize } from "./look";
import { pause, sized } from "./parts";
import { heavyFrom, isLight, isSmall, SIZES, type Size } from "./tools";

// A free look at photos, in the browser. It finds what is wrong before anyone has to say it, and it tells each
// recipe what kind of photo it gets.

type Shape = Exclude<Size, "same">;

export interface Looked {
  wide: number;
  tall: number;
  // How much of the edge has one color. A plain background is one color all around.
  plain: number;
  small: boolean;
  light: boolean;
  shape: Shape;
}

const FIRST = 36;
const AT_ONCE = 6;
const TRIES = 3;
const SIDE = 32;
const EDGE = 2;
const WIDTH = 800;

// Null for a photo that cannot be read, and nothing yet for one that is on its way.
const seen = signal<Record<string, Looked | null>>({});
const asked = new Set<string>();

export const seenOf = (url: string): Looked | null | undefined => seen.value[url];

// Below this there may be a table, a shelf or a room behind the product.
export const isBusy = ({ plain }: Looked) => plain <= 0.7;

const median = (values: number[]) => values.sort((a, b) => a - b)[values.length >> 1];

// Not known to be plain, and no reason to say that it is busy.
const UNSURE = 0.6;

function plainOf(image: any): number {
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
  if (edge.filter((dot) => dot[3] < 128).length > edge.length / 2) return 1;
  const middle = [0, 1, 2].map((part) => median(edge.map((dot) => dot[part])));
  const close = edge.filter((dot) => middle.every((value, part) => Math.abs(dot[part] - value) < 26));
  return close.length / edge.length;
}

async function load(url: string): Promise<any> {
  const image = new (globalThis as any).Image();
  image.crossOrigin = "anonymous";
  image.src = url;
  await image.decode();
  return image;
}

// The page has a copy of up to 800 pixels. Whether the photo itself is large, one thin line of it tells:
// Shopify makes the line this wide only when the photo is.
async function lookLight(url: string, wide: number, tall: number): Promise<boolean> {
  const copied = wide === WIDTH && sized(url, WIDTH) !== url;
  if (!copied || !isLight(wide, tall)) return isLight(wide, tall);
  const from = heavyFrom(wide, tall);
  const line = await load(`${sized(url, from)}&height=1&crop=center`);
  return line.naturalWidth < from;
}

async function lookAt(url: string): Promise<Looked> {
  // Shopify never enlarges a photo, so one that comes back smaller than asked is small itself.
  const image = await load(sized(url, WIDTH));
  const { naturalWidth: wide, naturalHeight: tall } = image;
  const ratio = wide / tall;
  let plain = UNSURE;
  try {
    plain = plainOf(image);
  } catch {
    // The browser may keep the colors of a photo to itself. The size is still known.
  }
  return {
    wide,
    tall,
    plain,
    // A tall photo of this width is larger than it looks.
    small: wide < WIDTH && isSmall(wide, tall),
    // Without an answer, the higher price is the one to say.
    light: await lookLight(url, wide, tall).catch(() => false),
    shape: ratio > 1.08 ? "landscape" : ratio < 0.93 ? "portrait" : "square",
  };
}

async function lookAgain(url: string): Promise<Looked | null> {
  for (let tries = 1; tries <= TRIES; tries++) {
    try {
      return await lookAt(url);
    } catch {
      // A fresh upload can take a moment to show.
      if (tries < TRIES) await pause(700 * tries);
    }
  }
  return null;
}

export async function lookAtAll(urls: string[]): Promise<void> {
  const line = [...new Set(urls)].filter((url) => url && !asked.has(url));
  line.forEach((url) => asked.add(url));
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let url = line.shift(); url; url = line.shift()) {
        const found = await lookAgain(url);
        seen.value = { ...seen.value, [url]: found };
      }
    }),
  );
}

const withPhoto = (goods: Good[]) => goods.filter((good) => good.photos.length > 0);

export async function lookOver(goods: Good[]): Promise<void> {
  const first = withPhoto(goods).slice(0, FIRST);
  await lookAtAll(first.map((good) => good.photos[0]));
  const shapes = first.flatMap((good) => seenOf(good.photos[0])?.shape ?? []);
  const usual = (Object.keys(SIZES) as Shape[]).find(
    (shape) => shapes.filter((entry) => entry === shape).length > shapes.length * 0.6,
  );
  if (usual) suggestSize(usual);
}

export interface Found {
  busy: Good[];
  small: Good[];
  odd: Good[];
  single: Good[];
  // Every product whose main photo has one or more of the first three.
  any: Good[];
}

export function lookFor(goods: Good[]): Found {
  const shown = withPhoto(goods);
  const { size } = look.value;
  const that = (test: (photo: Looked) => boolean) =>
    shown.filter((good) => {
      const photo = seenOf(good.photos[0]);
      return photo ? test(photo) : false;
    });
  const busy = that(({ plain }) => plain < 0.5);
  const small = that((photo) => photo.small);
  const odd = size === "same" ? [] : that(({ shape }) => shape !== size);
  return {
    busy,
    small,
    odd,
    single: shown.filter((good) => good.photos.length === 1),
    any: shown.filter((good) => [busy, small, odd].some((group) => group.includes(good))),
  };
}

// Why these photos could look better, in a few words.
export function sayWhy({ busy, small, odd }: Found): string {
  return [
    busy.length > 0 && `${busy.length} with a busy background`,
    small.length > 0 && `${small.length} too small`,
    odd.length > 0 && `${odd.length} in another shape`,
  ]
    .filter(Boolean)
    .join(", ");
}
