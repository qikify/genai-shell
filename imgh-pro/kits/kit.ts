export type Tab = "many" | "one" | "history";
export type Source = "mine" | "fixes" | "words";
export type Tool = "finish" | "words" | "sharpen";

export interface Pinned {
  kind: "template" | "workflow";
  id: string;
  name: string;
  about?: string;
  picture?: string;
}

export interface Kit {
  id: "looks" | "editor" | "batch" | "all" | "other";
  title: string;
  tabs: Tab[];
  first: "look" | "photos";
  sources: Source[];
  pinned: Pinned[];
  onlyPinned: boolean;
  tools: Tool[];
  models: string[];
  color: string;
  size: "same" | "square" | "portrait" | "landscape";
  margin: number;
  tries: number;
  most: number;
  mainPhoto: boolean;
  newProducts: boolean;
}

export const basis: Kit = {
  id: "all",
  title: "ImagenHub",
  tabs: ["many", "one", "history"],
  first: "photos",
  sources: ["mine", "fixes", "words"],
  pinned: [],
  onlyPinned: false,
  tools: ["finish", "words", "sharpen"],
  models: ["nano-banana-3", "gpt-image-2.6-flare", "nano-banana-2-lite", "flux-3-klein"],
  color: "#FFFFFF",
  size: "square",
  margin: 8,
  tries: 3,
  most: 100,
  mainPhoto: false,
  newProducts: false,
};
