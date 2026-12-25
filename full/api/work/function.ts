import { runModel, savedUrl, saveImage } from "../../imagenhub";
import { setImage } from "../../records";
import { failEntry, findEntry, mayPass, PAGE_FIRST, takeEntry } from "../../turn";

export const callable = false;
export const scopes = ["read_products", "write_files", "write_metaobjects"];
export const allowedHosts = ["api.imagenhub.ai"];
export const secrets = ["IMAGENHUB_API_KEY"];
export const maxDuration = 180;

async function settle<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (mayPass(error)) throw error;
    throw new shopify.durable.PermanentError((error as Error).message);
  }
}

export default {
  async fetch(request: Request, env: BackendFunctionEnv & { IMAGENHUB_API_KEY: string }): Promise<Response> {
    const { handle } = await request.json();
    try {
      const order = await shopify.durable.step({ name: "turn", retry: { maxAttempts: 10 } }, async () => {
        const entry = await findEntry(handle);
        if (entry?.state !== "waiting" && entry?.state !== "making") return null;
        const left = PAGE_FIRST - entry.age;
        if (left > 0) {
          throw new shopify.durable.TransientError("The page has it first.", { retryAfterMs: left + 5000 });
        }
        return settle(() => takeEntry(handle, entry));
      });
      if (!order) return Response.json({ skipped: true });

      const output = await shopify.durable.step({ name: "make", retry: { maxAttempts: 2 } }, () =>
        settle(() => runModel(env.IMAGENHUB_API_KEY, order)),
      );
      const id = await shopify.durable.step("save", () =>
        saveImage(output, order.prompt || "Product on a clear background"),
      );
      await shopify.durable.step("show", async () => {
        await savedUrl(id);
        await setImage(handle, { image: id, state: "ready" });
      });
      return Response.json({ id });
    } catch (error) {
      return Response.json({ error: await shopify.durable.step("fail", () => failEntry(handle, error)) });
    }
  },
};
