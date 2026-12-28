import { addToProducts, lookAt, saveImages } from "../../files";

export const scopes = ["write_files", "write_products"];
export const maxDuration = 90;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function shown(file: string): Promise<string> {
  for (let i = 0; i < 20; i++) {
    const saved = (await lookAt([file])).get(file);
    if (saved?.state === "ready") return saved.url;
    if (saved?.state === "failed") throw new Error("Shopify could not save this image. It may be too large.");
    await wait(1000);
  }
  throw new Error("The image is saved in Files, but Shopify is still preparing it.");
}

export default {
  async fetch(request: Request, env: BackendFunctionEnv): Promise<Response> {
    if (env.execution !== "request" || env.caller.kind !== "staff") {
      return Response.json({ error: "Only staff can save images." }, { status: 403 });
    }
    const body = await request.json();
    const url = String(body.url);
    const product = body.product ? String(body.product) : "";
    if (!url.startsWith("https://cdn.imagenhub.ai/") || !/^(gid:\/\/shopify\/Product\/\d+)?$/.test(product)) {
      return Response.json({ error: "Choose an image made here." }, { status: 422 });
    }
    try {
      const [saved] = body.file
        ? [{ value: String(body.file) }]
        : await saveImages([{ url, alt: String(body.alt ?? "") }]);
      if ("problem" in saved) return Response.json({ error: saved.problem }, { status: 422 });
      const file = saved.value;
      const link = await shown(file);
      if (product) {
        const [added] = await addToProducts([{ file, product }], body.first === true);
        if ("problem" in added) return Response.json({ error: added.problem }, { status: 422 });
      }
      return Response.json({ file, url: link });
    } catch (error) {
      return Response.json(
        { error: error instanceof Error ? error.message : String(error) },
        { status: 502 },
      );
    }
  },
};
