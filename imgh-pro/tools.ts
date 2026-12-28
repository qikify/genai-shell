export interface Given {
  type: string;
  content: unknown;
}

export type Inputs = Record<string, Given>;

export interface Step {
  model: string;
  inputs: Inputs;
  credits: number;
}

export const text = (content: string): Given => ({ type: "string", content });
export const photos = (content: string[]): Given => ({ type: "image", content });
const whole = (content: number): Given => ({ type: "integer", content });
const amount = (content: number): Given => ({ type: "number", content });
const yes: Given = { type: "boolean", content: true };

const EDITS = "imagenhub/image-edits";

const cutOut: Step = { model: "imagenhub/remove-background", inputs: {}, credits: 2 };

const sharpen: Step = { model: "imagenhub/upscaler", inputs: {}, credits: 5 };

const center = (margin: number): Step => ({
  model: EDITS,
  inputs: { action: text("alignment"), center: yes, remove_background: yes, padding: amount(margin) },
  credits: 2,
});

const resize = (width: number, height: number): Step => ({
  model: EDITS,
  inputs: { action: text("resize"), width: whole(width), height: whole(height) },
  credits: 0,
});

const fill = (color: string): Step => ({
  model: EDITS,
  inputs: { action: text("change_background"), background_color: text(color) },
  credits: 2,
});

const shadow: Step = {
  model: EDITS,
  inputs: { action: text("add_shadow"), output_mode: text("composite") },
  credits: 2,
};

export type Back = "clear" | "white" | "shadow" | "color";
export type Size = "same" | "square" | "portrait" | "landscape";

export interface Finish {
  back: Back;
  color: string;
  size: Size;
  margin: number;
}

export const BACKS: { value: Back; label: string; note: string }[] = [
  { value: "white", label: "White", note: "For marketplaces and clean catalogs" },
  { value: "shadow", label: "White with a soft shadow", note: "The product stands on the ground" },
  { value: "color", label: "My color", note: "The same color behind every product" },
  { value: "clear", label: "Clear", note: "Only the product, see-through behind" },
];

export const SIZES: Record<Exclude<Size, "same">, { label: string; width: number; height: number }> = {
  square: { label: "Square, 2048 x 2048", width: 2048, height: 2048 },
  portrait: { label: "Portrait, 1638 x 2048", width: 1638, height: 2048 },
  landscape: { label: "Landscape, 2048 x 1536", width: 2048, height: 1536 },
};

export const isColor = (value: unknown): value is string =>
  typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);

function behind({ back, color }: Finish): Step[] {
  if (back === "white") return [fill("#FFFFFF")];
  if (back === "color") return [fill(color)];
  return back === "shadow" ? [shadow] : [];
}

export function finishSteps(finish: Finish): Step[] {
  if (finish.size === "same") {
    if (finish.back === "clear") return [cutOut];
    return finish.back === "shadow" ? [cutOut, shadow] : behind(finish);
  }
  const { width, height } = SIZES[finish.size];
  return [center(0), resize(width, height), center(finish.margin), ...behind(finish)];
}

export function readFinish(raw: any): Finish {
  const margin = Number(raw?.margin);
  return {
    back: BACKS.find((entry) => entry.value === raw?.back)?.value ?? "white",
    color: isColor(raw?.color) ? raw.color : "#FFFFFF",
    size: Object.hasOwn(SIZES, raw?.size) ? raw.size : "same",
    margin: margin >= 0 && margin <= 40 ? margin : 8,
  };
}

export const sharpenSteps = (): Step[] => [sharpen];

export const priceOfSteps = (steps: Step[]) => steps.reduce((sum, step) => sum + step.credits, 0);

export type Fix = "white" | "clear" | "color" | "sharpen";

export const FIXES: Record<Fix, { name: string; about: string; step: (color: string) => Step }> = {
  white: {
    name: "White background",
    about: "Same product, same place, white behind",
    step: () => fill("#FFFFFF"),
  },
  color: { name: "One color behind", about: "Pick a color for every photo", step: fill },
  clear: { name: "Clear background", about: "Only the product, see-through behind", step: () => cutOut },
  sharpen: { name: "Bigger and sharper", about: "For small supplier photos", step: () => sharpen },
};
