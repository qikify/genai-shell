import { MODELS, START, type Quality, type Shape } from "./models";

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
  // The step whose picture it works on, when that is not the one right before it.
  on?: number;
  // The step whose picture goes behind it.
  behind?: number;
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

const cutOut = (light = false): Step => ({
  model: "imagenhub/remove-background",
  inputs: {},
  credits: light ? 1 : 2,
  said: "clear background",
});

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

const shade = (said: string, output: "composite" | "layer") =>
  edit(said, 2, { action: text("add_shadow"), output_mode: text(output), intensity: amount(50) });

const shadow = shade("soft shadow", "composite");
const onlyShadow = shade("only the shadow", "layer");
const onPicture = edit("on its shadow", 2, { action: text("change_background") });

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

const WRITER = MODELS.find((entry) => entry.id === "gpt-image-2.6-flare") ?? PAINTER;

// A picture with words in it, from a product photo or from nothing.
export function letter(shape: Shape, withPhoto: boolean, quality: Quality): Step {
  const run = withPhoto ? WRITER.edit : (WRITER.make ?? WRITER.edit);
  const choices = { ...START, shape, resolution: "2K" as const, quality };
  return {
    model: run.name,
    inputs: given(run.inputs(choices)),
    credits: run.credits(choices),
    said: `${WRITER.label} 2K ${shape.replace(":", " by ")} ${quality}`,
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

export type Back = "white" | "color" | "clear";
export type Shadow = "auto" | "yes" | "no";
export type Size = "same" | "square" | "portrait" | "landscape";

export interface Finish {
  back: Back;
  color: string;
  shadow: Shadow;
  size: Size;
  margin: number;
}

export const BACKS: { value: Back; label: string; note: string }[] = [
  { value: "white", label: "White", note: "What most stores and marketplaces use" },
  { value: "color", label: "My color", note: "The same color behind every product" },
  { value: "clear", label: "Clear", note: "Only the product, see-through behind" },
];

export const SHADOWS: { value: Shadow; label: string; note: string }[] = [
  { value: "auto", label: "Under what stands", note: "Bags, shoes and mugs get one, a T-shirt does not" },
  { value: "yes", label: "Under every product", note: "A soft one" },
  { value: "no", label: "None", note: "What marketplaces ask for" },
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

export const shaded = ({ back, shadow }: Finish, stands = false) =>
  back !== "clear" && (shadow === "yes" || (shadow === "auto" && stands));

// Sets the product that `steps` leave on its own on the background.
function onBack(steps: Step[], finish: Finish, stands: boolean): Step[] {
  const alone = steps.length - 1;
  if (finish.back === "clear") return steps;
  const color = finish.back === "color" ? finish.color : "#FFFFFF";
  if (!shaded(finish, stands)) return [...steps, fill(color)];
  if (finish.back === "white") return [...steps, shadow];
  // ImagenHub sets a shadow on white only. On a color it is made apart, and the product goes on top.
  return [...steps, onlyShadow, fill(color), { ...onPicture, on: alone, behind: alone + 2 }];
}

// On a large square a photo below this comes out blurry.
const SMALL = 800;

export const isSmall = (wide: number, tall: number) => Math.max(wide, tall) < SMALL;

export interface Seen {
  stands?: boolean;
  // The background is not one plain color, so there may be a table or a shelf in it.
  busy?: boolean;
  // Small enough to cost less when it is cut out.
  light?: boolean;
}

// ImagenHub cuts out a photo of up to 1.1 megapixels for 1 credit, and a larger one for 2.
const LIGHT = 1_100_000;

export const isLight = (wide: number, tall: number) => wide * tall <= LIGHT;

// The width from which a photo of this shape is too large for that.
export const heavyFrom = (wide: number, tall: number) => Math.ceil(Math.sqrt((LIGHT * wide) / tall)) + 1;

export function finishSteps(finish: Finish, { stands = false, busy = false, light }: Seen = {}): Step[] {
  if (finish.size === "same") {
    const cut = busy || finish.back === "clear" || shaded(finish, stands);
    return cut
      ? onBack([cutOut(light)], finish, stands)
      : [fill(finish.back === "color" ? finish.color : "#FFFFFF")];
  }
  const { width, height } = SIZES[finish.size];
  // Centering keeps what the product stands on, and the cut-out does not. Its faint edges have to go on
  // white first, or they count as product and it ends up small in a corner.
  const alone = busy
    ? [cutOut(light), resize(width, height), fill("#FFFFFF"), center(finish.margin)]
    : [center(0), resize(width, height), center(finish.margin)];
  return onBack(alone, finish, stands);
}

// The same after a picture that was just drawn as a large square on a plain background.
export function tidySteps(first: Step, finish: Finish, stands = false): Step[] {
  if (finish.size === "same")
    return finish.back === "clear" || shaded(finish, stands)
      ? onBack([first, cutOut()], finish, stands)
      : onBack([first], finish, stands);
  const { width, height } = SIZES[finish.size];
  const shaped = finish.size === "square" ? [] : [center(0), resize(width, height)];
  return onBack([first, ...shaped, center(finish.margin)], finish, stands);
}

// Steps go to ImagenHub in as few requests as possible. One request gives back its last picture only, so it
// ends where a later step needs the picture in between.
export function endOf(steps: Step[], from: number): number {
  const needed = steps.flatMap(({ on, behind }, index) =>
    on === undefined && behind === undefined ? [] : [on ?? -1, behind ?? -1, index - 1],
  );
  for (let at = from; at < steps.length; at++) if (needed.includes(at)) return at;
  return Math.max(from, steps.length - 1);
}

export function requestsFor(steps: Step[]): number {
  let count = 0;
  for (let at = 0; at < steps.length; at = endOf(steps, at) + 1) count++;
  return Math.max(1, count);
}

export const sharpenSteps = (): Step[] => [sharpen];

export const priceOfSteps = (steps: Step[]) => steps.reduce((sum, step) => sum + step.credits, 0);

export function readFinish(raw: any): Finish {
  const margin = Number(raw?.margin ?? 8);
  // Looks from the first version had the shadow in the background.
  const before: Record<string, Shadow> = { shadow: "yes", smart: "auto" };
  return {
    back: BACKS.find((entry) => entry.value === raw?.back)?.value ?? "white",
    color: isColor(raw?.color) ? raw.color : "#FFFFFF",
    shadow: SHADOWS.find((entry) => entry.value === raw?.shadow)?.value ?? before[raw?.back] ?? "no",
    size: Object.hasOwn(SIZES, raw?.size) ? raw.size : "same",
    margin: margin >= 0 && margin <= 40 ? margin : 8,
  };
}

export type Fix = "white" | "clear" | "color" | "sharpen";

// Single steps from the first version. The page no longer offers them, but earlier runs can be used again.
export const FIXES: Record<Fix, { name: string; step: (color: string) => Step }> = {
  white: { name: "White background", step: () => fill("#FFFFFF") },
  color: { name: "One color behind", step: fill },
  clear: { name: "Clear background", step: () => cutOut() },
  sharpen: { name: "Bigger and sharper", step: () => sharpen },
};
