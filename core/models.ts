export type Shape = "1:1" | "3:4" | "9:16" | "4:3" | "16:9";
export type Resolution = "1K" | "2K";
export type Quality = "low" | "medium" | "high";
export type Background = "auto" | "transparent" | "opaque";

export interface Choices {
  shape: Shape;
  resolution: Resolution;
  quality: Quality;
  background: Background;
}

export type Setting = keyof Choices;

export interface Run {
  name: string;
  settings: Setting[];
  inputs: (choices: Choices) => Record<string, string>;
  credits: (choices: Choices) => number;
}

export interface Model {
  id: string;
  label: string;
  note: string;
  prompt: boolean;
  qualityLabel?: string;
  make: Run | null;
  edit: Run;
}

export const START: Choices = {
  shape: "1:1",
  resolution: "1K",
  quality: "medium",
  background: "auto",
};

export const MOST_PHOTOS = 6;

export const SHAPES: { value: Shape; label: string }[] = [
  { value: "1:1", label: "Square" },
  { value: "3:4", label: "Portrait" },
  { value: "9:16", label: "Story" },
  { value: "4:3", label: "Landscape" },
  { value: "16:9", label: "Banner" },
];

export const RESOLUTIONS: { value: Resolution; label: string }[] = [
  { value: "1K", label: "1K" },
  { value: "2K", label: "2K" },
];

export const QUALITIES: { value: Quality; label: string }[] = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
];

export const BACKGROUNDS: { value: Background; label: string; note: string }[] = [
  { value: "auto", label: "Auto", note: "The model decides from your prompt" },
  { value: "transparent", label: "Clear", note: "Only the subject, see-through behind" },
  { value: "opaque", label: "Solid", note: "Always filled" },
];

const PIXELS: Record<Shape, Record<Resolution, string>> = {
  "1:1": { "1K": "1024x1024", "2K": "2048x2048" },
  "3:4": { "1K": "768x1024", "2K": "1536x2048" },
  "9:16": { "1K": "720x1280", "2K": "1152x2048" },
  "4:3": { "1K": "1024x768", "2K": "2048x1536" },
  "16:9": { "1K": "1280x720", "2K": "2048x1152" },
};

const THINKING: Record<Quality, string> = { low: "minimal", medium: "medium", high: "high" };

type Row = Record<Quality, number>;
type Prices = Record<Resolution, Row>;

const row = (low: number, medium: number, high: number): Row => ({ low, medium, high });

const NANO_MAKE: Prices = { "1K": row(5, 6, 7), "2K": row(7, 8, 9) };
const NANO_EDIT: Prices = { "1K": row(6, 11, 15), "2K": row(8, 13, 17) };

const GPT_MAKE = {
  square: { "1K": row(4, 6, 7), "2K": row(7, 10, 12) },
  photo: { "1K": row(3, 4, 5), "2K": row(5, 7, 8) },
  wide: { "1K": row(3, 4, 5), "2K": row(4, 5, 6) },
};

const GPT_EDIT = {
  square: { "1K": row(5, 7, 8), "2K": row(7, 11, 13) },
  photo: { "1K": row(4, 5, 6), "2K": row(5, 8, 9) },
  wide: { "1K": row(4, 5, 5), "2K": row(4, 6, 7) },
};

const KIND: Record<Shape, keyof typeof GPT_MAKE> = {
  "1:1": "square",
  "3:4": "photo",
  "4:3": "photo",
  "9:16": "wide",
  "16:9": "wide",
};

const FLUX: Record<Resolution, number> = { "1K": 2, "2K": 3 };

const nano = (choices: Choices) => ({
  aspect_ratio: choices.shape,
  image_size: choices.resolution,
  thinking_level: THINKING[choices.quality],
  background: choices.background,
});

const gpt = (choices: Choices) => ({
  size: PIXELS[choices.shape][choices.resolution],
  quality: choices.quality,
  background: choices.background,
});

const flux = ({ resolution }: Choices) => ({ resolution: resolution.toLowerCase() });

const ALL: Setting[] = ["shape", "resolution", "quality", "background"];

export const MODELS: Model[] = [
  {
    id: "nano-banana-3",
    label: "Nano Banana 3",
    note: "Best all-round, mixes several photos",
    prompt: true,
    qualityLabel: "Thinking",
    make: {
      name: "google/gemini-nano-banana-3",
      settings: ALL,
      inputs: nano,
      credits: ({ resolution, quality }) => NANO_MAKE[resolution][quality],
    },
    edit: {
      name: "google/gemini-nano-banana-3/edit",
      settings: ALL,
      inputs: nano,
      credits: ({ resolution, quality }) => NANO_EDIT[resolution][quality],
    },
  },
  {
    id: "gpt-image-2.6-flare",
    label: "GPT Image 2.6 Flare",
    note: "Strong with text inside the image",
    prompt: true,
    make: {
      name: "openai/gpt-image-2.6-flare",
      settings: ALL,
      inputs: gpt,
      credits: ({ shape, resolution, quality }) => GPT_MAKE[KIND[shape]][resolution][quality],
    },
    edit: {
      name: "openai/gpt-image-2.6-flare/edit",
      settings: ALL,
      inputs: gpt,
      credits: ({ shape, resolution, quality }) => GPT_EDIT[KIND[shape]][resolution][quality],
    },
  },
  {
    id: "nano-banana-2-lite",
    label: "Nano Banana 2 Lite",
    note: "Fast, for simple changes to a photo",
    prompt: true,
    make: null,
    edit: {
      name: "google/gemini-3.1-flash-lite-image/edit",
      settings: ["shape"],
      inputs: ({ shape }) => ({ aspect_ratio: shape }),
      credits: () => 4,
    },
  },
  {
    id: "flux-3-klein",
    label: "FLUX 3 Klein",
    note: "Cheapest, good for trying ideas",
    prompt: true,
    make: {
      name: "black-forest-labs/flux-3-image-klein",
      settings: ["shape", "resolution"],
      inputs: (choices) => ({ aspect_ratio: choices.shape, ...flux(choices) }),
      credits: ({ resolution }) => FLUX[resolution],
    },
    edit: {
      name: "black-forest-labs/flux-3-image-klein/edit",
      settings: ["resolution"],
      inputs: flux,
      credits: ({ resolution }) => FLUX[resolution],
    },
  },
  {
    id: "remove-background",
    label: "Remove background",
    note: "Keeps only the product, needs a photo",
    prompt: false,
    make: null,
    edit: {
      name: "imagenhub/remove-background",
      settings: [],
      inputs: () => ({}),
      credits: () => 1,
    },
  },
];
