import { basis, type Kit } from "../kit";

export const kit: Kit = {
  ...basis,
  id: "batch",
  title: "Batch runner",
  tabs: ["many", "history"],
  first: "photos",
  sources: ["mine", "fixes", "words"],
  pinned: [],
  color: "#FFFFFF",
  tries: 3,
  most: 100,
  mainPhoto: true,
  newProducts: true,
};
