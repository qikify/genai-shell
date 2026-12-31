import { answerFor, ask, OURS, Refused, RETIRED } from "../../imagenhub";
import { isUuid } from "../../work";

export const allowedHosts = ["api.imagenhub.ai"];
export const secrets = ["IMAGENHUB_API_KEY"];
export const maxDuration = 60;

const TAKES_PHOTO =
  /(\/edit|\/style|-edit-|background|cutout|upscal|upscayl|image-edits|resize-image|vectorize|depth-map)/;
const MOST_PAGES = 3;

const STEP_CREDITS: Record<string, number> = {
  "imagenhub/remove-background": 2,
  "imagenhub/remove-background-on-color": 1,
  "imagenhub/resize-image": 1,
  "imagenhub/upscaler": 5,
  "imagenhub/gen-upscaler": 4,
  "imagenhub/facecutout": 5,
};

const EDIT_CREDITS: Record<string, number> = {
  resize: 0,
  auto_cropper: 1,
  alignment: 2,
  change_background: 2,
  add_shadow: 2,
};

const EDITS = "imagenhub/image-edits";

const plain = (value: any) => value?.content ?? value;

const stepCredits = (model: string, inputs: any): number | null =>
  model === EDITS ? (EDIT_CREDITS[plain(inputs?.action)] ?? null) : (STEP_CREDITS[model] ?? null);

// Null when a part of the price is not in the answer.
function creditsOf(entry: any): number | null {
  if (!("post_processing" in entry)) return null;
  const known = stepCredits(entry.model?.name, entry.default_inputs);
  // The list leaves the inputs out, and an edit's price depends on them.
  const base = known ?? (entry.model?.name === EDITS ? null : (entry.model?.credit_cost ?? null));
  const steps = (entry.post_processing ?? []).map((step: any) => stepCredits(step.model, step.params));
  if (base === null || steps.includes(null)) return null;
  return steps.reduce((sum: number, step: number) => sum + step, Number(base));
}

async function templates(key: string, ownership: "private" | "public") {
  const looks: object[] = [];
  for (let page = 1; page <= MOST_PAGES; page++) {
    const { data, meta } = await ask(key, `/templates?ownership=${ownership}&per_page=100&page=${page}`);
    for (const entry of data) {
      const model = String(entry.model?.name ?? "");
      if (!TAKES_PHOTO.test(model) || String(entry.name).startsWith(OURS)) continue;
      // ImagenHub's own styles are for everyone, so a retired one is only in the way.
      if (ownership === "public" && (RETIRED.test(model) || !entry.thumbnail)) continue;
      looks.push({
        kind: "template",
        id: entry.id,
        name: entry.name,
        about: entry.description ?? "",
        picture: entry.thumbnail ?? "",
        gone: RETIRED.test(model),
        credits: creditsOf(entry),
      });
    }
    if (page >= (meta?.last_page ?? 1)) break;
  }
  return looks;
}

async function workflows(key: string) {
  try {
    const { data } = await ask(key, "/workflows?per_page=50");
    return data
      .filter((entry: any) => entry.nodes.some((node: any) => node.type === "input"))
      .map((entry: any) => ({
        kind: "workflow",
        id: entry.id,
        name: entry.name,
        about: `Workflow, ${entry.steps_count === 1 ? "1 step" : `${entry.steps_count} steps`}`,
        picture: "",
        gone: false,
        credits: null,
      }));
  } catch (error) {
    if (error instanceof Refused && error.status !== 401) return [];
    throw error;
  }
}

async function template(key: string, id: string) {
  const { data } = await ask(key, `/templates/${id}`);
  const inputs = data.model?.input?.properties ?? data.model?.input ?? {};
  const { variable, rows = [] } = data.ref_image_map ?? {};
  return {
    takesPhoto: "image_urls" in inputs,
    credits: creditsOf({ ...data, post_processing: data.post_processing ?? null }),
    fields: (data.prompt_variables ?? []).map(({ name, default: usual }: any) => {
      const options = name === variable ? rows.map((row: any) => String(row.value)) : [];
      return { name, value: usual ?? options[0] ?? "", options };
    }),
  };
}

async function workflow(key: string, id: string) {
  const { data } = await ask(key, `/workflows/${id}`);
  const row = data.nodes.find((node: any) => node.type === "variables")?.rows?.[0] ?? {};
  return {
    takesPhoto: data.nodes.some((node: any) => node.type === "input"),
    credits: null,
    fields: Object.entries(row).map(([name, value]) => ({ name, value: String(value ?? ""), options: [] })),
  };
}

export default {
  async fetch(request: Request, env: BackendFunctionEnv & { IMAGENHUB_API_KEY: string }): Promise<Response> {
    if (env.execution !== "request" || env.caller.kind !== "staff") {
      return Response.json({ error: "Only staff can see the looks." }, { status: 403 });
    }
    const key = env.IMAGENHUB_API_KEY;
    const { kind, id, styles } = await request.json();
    try {
      if (kind && !isUuid(id)) return Response.json({ error: "Choose a look first." }, { status: 422 });
      if (kind === "template") return Response.json(await template(key, id));
      if (kind === "workflow") return Response.json(await workflow(key, id));
      if (styles === true) return Response.json({ looks: await templates(key, "public") });
      const [mine, flows] = await Promise.all([templates(key, "private"), workflows(key)]);
      return Response.json({ looks: [...flows, ...mine] });
    } catch (error) {
      if (error instanceof Refused) return answerFor(error);
      throw error;
    }
  },
};
