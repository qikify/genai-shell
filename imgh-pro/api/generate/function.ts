import { given, makeOne, reasonOf, Refused, runSteps } from "../../imagenhub";
import { MODELS, MOST_PHOTOS, START, type Choices } from "../../models";
import { kitOf } from "../../settings";
import { finishSteps, photos, readFinish, sharpenSteps, text } from "../../tools";

export const allowedHosts = ["api.imagenhub.ai"];
export const secrets = ["IMAGENHUB_API_KEY"];
export const maxDuration = 240;

const OURS = /^https:\/\/cdn\.(shopify\.com|imagenhub\.ai)\//;

function readPhotos(raw: unknown): string[] {
  const urls = Array.isArray(raw) ? raw.slice(0, MOST_PHOTOS).map(String) : [];
  if (urls.some((url) => !OURS.test(url))) throw new Refused("Choose photos from this store.", 422);
  return urls;
}

function wordsBody(body: any, urls: string[]): object {
  const model = MODELS.find((entry) => entry.id === body.model && entry.prompt);
  const words = String(body.words ?? "").trim();
  if (!model) throw new Refused("Choose a model.", 422);
  if (words.length < 3) throw new Refused("Say what to change first.", 422);
  const run = urls.length > 0 ? model.edit : model.make;
  if (!run) throw new Refused("This model needs a photo.", 422);
  const choices: Choices = { ...START, ...body.choices };
  return {
    model_name: run.name,
    ...given(run.inputs(choices)),
    prompt: text(words.slice(0, 4000)),
    ...(urls.length > 0 && { image_urls: photos(urls) }),
  };
}

export default {
  async fetch(request: Request, env: BackendFunctionEnv & { IMAGENHUB_API_KEY: string }): Promise<Response> {
    if (env.execution !== "request" || env.caller.kind !== "staff") {
      return Response.json({ error: "Only staff can make images." }, { status: 403 });
    }
    const key = env.IMAGENHUB_API_KEY;
    const body = await request.json();
    const kit = kitOf(body.use);
    try {
      const urls = readPhotos(body.photos);
      if (body.tool === "words") return Response.json(await makeOne(key, wordsBody(body, urls), kit.id));
      if (urls.length === 0) throw new Refused("Choose a photo first.", 422);
      const steps = body.tool === "sharpen" ? sharpenSteps() : finishSteps(readFinish(body.finish));
      return Response.json(await runSteps(key, urls[0], steps, kit.id));
    } catch (error) {
      if (error instanceof Refused)
        return Response.json({ error: reasonOf(error) }, { status: error.status });
      throw error;
    }
  },
};
