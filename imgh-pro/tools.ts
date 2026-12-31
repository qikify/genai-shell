import { MODELS, START, type Quality } from "./models";

export interface Given {
  type: string;
  content: unknown;
}

export type Inputs = Record<string, Given>;

export interface Step {
  model: string;
  inputs: Inputs;
  credits: number;
  // What it does, for the name of the template that holds it.
  said: string;
}

export const text = (content: string): Given => ({ type: "string", content });
export const photos = (content: string[]): Given => ({ type: "image", content });
const whole = (content: number): Given => ({ type: "integer", content });
const amount = (content: number): Given => ({ type: "number", content });
const yes: Given = { type: "boolean", content: true };

export const given = (inputs: Record<string, string>): Inputs =>
  Object.fromEntries(Object.entries(inputs).map(([name, value]): [string, Given] => [name, text(value)]));

const edit = (said: string, credits: number, inputs: Inputs): Step => ({
  model: "imagenhub/image-edits",
  inputs,
  credits,
  said,
});

const cutOut: Step = {
  model: "imagenhub/remove-background",
  inputs: {},
  credits: 2,
  said: "clear background",
};

const sharpen: Step = { model: "imagenhub/upscaler", inputs: {}, credits: 5, said: "4 times larger" };

const center = (margin: number) =>
  edit(margin > 0 ? `margin ${margin}` : "cut out", 2, {
    action: text("alignment"),
    center: yes,
    remove_background: yes,
    padding: amount(margin),
  });

const resize = (width: number, height: number) =>
  edit(`${width} x ${height}`, 0, { action: text("resize"), width: whole(width), height: whole(height) });

const fill = (color: string) =>
  edit(`background ${color.slice(1).toUpperCase()}`, 2, {
    action: text("change_background"),
    background_color: text(color),
  });

const shadow = edit("soft shadow", 2, {
  action: text("add_shadow"),
  output_mode: text("composite"),
  intensity: amount(50),
});

const PAINTER = MODELS.find((entry) => entry.id === "nano-banana-3") ?? MODELS[0];

// The one step that draws a new picture. Everything else keeps the product's own pixels.
export function draw(ratio: string, quality: Quality = "medium"): Step {
  const choices = { ...START, resolution: "2K" as const, quality };
  return {
    model: PAINTER.edit.name,
    inputs: { ...given(PAINTER.edit.inputs(choices)), aspect_ratio: text(ratio) },
    credits: PAINTER.edit.credits(choices),
    said: `${PAINTER.label} 2K ${ratio.replace(":", " by ")} ${quality}`,
  };
}

const RATIOS = ["1:1", "4:5", "3:4", "2:3", "9:16", "5:4", "4:3", "3:2", "16:9"];

export function nearestRatio(wide?: number, tall?: number): string {
  if (!wide || !tall) return RATIOS[0];
  const off = (ratio: string) => {
    const [across, down] = ratio.split(":").map(Number);
    return Math.abs(Math.log((wide / tall) * (down / across)));
  };
  return RATIOS.reduce((best, ratio) => (off(ratio) < off(best) ? ratio : best));
}

export type Back = "smart" | "white" | "shadow" | "color" | "clear";
export type Size = "same" | "square" | "portrait" | "landscape";

export interface Finish {
  back: Back;
  color: string;
  size: Size;
  margin: number;
}

export const BACKS: { value: Back; label: string; note: string }[] = [
  {
    value: "smart",
    label: "White",
    note: "With a soft shadow under products that stand, such as bags, shoes and mugs",
  },
  { value: "white", label: "Plain white", note: "No shadow, for marketplaces" },
  { value: "shadow", label: "White with a soft shadow", note: "Under every product" },
  { value: "color", label: "My color", note: "The same color behind every product" },
  { value: "clear", label: "Clear", note: "Only the product, see-through behind" },
];

export const SIZES: Record<
  Exclude<Size, "same">,
  { label: string; width: number; height: number; ratio: string }
> = {
  square: { label: "Square, 2048 x 2048", width: 2048, height: 2048, ratio: "1:1" },
  portrait: { label: "Portrait, 1638 x 2048", width: 1638, height: 2048, ratio: "4:5" },
  landscape: { label: "Landscape, 2048 x 1536", width: 2048, height: 1536, ratio: "4:3" },
};

export const isColor = (value: unknown): value is string =>
  typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);

const STANDING =
  /\b(backpack|bag|basket|bench|boot|bottle|bowl|camera|candle|chair|clock|clog|couch|cup|duffel|duffle|figurine|flask|glass|handbag|heel|helmet|jar|kettle|lamp|lantern|loafer|lotion|luggage|mug|pan|perfume|planter|pot|purse|rucksack|sandal|serum|shampoo|shoe|sneaker|sofa|speaker|statue|stool|suitcase|table|teapot|tote|toy|trainer|tumbler|vase)(e?s)?\b/i;
const LYING =
  /\b(blanket|cardigan|coat|dress|hoodie|jacket|jeans|jumper|leggings|pants|pillow|poster|rug|scarf|shirt|shorts|skirt|sock|sticker|sweater|sweatshirt|tee|towel|trousers)(e?s)?\b/i;

// A shadow under a shirt looks like a mistake, so only what surely stands gets one.
export const standsUp = (title: string, type: string) =>
  STANDING.test(`${type} ${title}`) && !LYING.test(`${type} ${title}`);

function behind({ back, color }: Finish, stands: boolean): Step[] {
  if (back === "clear") return [];
  if (back === "color") return [fill(color)];
  return back === "shadow" || (back === "smart" && stands) ? [shadow] : [fill("#FFFFFF")];
}

export function finishSteps(finish: Finish, stands = false): Step[] {
  const last = behind(finish, stands);
  if (finish.size === "same") return last.length === 0 || last[0] === shadow ? [cutOut, ...last] : last;
  const { width, height } = SIZES[finish.size];
  return [center(0), resize(width, height), center(finish.margin), ...last];
}

// After a picture that was just drawn as a large square, the first two steps have nothing left to do.
export const tidySteps = (finish: Finish, stands = false): Step[] =>
  finishSteps(finish, stands).slice(finish.size === "square" ? 2 : 0);

export const sharpenSteps = (): Step[] => [sharpen];

export const priceOfSteps = (steps: Step[]) => steps.reduce((sum, step) => sum + step.credits, 0);

export function readFinish(raw: any): Finish {
  const margin = Number(raw?.margin ?? 8);
  return {
    back: BACKS.find((entry) => entry.value === raw?.back)?.value ?? "white",
    color: isColor(raw?.color) ? raw.color : "#FFFFFF",
    size: Object.hasOwn(SIZES, raw?.size) ? raw.size : "same",
    margin: margin >= 0 && margin <= 40 ? margin : 8,
  };
}

export type Fix = "white" | "clear" | "color" | "sharpen";

// Single steps from the first version. The page no longer offers them, but earlier runs can be used again.
export const FIXES: Record<Fix, { name: string; step: (color: string) => Step }> = {
  white: { name: "White background", step: () => fill("#FFFFFF") },
  color: { name: "One color behind", step: fill },
  clear: { name: "Clear background", step: () => cutOut },
  sharpen: { name: "Bigger and sharper", step: () => sharpen },
};
