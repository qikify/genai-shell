import { readOrder, Refused, runModel, savedUrl, saveImage } from "../../imagenhub";
import type { Look } from "../../look";
import { setImage, TYPE, wordsFor } from "../../records";

export const callable = false;
export const scopes = ["read_products", "write_files", "write_metaobjects"];
export const allowedHosts = ["api.imagenhub.ai"];
export const secrets = ["IMAGENHUB_API_KEY"];
export const maxDuration = 180;

const ENTRY = `
  query Entry($handle: MetaobjectHandleInput!) {
    metaobjectByHandle(handle: $handle) {
      before: field(key: "before") { value }
      look: field(key: "look") { value }
      product: field(key: "product") {
        reference { ... on Product { id title productType } }
      }
    }
  }
`;

export default {
  async fetch(request: Request, env: BackendFunctionEnv & { IMAGENHUB_API_KEY: string }): Promise<Response> {
    const { handle } = await request.json();
    try {
      const order = await shopify.durable.step("read", async () => {
        const { metaobjectByHandle: entry } = await shopify.graphql(ENTRY, {
          handle: { type: TYPE, handle },
        });
        const product = entry?.product?.reference;
        if (!product) return null;
        const look: Look = JSON.parse(entry.look.value);
        await setImage(handle, { state: "making" });
        return readOrder({
          model: look.model,
          prompt: wordsFor(look, { id: product.id, title: product.title, type: product.productType }),
          photos: [entry.before.value],
          choices: look.choices,
          trim: look.trim,
        });
      });
      if (!order) return Response.json({ gone: true });

      const output = await shopify.durable.step({ name: "make", retry: { maxAttempts: 2 } }, async () => {
        try {
          return await runModel(env.IMAGENHUB_API_KEY, order);
        } catch (error) {
          if (error instanceof Refused && error.status !== 502 && error.status !== 429) {
            throw new shopify.durable.PermanentError(error.message);
          }
          throw error;
        }
      });
      const id = await shopify.durable.step("save", () =>
        saveImage(output, order.prompt || "Product on a clear background"),
      );
      await shopify.durable.step("show", async () => {
        await savedUrl(id);
        await setImage(handle, { image: id, state: "ready" });
      });
      return Response.json({ id });
    } catch (error) {
      const message = error instanceof Refused || error instanceof Error ? error.message : String(error);
      await shopify.durable.step("fail", () =>
        setImage(handle, { state: "failed", problem: message.slice(0, 200) }),
      );
      return Response.json({ error: message });
    }
  },
};
