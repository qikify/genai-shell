import { kit as all } from "./kits/all/settings";
import { kit as batch } from "./kits/batch/settings";
import { kit as editor } from "./kits/editor/settings";
import type { Kit } from "./kits/kit";
import { kit as looks } from "./kits/looks/settings";

export const KITS = { looks, editor, batch, all };

export type Use = keyof typeof KITS;

export const isUse = (value: unknown): value is Use =>
  typeof value === "string" && Object.hasOwn(KITS, value);

export const kitOf = (use: unknown): Kit => (isUse(use) ? KITS[use] : all);
