import type { Problem } from "./problems";

// Real results of the recipes in problems.ts. The left half of a picture is before, the right half after.
const PICTURES: Record<Problem | "art", string> = {
  background: "vfs:./assets/background.webp",
  match: "vfs:./assets/match.webp",
  covered: "vfs:./assets/covered.webp",
  text: "vfs:./assets/text.webp",
  rejected: "vfs:./assets/rejected.webp",
  small: "vfs:./assets/small.webp",
  creased: "vfs:./assets/creased.webp",
  more: "vfs:./assets/more.webp",
  person: "vfs:./assets/person.webp",
  place: "vfs:./assets/place.webp",
  season: "vfs:./assets/season.webp",
  banner: "vfs:./assets/banner.webp",
  color: "vfs:./assets/color.webp",
  print: "vfs:./assets/print.webp",
  design: "vfs:./assets/design.webp",
  art: "vfs:./assets/art.webp",
};

export function Example({ of, large = false }: { of: Problem | "art"; large?: boolean }) {
  const kind = large ? "sides large" : "sides";
  // A banner has no before. It is one picture.
  if (of === "banner")
    return (
      <span class={`${kind} whole`}>
        <img src={PICTURES[of]} alt="" loading="lazy" />
      </span>
    );
  return (
    <span class={kind}>
      <img src={PICTURES[of]} alt={large ? "Before" : ""} loading="lazy" />
      <img src={PICTURES[of]} alt={large ? "After" : ""} loading="lazy" />
    </span>
  );
}
