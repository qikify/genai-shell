import { signal } from "@preact/signals";
import { call, inDraft } from "./parts";
import { settings } from "./settings";
import { BACKS, SIZES, type Finish, type Size } from "./tools";

// How finished product photos look in this store. Staff set it once, and every fix ends on it.
export const look = signal<Finish>(settings.look);

let kept = "";

export function readLook(value: Finish | null): void {
  if (kept || !value) return;
  kept = JSON.stringify(value);
  look.value = value;
}

// Until staff choose a shape, finished photos get the one most photos in the store already have.
export function suggestSize(size: Size): void {
  if (!kept && settings.look.size === "square") look.value = { ...look.value, size };
}

export async function keepLook(next: Finish): Promise<void> {
  const value = next.size === "same" ? { ...next, size: look.value.size } : next;
  look.value = value;
  const said = JSON.stringify(value);
  if (said === kept || inDraft()) return;
  kept = said;
  await call("look", { look: value });
}

export function sayLook({ back, size, margin, color, shadow }: Finish): string {
  const behind = back === "color" ? color : (BACKS.find((entry) => entry.value === back)?.label ?? "");
  const shape =
    size === "same"
      ? "shape as it is"
      : `${SIZES[size].label.split(",")[0].toLowerCase()}, ${margin}% margin`;
  return `${behind}, ${shape}${back === "clear" || shadow === "no" ? "" : ", soft shadow"}`;
}
