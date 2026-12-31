import { MODELS, START, type Choices } from "./models";
import { answerOf, isProblem, priceOfSolve, problemOf, recipeOf, type Asked, type Solve } from "./problems";
import {
  FIXES,
  finishSteps,
  isColor,
  priceOfSteps,
  readFinish,
  requestsFor,
  type Finish,
  type Fix,
  type Step,
} from "./tools";

interface Saved {
  id: string;
  name: string;
  picture: string;
  values: Record<string, string>;
  credits: number | null;
}

export type Work =
  | Solve
  | ({ kind: "template" } & Saved)
  | ({ kind: "workflow" } & Saved)
  | { kind: "words"; name: string; model: string; words: string; choices: Choices; asIs?: boolean }
  // From the first version, kept for runs that are used again.
  | { kind: "fix"; id: Fix; name: string; color: string }
  | { kind: "match"; name: string; finish: Finish };

export type State = "making" | "saving" | "ready" | "failed" | "added";
export type Origin = "staff" | "new";
// The page in ImagenHub that solves what went wrong.
export type Help = "" | "key" | "credits" | "limit" | "plan";

export interface Shot extends Asked {
  key: string;
  product: string;
  before: string;
  state: State;
  made: string;
  file: string;
  url: string;
  problem: string;
  help?: Help;
  credits: number;
  // The task of a print file, which takes no label.
  task?: string;
  // Only when it takes more than one request: the step on its way, and when it was sent.
  step?: number;
  sent?: number;
  // Pictures a later step needs, by the step that made them.
  kept?: Record<number, string>;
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
const MATCH = "Make them match";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export const isUuid = (value: unknown): value is string => typeof value === "string" && UUID.test(value);

export const isBusy = (shot: Shot) => shot.state === "making" || shot.state === "saving";

export const isPrint = (work: Work) => work.kind === "solve" && work.id === "print";
export const isBanner = (work: Work) => work.kind === "solve" && work.id === "banner";

// How many requests ImagenHub gets for one photo.
export const turnsOf = (work: Work, asked: Asked) => requestsFor(stepsOf(work, asked));

// Needs no answer from staff, so it can also run for a new product.
export const runsAlone = (work: Work) =>
  work.kind !== "solve" || (!isPrint(work) && !problemOf(work.id).question);

const pixels = (value: unknown) => {
  const count = Math.round(Number(value));
  return count > 0 && count < 100000 ? count : 0;
};

export function readAsked(raw: any): Asked {
  const [wide, tall] = [pixels(raw?.wide), pixels(raw?.tall)];
  const part = String(raw?.part ?? "")
    .trim()
    .slice(0, 80);
  return {
    title: String(raw?.title ?? "").slice(0, 120),
    ...(part && { part }),
    ...(raw?.stands === true && { stands: true }),
    ...(raw?.busy === true && { busy: true }),
    ...(raw?.light === true && { light: true }),
    ...(raw?.small === true && { small: true }),
    ...(raw?.bare === true && { bare: true }),
    ...(wide > 0 && tall > 0 && { wide, tall }),
  };
}

export const shotFor = (key: string, product: string, before: string, asked: Asked): Shot => ({
  key,
  product,
  ...readAsked(asked),
  before,
  state: "making",
  made: "",
  file: "",
  url: "",
  problem: "",
  credits: 0,
});

export const modelOf = (id: string) => MODELS.find((entry) => entry.id === id) ?? MODELS[0];

export function stepsOf(work: Work, asked: Asked): Step[] {
  if (work.kind === "solve") return recipeOf(work, asked).steps;
  return work.kind === "match" ? finishSteps(work.finish, asked) : [];
}

// Null while ImagenHub has not told the price.
export function priceOf(work: Work, asked: Asked = { title: "" }): number | null {
  if (work.kind === "solve") return priceOfSolve(work, asked);
  if (work.kind === "match") return priceOfSteps(stepsOf(work, asked));
  if (work.kind === "fix") return FIXES[work.id].step(work.color).credits;
  if (work.kind === "words") return modelOf(work.model).edit.credits(work.choices);
  return work.credits;
}

export function describe(work: Work, { title, part }: Asked): string {
  if (work.kind === "solve" && work.id === "banner")
    return [work.says || "Banner", title].filter(Boolean).join(", ");
  const answer = work.kind === "solve" && part ? (answerOf(work.id, part)?.label ?? part) : "";
  return [title, answer].filter(Boolean).join(", ");
}

export function readWork(raw: any): Work | null {
  if (raw?.kind === "solve" && isProblem(raw.id)) {
    const finish = readFinish(raw.finish);
    const more = String(raw.more ?? "")
      .trim()
      .slice(0, 500);
    // Quotes would end the words early in the prompt.
    const says = String(raw.says ?? "")
      .replace(/["“”\s]+/g, " ")
      .trim()
      .slice(0, 120);
    return {
      kind: "solve",
      id: raw.id,
      name: problemOf(raw.id).name,
      finish: raw.id === "match" && finish.size === "same" ? { ...finish, size: "square" } : finish,
      more,
      ...(says && { says }),
      other: raw.other === true,
      careful: raw.careful === true,
    };
  }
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
