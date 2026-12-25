import { MODELS, MOST_PHOTOS, START, type Choices } from "./models";
import { patient } from "./patient";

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

export interface Order {
  model: string;
  prompt: string;
  photos: string[];
  choices: Choices;
  trim: boolean;
}

export class Refused extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function readOrder(body: Record<string, unknown>): Order {
  const model = MODELS.find((entry) => entry.id === body.model);
  if (!model) throw new Refused("Choose a model.", 422);
  const photos = Array.isArray(body.photos) ? body.photos.slice(0, MOST_PHOTOS).map(String) : [];
  if (photos.some((url) => !url.startsWith("https://cdn.shopify.com/"))) {
    throw new Refused("Choose photos from this store.", 422);
  }
  if (photos.length === 0 && !model.make) throw new Refused("Add a photo first.", 422);
  const prompt = model.prompt ? String(body.prompt ?? "").trim() : "";
  if (model.prompt && prompt.length < 3) throw new Refused("Write a prompt first.", 422);
  return {
    model: model.id,
    prompt,
    photos,
    choices: { ...START, ...(body.choices as Partial<Choices>) },
    trim: !model.prompt && body.trim === true,
  };
}

export async function runModel(key: string, order: Order): Promise<string> {
  const model = MODELS.find((entry) => entry.id === order.model)!;
  const run = order.photos.length > 0 ? model.edit : model.make!;
  const inputs: Record<string, { type: string; content: unknown }> = {};
  if (model.prompt) inputs.prompt = { type: "string", content: order.prompt };
  if (order.photos.length > 0) inputs.image_urls = { type: "image", content: order.photos };
  if (order.trim) inputs.trim = { type: "boolean", content: true };
  for (const [field, value] of Object.entries(run.inputs(order.choices))) {
    inputs[field] = { type: "string", content: value };
  }

  const headers = {
    Authorization: `Bearer ${key}`,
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
    throw new Refused(`Could not reach ImagenHub: ${String(error)}`, 502);
  }

  let answer = await reply.json().catch(() => null);
  if (reply.status === 401) throw new Refused("ImagenHub did not accept the API key.", 401);
  if (!reply.ok) {
    throw new Refused(
      answer?.message ?? `ImagenHub replied ${reply.status}.`,
      reply.status < 500 ? reply.status : 502,
    );
  }

  let task: Task = answer.data ?? answer;
  for (let i = 0; i < 12 && (task.status === "created" || task.status === "processing"); i++) {
    await wait(3000);
    answer = await (await fetch(`${API}/tasks/${task.id}`, { headers })).json();
    task = answer.data ?? answer;
  }

  if (task.status === "error") throw new Refused(task.error?.message ?? "The image failed.", 502);
  const output = task.output?.[0];
  if (!output) throw new Refused("The image is still being made. Try again in a minute.", 504);
  return output;
}

export async function saveImage(url: string, alt: string): Promise<string> {
  const ending = new URL(url).pathname.match(/\.(png|jpe?g|webp)$/i)?.[0].toLowerCase();
  const filename = ending && `imagenhub-${crypto.randomUUID()}${ending}`;
  const { fileCreate } = await patient(() =>
    shopify.graphql(SAVE, {
      files: [{ originalSource: url, contentType: "IMAGE", alt: alt.slice(0, 200), filename }],
    }),
  );
  const refused = fileCreate.userErrors[0];
  if (refused) throw new Refused(refused.message, 422);
  return fileCreate.files[0].id;
}

export async function savedUrl(id: string): Promise<string> {
  for (let i = 0; i < 15; i++) {
    const { node } = await patient(() => shopify.graphql(SAVED, { id }));
    if (node?.image?.url) return node.image.url;
    if (node?.fileStatus === "FAILED") throw new Refused("Shopify could not save the image.", 502);
    await wait(1000);
  }
  throw new Refused("The image is saved in Files, but Shopify is still preparing it.", 504);
}
