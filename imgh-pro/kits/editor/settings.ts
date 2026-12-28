import { basis, type Kit } from "../kit";

export const kit: Kit = {
  ...basis,
  id: "editor",
  title: "Photo editor",
  tabs: ["one"],
  tools: ["finish", "words", "sharpen"],
  models: ["nano-banana-3", "gpt-image-2.6-flare", "nano-banana-2-lite"],
  color: "#FFFFFF",
  size: "square",
  margin: 8,
  mainPhoto: true,
};
