import { MODELS, MOST_PHOTOS, START, type Choices } from "../../models";

export const scopes = ["write_files"];
export const allowedHosts = ["api.imagenhub.ai"];
export const secrets = ["IMAGENHUB_API_KEY"];
export const maxDuration = 120;

const API = "https://api.imagenhub.ai/api";

const SAVE = `
  mutation SaveImage($files: [FileCreateInput!]!) {
    fileCreate(files: $files) {
      files { id }
      userErrors { field message }
    }
  }
`;

const SAVED = `
  query SavedImage($id: ID!) {
    node(id: $id) {
      ... on MediaImage { id fileStatus image { url } }
    }
  }
`;

interface Task {
  id: string;
  status: "created" | "processing" | "success" | "error";
  output: (string | null)[];
  error: { type: string; message: string } | null;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function fail(message: string, status: number): Response {
  return Response.json({ error: message }, { status });
}

export default {
  async fetch(request: Request, env: BackendFunctionEnv & { IMAGENHUB_API_KEY: string }): Promise<Response> {
    if (env.execution !== "request" || env.caller.kind !== "staff") {
      return fail("Only staff can make images.", 403);
    }

    const body = await request.json();
    const model = MODELS.find((entry) => entry.id === body.model);
    if (!model) return fail("Choose a model.", 422);

    const photos: string[] = Array.isArray(body.photos) ? body.photos.slice(0, MOST_PHOTOS).map(String) : [];
    if (photos.some((url) => !url.startsWith("https://cdn.shopify.com/"))) {
      return fail("Choose photos from this store.", 422);
    }
    const run = photos.length > 0 ? model.edit : model.make;
    if (!run) return fail("Add a photo first.", 422);

    const text = String(body.prompt ?? "").trim();
    if (model.prompt && text.length < 3) return fail("Write a prompt first.", 422);

    const choices: Choices = { ...START, ...body.choices };
    const inputs: Record<string, { type: string; content: unknown }> = {};
    if (model.prompt) inputs.prompt = { type: "string", content: text };
    if (photos.length > 0) inputs.image_urls = { type: "image", content: photos };
    if (!model.prompt && body.trim === true) inputs.trim = { type: "boolean", content: true };
    for (const [field, value] of Object.entries(run.inputs(choices))) {
      inputs[field] = { type: "string", content: value };
    }

    const headers = {
      Authorization: `Bearer ${env.IMAGENHUB_API_KEY}`,
      Accept: "application/json",
      "Content-Type": "application/json",
    };

    let reply: Response;
    try {
      reply = await fetch(`${API}/process`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          model_name: run.name,
          ...inputs,
          sync: true,
          metadata: { source: "shopify-shell" },
        }),
      });
    } catch (error) {
      return fail(`Could not reach ImagenHub: ${String(error)}`, 502);
    }

    let answer = await reply.json().catch(() => null);
    if (reply.status === 401) return fail("ImagenHub did not accept the API key.", 401);
    if (!reply.ok) return fail(answer?.message ?? `ImagenHub replied ${reply.status}.`, 502);

    let task: Task = answer.data ?? answer;
    for (let i = 0; i < 12 && (task.status === "created" || task.status === "processing"); i++) {
      await wait(3000);
      answer = await (await fetch(`${API}/tasks/${task.id}`, { headers })).json();
      task = answer.data ?? answer;
    }

    if (task.status === "error") return fail(task.error?.message ?? "The image failed.", 502);
    const output = task.output?.[0];
    if (!output) return fail("The image is still being made. Try again in a minute.", 504);

    const { fileCreate } = await shopify.graphql(SAVE, {
      files: [
        {
          originalSource: output,
          contentType: "IMAGE",
          alt: model.prompt ? text.slice(0, 200) : "Product on a clear background",
        },
      ],
    });
    const refused = fileCreate.userErrors[0];
    if (refused) return fail(refused.message, 422);

    const id = fileCreate.files[0].id;
    for (let i = 0; i < 15; i++) {
      const { node } = await shopify.graphql(SAVED, { id });
      if (node?.image?.url) return Response.json({ id, url: node.image.url });
      if (node?.fileStatus === "FAILED") return fail("Shopify could not save the image.", 502);
      await wait(1000);
    }
    return fail("The image is saved in Files, but Shopify is still preparing it.", 504);
  },
};
