import { MODELS, START, type Choices } from "./models";
import { FIXES, finishSteps, isColor, priceOfSteps, readFinish, type Finish, type Fix } from "./tools";

interface Saved {
  id: string;
  name: string;
  picture: string;
  values: Record<string, string>;
  credits: number | null;
}

export type Work =
  | ({ kind: "template" } & Saved)
  | ({ kind: "workflow" } & Saved)
  | { kind: "fix"; id: Fix; name: string; color: string }
  | { kind: "match"; name: string; finish: Finish }
  // `asIs` sends the words as they are, without the product's name and the sentence that keeps it unchanged.
  | { kind: "words"; name: string; model: string; words: string; choices: Choices; asIs?: boolean };

export type State = "making" | "saving" | "ready" | "failed" | "added";
export type Origin = "staff" | "new";

export interface Shot {
  key: string;
  product: string;
  title: string;
  before: string;
  state: State;
  made: string;
  file: string;
  url: string;
  problem: string;
  credits: number;
  // For a look of several steps: the one on its way, and when it was sent.
  step?: number;
  sent?: number;
}

export interface Run {
  handle: string;
  at: number;
  origin: Origin;
  work: Work;
  shots: Shot[];
}

export interface Automatic {
  on: boolean;
  work: Work | null;
}

export const MOST = 100;
export const MOST_A_DAY = 50;
export const PRODUCT = "{product}";
export const OWN_WORDS = "Your own words";
export const MATCH = "Make them match";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export const isUuid = (value: unknown): value is string => typeof value === "string" && UUID.test(value);

export const isBusy = (shot: Shot) => shot.state === "making" || shot.state === "saving";

export const shotFor = (key: string, product: string, title: string, before: string): Shot => ({
  key,
  product,
  title: title.slice(0, 120),
  before,
  state: "making",
  made: "",
  file: "",
  url: "",
  problem: "",
  credits: 0,
});

export const modelOf = (id: string) => MODELS.find((entry) => entry.id === id) ?? MODELS[0];

export function priceOf(work: Work): number | null {
  if (work.kind === "fix") return FIXES[work.id].step(work.color).credits;
  if (work.kind === "match") return priceOfSteps(finishSteps(work.finish));
  if (work.kind === "words") return modelOf(work.model).edit.credits(work.choices);
  return work.credits;
}

export function readWork(raw: any): Work | null {
  if (raw?.kind === "fix" && Object.hasOwn(FIXES, raw.id)) {
    const id = raw.id as Fix;
    return { kind: "fix", id, name: FIXES[id].name, color: isColor(raw.color) ? raw.color : "#FFFFFF" };
  }
  if (raw?.kind === "match") {
    const finish = readFinish(raw.finish);
    return {
      kind: "match",
      name: MATCH,
      finish: { ...finish, size: finish.size === "same" ? "square" : finish.size },
    };
  }
  if (raw?.kind === "words") {
    const words = String(raw.words ?? "")
      .trim()
      .slice(0, 4000);
    const model = MODELS.find((entry) => entry.id === raw.model && entry.prompt);
    if (!model || words.length < 3) return null;
    const choices = { ...START, ...(raw.choices as Partial<Choices>) };
    const named = String(raw.name ?? OWN_WORDS).slice(0, 60);
    const name = named === OWN_WORDS ? words.slice(0, 60) : named;
    const work: Work = { kind: "words", name, model: model.id, words, choices };
    return raw.asIs === true ? { ...work, asIs: true } : work;
  }
  if ((raw?.kind === "template" || raw?.kind === "workflow") && isUuid(raw.id)) {
    const values = Object.entries(raw.values ?? {}).slice(0, 40);
    return {
      kind: raw.kind,
      id: raw.id,
      name: String(raw.name ?? "").slice(0, 120),
      picture: String(raw.picture ?? ""),
      values: Object.fromEntries(values.map(([name, value]) => [name, String(value).slice(0, 1000)])),
      credits: typeof raw.credits === "number" ? raw.credits : null,
    };
  }
  return null;
}

export const sameWork = (one: Work, other: Work) =>
  JSON.stringify(readWork(one)) === JSON.stringify(readWork(other));

export function toRun(node: any): Run {
  return {
    handle: node.handle,
    at: Number(node.at?.value ?? 0),
    origin: (node.origin?.value ?? "staff") as Origin,
    work: JSON.parse(node.work?.value ?? "null"),
    shots: JSON.parse(node.shots?.value ?? "[]"),
  };
}
