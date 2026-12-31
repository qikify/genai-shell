import { KIT } from "./home";
import { recipeOf } from "./problems";
import { endOf, FIXES, given, photos, text, type Inputs, type Step } from "./tools";
import { isPrint, modelOf, PRODUCT, stepsOf, type Help, type Run, type Shot } from "./work";

const API = "https://api.imagenhub.ai/api";
const AT_ONCE = 10;
const MOST_TRIES = 3;
const LONGEST_WAIT = 30;
const KEEP_IT =
  "Keep the product exactly as it is in the photo: same shape, colors, material, text and details.";

// Templates this app saves for itself start with this.
export const OURS = "Imgh pro: ";

export const RETIRED = /^openai\/gpt-image-1(\.5|-mini)?(\/|$)/;

export class Refused extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly help: Help = "",
  ) {
    super(message);
  }
}

export interface Found {
  done: boolean;
  output: string[];
  small: string;
  problem: string;
  credits: number;
  // All its steps were in this one request.
  whole: boolean;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const reasonOf = (error: unknown) =>
  (error instanceof Error ? error.message : String(error)).slice(0, 300);

export const answerFor = (error: Refused) =>
  Response.json({ error: reasonOf(error), help: error.help }, { status: error.status });

const KNOWN: Record<string, (answer: any) => [said: string, help: Help]> = {
  "insufficient-credits": ({ cost, balance }) => [
    `Not enough ImagenHub credits: this needs ${cost} and you have ${balance}.`,
    "credits",
  ],
  "key-limit-reached": () => ["This app's API key has used up its own credit limit in ImagenHub.", "limit"],
  "daily-limit-reached": () => [
    "A free ImagenHub plan makes 20 images a day and today's are used. It starts again at midnight UTC.",
    "plan",
  ],
};

function refusal(status: number, answer: any): Refused {
  if (status === 401) {
    return new Refused(
      "ImagenHub did not accept this app's API key. Check it, or create a new one in ImagenHub.",
      401,
      "key",
    );
  }
  const known = KNOWN[String(answer?.type).split("/").pop() ?? ""];
  if (known) {
    const [said, help] = known(answer);
    return new Refused(said, status, help);
  }
  const said = answer?.detail ?? answer?.message ?? answer?.error?.message;
  return new Refused(
    said ? String(said) : "ImagenHub could not do this. Try again in a minute.",
    status < 500 ? status : 502,
  );
}

export async function ask(
  key: string,
  path: string,
  body?: object,
  method = body ? "POST" : "GET",
): Promise<any> {
  for (let tries = 1; ; tries++) {
    let reply: Response;
    try {
      reply = await fetch(`${API}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${key}`,
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: body && JSON.stringify(body),
      });
    } catch {
      throw new Refused("ImagenHub did not answer. Try again in a minute.", 502);
    }
    const answer = await reply.json().catch(() => null);
    if (reply.ok) return answer;
    const refused = refusal(reply.status, answer);
    const later = Number(reply.headers.get("Retry-After") ?? 1);
    if (reply.status !== 429 || refused.help || tries === MOST_TRIES || !(later <= LONGEST_WAIT))
      throw refused;
    await wait(later * 1000 + 500);
  }
}

const flat = (inputs: Inputs) =>
  Object.fromEntries(Object.entries(inputs).map(([name, { content }]) => [name, content]));

const nameOf = (steps: Step[]) => OURS + steps.map((step) => step.said).join(", ");

const holds = (entry: any, steps: Step[]) => entry?.post_processing?.length === steps.length - 1;

// Several steps as one template in the merchant's account, so a photo is one request and not one for each
// step: a free plan has 20 a day. Empty when the account did not keep it. The steps then go one by one.
async function templateFor(key: string, steps: Step[]): Promise<string> {
  const name = nameOf(steps);
  try {
    const search = new URLSearchParams({ ownership: "private", s: name, per_page: "50" });
    const { data } = await ask(key, `/templates?${search}`);
    const saved = data.filter((entry: any) => String(entry.name).toLowerCase() === name.toLowerCase());
    if (saved.length > 0) return saved.find((entry: any) => holds(entry, steps))?.id ?? "";
    const [first, ...rest] = steps;
    const { data: model } = await ask(key, `/models/${first.model}`);
    const body = {
      name,
      description: "The imgh pro app in Shopify Shell runs your product photos through this. Keep it.",
      model_id: model.id,
      default_inputs: flat(first.inputs),
      post_processing: rest.map((step) => ({ model: step.model, params: flat(step.inputs) })),
    };
    const { data: made } = await ask(key, "/templates", body);
    if (holds(made, steps)) return made.id;
    const { data: again } = await ask(key, `/templates/${made.id}`, body, "PUT");
    if (holds(again, steps)) return again.id;
    await ask(key, `/templates/${made.id}`, undefined, "DELETE");
  } catch {
    // The first real request says what is wrong.
  }
  return "";
}

const labels = (more: Record<string, string> = {}) => ({ source: "shopify-shell", kit: KIT, ...more });

const filled = (values: Record<string, string>, title: string) =>
  Object.fromEntries(
    Object.entries(values).map(([name, value]) => [name, value.replaceAll(PRODUCT, title || "the product")]),
  );

export const labelOf = (shot: Shot, step = shot.step ?? 0) => (step > 0 ? `${shot.key}.${step}` : shot.key);

const WRITER = /^openai\/gpt-image-2/;

// GPT Image also charges for the size of the photo, and its price list is for one of 1024 x 1024.
const slim = (url: string, { wide = 1, tall = 1 }: Shot) =>
  url.startsWith("https://cdn.shopify.com/")
    ? `${url}${url.includes("?") ? "&" : "?"}width=${Math.round(1024 * Math.min(1, wide / tall))}`
    : url;

// The picture a step works on, and the one that goes behind it.
function picturesFor({ on, behind }: Step, last: string, kept: Record<number, string> = {}) {
  const from = on === undefined ? last : kept[on];
  return {
    ...(from && { image_urls: photos([from]) }),
    ...(behind !== undefined && { ref_urls: photos([kept[behind]]) }),
  };
}

interface Order {
  path: string;
  body: object;
}

function orderFor(run: Run, shot: Shot, template: string): Order {
  const { work } = run;
  const metadata = labels({
    run: run.handle,
    shot: labelOf(shot),
    ...(work.kind === "solve" && { problem: work.id }),
    ...(template && { whole: "yes" }),
  });
  if (isPrint(work)) {
    const what = shot.part === "new" ? "redesign" : "clone";
    return { path: `/batch/design/${what}`, body: { image: shot.before } };
  }
  if (work.kind === "workflow") {
    return {
      path: `/workflows/${work.id}/runs`,
      body: {
        images: [shot.before],
        variables: filled(work.values, shot.title),
        batch_id: run.handle,
        batch_index: run.shots.indexOf(shot),
        metadata,
      },
    };
  }
  const photo = shot.before ? { image_urls: photos([shot.before]) } : {};
  if (work.kind === "template") {
    const _variables = filled(work.values, shot.title);
    return { path: "/process", body: { template_id: work.id, _variables, ...photo, metadata } };
  }
  if (work.kind === "fix") {
    const step = FIXES[work.id].step(work.color);
    return { path: "/process", body: { model_name: step.model, ...step.inputs, ...photo, metadata } };
  }
  if (work.kind === "words") {
    const { edit } = modelOf(work.model);
    const said = work.words.replaceAll(PRODUCT, shot.title || "the product");
    const wish = said.replace(/[.\s]+$/, "");
    const what = shot.title ? ` The product is ${shot.title}.` : "";
    return {
      path: "/process",
      body: {
        model_name: edit.name,
        ...given(edit.inputs(work.choices)),
        prompt: text(work.asIs ? said : `${wish}.${what} ${KEEP_IT}`),
        image_urls: photos([WRITER.test(edit.name) ? slim(shot.before, shot) : shot.before]),
        metadata,
      },
    };
  }
  const at = shot.step ?? 0;
  const prompt = work.kind === "solve" && at === 0 ? recipeOf(work, shot).prompt : "";
  const words = prompt ? { prompt: text(prompt) } : {};
  const step = stepsOf(work, shot)[at];
  const first = WRITER.test(step.model) && shot.before ? slim(shot.before, shot) : shot.before;
  const pictures = picturesFor(step, at === 0 ? first : shot.made, shot.kept);
  if (template) return { path: "/process", body: { template_id: template, ...words, ...pictures, metadata } };
  return {
    path: "/process",
    body: { model_name: step.model, ...step.inputs, ...words, ...pictures, metadata },
  };
}

export async function send(
  key: string,
  run: Run,
  shots = run.shots.filter((shot) => shot.state === "making"),
): Promise<void> {
  const templates = new Map<string, string>();
  // The steps that can go in one request from here on. In the middle of them, they already go one by one.
  const together = (shot: Shot): Step[] => {
    const steps = stepsOf(run.work, shot);
    const at = shot.step ?? 0;
    return at === 0 || endOf(steps, at - 1) === at - 1 ? steps.slice(at, endOf(steps, at) + 1) : [];
  };
  const nameFor = (shot: Shot) => {
    const steps = together(shot);
    return steps.length > 1 ? nameOf(steps) : "";
  };
  for (const shot of shots) {
    const name = nameFor(shot);
    if (name && !templates.has(name)) templates.set(name, await templateFor(key, together(shot)));
  }
  const line = [...shots];
  let stop: Refused | null = null;
  const lose = (shot: Shot, { message, help }: Refused) =>
    Object.assign(shot, { state: "failed", problem: message.slice(0, 300), help });
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let shot = line.shift(); shot; shot = line.shift()) {
        if (stop) {
          lose(shot, stop);
          continue;
        }
        try {
          const { path, body } = orderFor(run, shot, templates.get(nameFor(shot)) ?? "");
          const answer = await ask(key, path, body);
          if (isPrint(run.work)) shot.task = String(answer.data.id);
        } catch (error) {
          const refused = error instanceof Refused ? error : new Refused(reasonOf(error), 502);
          // It may have arrived all the same. `check` finds out by its label.
          if (refused.status === 502 && !isPrint(run.work)) continue;
          lose(shot, refused);
          if (refused.status !== 422) stop = refused;
        }
      }
    }),
  );
}

const links = (output: (string | null)[] | null) =>
  (output ?? []).filter((url): url is string => Boolean(url));

function ofTask(task: any): Found {
  const unfinished = task.status === "success" && task.post_processing_status === "failed";
  return {
    done: task.status === "success" || task.status === "error",
    output: links(task.output),
    small: task.thumbnail_url ?? "",
    problem:
      task.status === "error"
        ? (task.error?.message ?? "This one did not work.")
        : unfinished
          ? "ImagenHub made the picture, but not its last step."
          : "",
    credits: task.total_credit_cost ?? 0,
    whole: task.metadata?.whole === "yes",
  };
}

const ofRun = (run: any): Found => ({
  done: run.status !== "running",
  output: links(run.output),
  small: "",
  problem: run.status === "succeeded" ? "" : (run.error?.message ?? "This one was stopped."),
  credits: run.credits ?? 0,
  whole: true,
});

export async function lookUp(key: string, run: Run): Promise<Map<string, Found>> {
  const making = run.shots.filter((shot) => shot.state === "making");
  const found = new Map<string, Found>();
  if (isPrint(run.work)) {
    for (const shot of making) {
      if (shot.task) found.set(labelOf(shot), ofTask((await ask(key, `/tasks/${shot.task}`)).data));
    }
    return found;
  }
  const wanted = new Set(making.map((shot) => labelOf(shot)));
  let missing = wanted.size;
  const flow = run.work.kind === "workflow";
  const where: Record<string, string> =
    run.work.kind === "workflow"
      ? { workflow_id: run.work.id, batch_id: run.handle }
      : { "metadata[run]": run.handle };
  let cursor = "";
  do {
    const search = new URLSearchParams({ ...where, per_page: "100", ...(cursor ? { cursor } : {}) });
    const page = await ask(key, `/${flow ? "runs" : "tasks"}?${search}`);
    for (const entry of page.data) {
      const shot = String(entry.metadata?.shot);
      if (found.has(shot)) continue;
      found.set(shot, flow ? ofRun(entry) : ofTask(entry));
      if (wanted.has(shot)) missing--;
    }
    cursor = page.meta?.next_cursor ?? "";
  } while (cursor && missing > 0);
  return found;
}

export async function makeOne(key: string, body: object): Promise<{ url: string; credits: number }> {
  let { data: task } = await ask(key, "/process", { ...body, sync: true, metadata: labels() });
  for (let i = 0; i < 30 && !ofTask(task).done; i++) {
    await wait(2000);
    ({ data: task } = await ask(key, `/tasks/${task.id}`));
  }
  const { done, output, problem, credits } = ofTask(task);
  if (problem) throw new Refused(problem, 422);
  if (!done || !output[0]) throw new Refused("This is taking longer than usual. Try again in a minute.", 504);
  return { url: output[0], credits };
}

export async function makeSteps(key: string, photo: string, steps: Step[]) {
  const result = { url: photo, credits: 0 };
  const kept: Record<number, string> = {};
  for (let at = 0; at < steps.length;) {
    const end = endOf(steps, at);
    const template = end > at ? await templateFor(key, steps.slice(at, end + 1)) : "";
    const step = steps[at];
    const what = template ? { template_id: template } : { model_name: step.model, ...step.inputs };
    const { url, credits } = await makeOne(key, { ...what, ...picturesFor(step, result.url, kept) });
    at = (template ? end : at) + 1;
    kept[at - 1] = url;
    result.url = url;
    result.credits += credits;
  }
  return result;
}
