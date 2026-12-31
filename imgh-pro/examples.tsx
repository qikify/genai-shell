import type { Problem } from "./problems";

// Real results from ImagenHub. The left half of each picture is before, the right half after.
const PICTURES: Record<Problem | "art", string> = {
  background: "vfs:./assets/background.webp",
  match: "vfs:./assets/match.webp",
  covered: "vfs:./assets/covered.webp",
  text: "vfs:./assets/text.webp",
  small: "vfs:./assets/small.webp",
  creased: "vfs:./assets/creased.webp",
  more: "vfs:./assets/more.webp",
  person: "vfs:./assets/person.webp",
  place: "vfs:./assets/place.webp",
  season: "vfs:./assets/season.webp",
  color: "vfs:./assets/color.webp",
  print: "vfs:./assets/print.webp",
  design: "vfs:./assets/design.webp",
  art: "vfs:./assets/art.webp",
};

export const Example = ({ of, large = false }: { of: Problem | "art"; large?: boolean }) => (
  <span class={large ? "sides large" : "sides"}>
    <img src={PICTURES[of]} alt={large ? "Before" : ""} loading="lazy" />
    <img src={PICTURES[of]} alt={large ? "After" : ""} loading="lazy" />
  </span>
);
