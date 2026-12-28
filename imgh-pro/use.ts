import { computed, signal } from "@preact/signals";
import { call, inDraft } from "./parts";
import { kitOf, type Use } from "./settings";

// null until the page has read what the shop saved, "" while staff choose again.
export const use = signal<Use | "" | null>(null);

export const kit = computed(() => kitOf(use.value));

export async function choose(next: Use): Promise<void> {
  use.value = next;
  try {
    await call("use", { use: next });
  } catch (error) {
    if (!inDraft()) throw error;
  }
}
