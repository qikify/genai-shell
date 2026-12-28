import { finishSteps, FIXES, photos, text, type Given, type Inputs, type Step } from "./tools";
import { modelOf, PRODUCT, type Run, type Shot, type Work } from "./work";

const API = "https://api.imagenhub.ai/api";
const AT_ONCE = 10;
const KEEP_IT =
  "Keep the product exactly as it is in the photo: same shape, colors, material, text and details.";

export const RETIRED = /^openai\/gpt-image-1(\.5|-mini)?(\/|$)/;

export class Refused extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export interface Found {
  done: boolean;
  output: string[];
  problem: string;
  credits: number;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const reasonOf = (error: unknown) =>
  (error instanceof Error ? error.message : String(error)).slice(0, 300);

function refusal(status: number, answer: any): Refused {
  if (status === 401) {
    return new Refused(
      "ImagenHub did not accept this app's API key. Check it, or create a new one in ImagenHub.",
      401,
    );
  }
  if (String(answer?.type).endsWith("/insufficient-credits")) {
    return new Refused(
      `Not enough ImagenHub credits: this needs ${answer.cost} and you have ${answer.balance}.`,
      403,
    );
  }
  const said = answer?.detail ?? answer?.message ?? answer?.error?.message;
  return new Refused(
    said ? String(said) : "ImagenHub could not do this. Try again in a minute.",
    status < 500 ? status : 502,
  );
}

export async function ask(key: string, path: string, body?: object): Promise<any> {
  let reply: Response;
  try {
    reply = await fetch(`${API}${path}`, {
      method: body ? "POST" : "GET",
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
  if (!reply.ok) throw refusal(reply.status, answer);
  return answer;
}

const labels = (kit: string, more: Record<string, string> = {}) => ({
  source: "shopify-shell",
  kit,
  ...more,
});

const filled = (values: Record<string, string>, title: string) =>
  Object.fromEntries(
    Object.entries(values).map(([name, value]) => [name, value.replaceAll(PRODUCT, title || "the product")]),
  );

export const given = (inputs: Record<string, string>): Inputs =>
  Object.fromEntries(Object.entries(inputs).map(([name, value]): [string, Given] => [name, text(value)]));

export const stepsOf = (work: Work): Step[] => (work.kind === "match" ? finishSteps(work.finish) : []);

export const labelOf = (shot: Shot, step = shot.step ?? 0) => (step > 0 ? `${shot.key}.${step}` : shot.key);

function orderFor(run: Run, shot: Shot, kit: string): { path: string; body: object } {
  const { work } = run;
  const metadata = labels(kit, { run: run.handle, shot: labelOf(shot) });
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
  const photo = { image_urls: photos([shot.before]) };
  if (work.kind === "template") {
    const _variables = filled(work.values, shot.title);
    return { path: "/process", body: { template_id: work.id, _variables, ...photo, metadata } };
  }
  if (work.kind === "fix") {
    const step = FIXES[work.id].step(work.color);
    return { path: "/process", body: { model_name: step.model, ...step.inputs, ...photo, metadata } };
  }
  if (work.kind === "match") {
    const step = stepsOf(work)[shot.step ?? 0];
    const image_urls = photos([shot.made || shot.before]);
    return { path: "/process", body: { model_name: step.model, ...step.inputs, image_urls, metadata } };
  }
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
      ...photo,
      metadata,
    },
  };
}

export async function send(
  key: string,
  run: Run,
  kit: string,
  shots = run.shots.filter((shot) => shot.state === "making"),
): Promise<void> {
  const line = [...shots];
  let stop = "";
  const lose = (shot: Shot, problem: string) => Object.assign(shot, { state: "failed", problem });
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let shot = line.shift(); shot; shot = line.shift()) {
        if (stop) {
          lose(shot, stop);
          continue;
        }
        try {
          const { path, body } = orderFor(run, shot, kit);
          await ask(key, path, body);
        } catch (error) {
          const status = error instanceof Refused ? error.status : 502;
          if (status === 502) continue;
          lose(shot, reasonOf(error));
          if (status !== 422) stop = shot.problem;
        }
      }
    }),
  );
}

const links = (output: (string | null)[] | null) =>
  (output ?? []).filter((url): url is string => Boolean(url));

const ofTask = (task: any): Found => ({
  done: task.status === "success" || task.status === "error",
  output: links(task.output),
  problem: task.status === "error" ? (task.error?.message ?? "This one did not work.") : "",
  credits: task.total_credit_cost ?? 0,
});

const ofRun = (run: any): Found => ({
  done: run.status !== "running",
  output: links(run.output),
  problem: run.status === "succeeded" ? "" : (run.error?.message ?? "This one was stopped."),
  credits: run.credits ?? 0,
});

export async function lookUp(key: string, run: Run): Promise<Map<string, Found>> {
  const wanted = new Set(run.shots.filter((shot) => shot.state === "making").map((shot) => labelOf(shot)));
  let missing = wanted.size;
  const found = new Map<string, Found>();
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

export async function makeOne(
  key: string,
  body: object,
  kit: string,
): Promise<{ url: string; credits: number }> {
  let { data: task } = await ask(key, "/process", { ...body, sync: true, metadata: labels(kit) });
  for (let i = 0; i < 30 && !ofTask(task).done; i++) {
    await wait(2000);
    ({ data: task } = await ask(key, `/tasks/${task.id}`));
  }
  const { done, output, problem, credits } = ofTask(task);
  if (problem) throw new Refused(problem, 422);
  if (!done || !output[0]) throw new Refused("This is taking longer than usual. Try again in a minute.", 504);
  return { url: output[0], credits };
}

export async function runSteps(key: string, photo: string, steps: Step[], kit: string) {
  const result = { url: photo, credits: 0 };
  for (const step of steps) {
    const body = { model_name: step.model, ...step.inputs, image_urls: photos([result.url]) };
    const { url, credits } = await makeOne(key, body, kit);
    result.url = url;
    result.credits += credits;
  }
  return result;
}
