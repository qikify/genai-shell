import { signal } from "@preact/signals";
import { call, inDraft } from "./parts";
import { settings } from "./settings";
import { BACKS, SIZES, type Finish } from "./tools";

// How finished product photos look in this store. Staff set it once, and every fix ends on it.
export const look = signal<Finish>(settings.look);

let kept = "";

export function readLook(value: Finish | null): void {
  if (kept || !value) return;
  kept = JSON.stringify(value);
  look.value = value;
}

export async function keepLook(next: Finish): Promise<void> {
  const value = next.size === "same" ? { ...next, size: look.value.size } : next;
  look.value = value;
  const said = JSON.stringify(value);
  if (said === kept || inDraft()) return;
  kept = said;
  await call("look", { look: value });
}

export function sayLook({ back, size, margin, color }: Finish): string {
  const behind = back === "color" ? color : (BACKS.find((entry) => entry.value === back)?.label ?? "");
  if (size === "same") return `${behind}, shape as it is`;
  return `${behind}, ${SIZES[size].label.split(",")[0].toLowerCase()}, ${margin}% margin`;
}
