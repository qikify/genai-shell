import type { Problem } from "./problems";
import type { Finish } from "./tools";

export interface Pinned {
  kind: "template" | "workflow";
  id: string;
  name: string;
  about?: string;
  picture?: string;
}

interface Settings {
  title: string;
  hidden: (Problem | "art")[];
  look: Finish;
  pinned: Pinned[];
  onlyPinned: boolean;
  models: string[];
  most: number;
  mainPhoto: boolean;
  newProducts: boolean;
}

// The one file to change for a store. TAILOR.md says what each line does.
export const settings: Settings = {
  title: "imgh pro",
  hidden: [],
  look: { back: "white", color: "#FFFFFF", shadow: "auto", size: "square", margin: 8 },
  pinned: [],
  onlyPinned: false,
  models: ["nano-banana-3", "gpt-image-2.6-flare", "nano-banana-2-lite", "flux-3-klein"],
  most: 100,
  mainPhoto: false,
  newProducts: true,
};
