import type { Look } from "../../look";
import { MODELS } from "../../models";
import { MOST_AT_ONCE, setImage, type Origin } from "../../records";

export const scopes = ["write_metaobjects"];
export const maxDuration = 120;

interface Item {
  handle: string;
  product: string;
  before: string;
  origin: Origin;
}

export default {
  async fetch(request: Request, env: BackendFunctionEnv): Promise<Response> {
    if (env.execution !== "request" || env.caller.kind !== "staff") {
      return Response.json({ error: "Only staff can make images." }, { status: 403 });
    }
    const body: { look: Look; items: Item[] } = await request.json();
    if (!MODELS.some((entry) => entry.id === body.look?.model)) {
      return Response.json({ error: "Choose a model." }, { status: 422 });
    }
    const items = (Array.isArray(body.items) ? body.items : []).filter(
      (item) =>
        /^[a-z0-9-]{8,60}$/.test(item.handle) &&
        item.product.startsWith("gid://shopify/Product/") &&
        item.before.startsWith("https://cdn.shopify.com/"),
    );
    if (items.length === 0 || items.length > MOST_AT_ONCE) {
      return Response.json({ error: `Choose 1 to ${MOST_AT_ONCE} photos.` }, { status: 422 });
    }
    await Promise.all(
      items.map(async (item) => {
        await setImage(item.handle, {
          product: item.product,
          before: item.before,
          state: "waiting",
          origin: item.origin === "new" ? "new" : "bulk",
          look: JSON.stringify(body.look),
          problem: "",
        });
        await shopify.scheduleRun("/api/work", {
          runKey: `${item.handle}-${Date.now()}`,
          args: { handle: item.handle },
        });
      }),
    );
    return Response.json({ started: items.length });
  },
};
