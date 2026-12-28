import { send } from "../../imagenhub";
import { keepRun } from "../../records";
import { kitOf } from "../../settings";
import { MOST_A_DAY, readWork, shotFor, type Run } from "../../work";

export const callable = false;
export const scopes = ["read_products", "write_metaobjects"];
export const allowedHosts = ["api.imagenhub.ai"];
export const secrets = ["IMAGENHUB_API_KEY"];
export const maxDuration = 120;

interface Claim {
  id: string;
  at: number;
}

const RULE = `
  query Rule {
    shop {
      automatic: metafield(namespace: "$app", key: "imgh-automatic") { value }
      use: metafield(namespace: "$app", key: "imgh-use") { value }
    }
  }
`;

const CLAIMED = `
  query Claimed {
    shop {
      id
      claimed: metafield(namespace: "$app", key: "imgh-claimed") { value compareDigest }
    }
  }
`;

const CLAIM = `
  mutation Claim($metafields: [MetafieldsSetInput!]!) {
    metafieldsSet(metafields: $metafields) {
      metafields { id }
      userErrors { code message }
    }
  }
`;

const PRODUCT = `
  query NewProduct($id: ID!) {
    product(id: $id) { title media(first: 1) { nodes { preview { image { url } } } } }
  }
`;

const DAY = 24 * 60 * 60 * 1000;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function claim(id: string): Promise<boolean> {
  for (let i = 0; i < 20; i++) {
    const { shop } = await shopify.graphql(CLAIMED);
    const now = Date.now();
    const claims: Claim[] = JSON.parse(shop.claimed?.value ?? "[]");
    const recent = claims.filter((entry) => now - entry.at < 2 * DAY);
    const today = recent.filter((entry) => now - entry.at < DAY);
    if (today.length >= MOST_A_DAY || recent.some((entry) => entry.id === id)) return false;
    const { metafieldsSet } = await shopify.graphql(CLAIM, {
      metafields: [
        {
          ownerId: shop.id,
          namespace: "$app",
          key: "imgh-claimed",
          type: "json",
          value: JSON.stringify([...recent, { id, at: now }]),
          compareDigest: shop.claimed?.compareDigest ?? null,
        },
      ],
    });
    const refused = metafieldsSet.userErrors[0];
    if (!refused) return true;
    if (refused.code !== "STALE_OBJECT") throw new Error(refused.message);
    await wait(100 + Math.random() * 900);
  }
  throw new Error("Too many new products at once.");
}

export default {
  async fetch(request: Request, env: BackendFunctionEnv & { IMAGENHUB_API_KEY: string }): Promise<Response> {
    if (env.caller.kind !== "event") return new Response("Expected a new product.", { status: 400 });
    const body = await request.json();
    const id: string = body.data.product.id;

    const rule = await shopify.durable.step("rule", async () => {
      const { shop } = await shopify.graphql(RULE);
      const { on, work } = JSON.parse(shop.automatic?.value ?? '{"on":false}');
      const kit = kitOf(shop.use?.value);
      // A use without the switch must not spend credits: staff could not turn it off there.
      return { work: on && kit.newProducts ? readWork(work) : null, kit: kit.id };
    });
    const { work } = rule;
    if (!work) return Response.json({ skipped: true });

    const product = await shopify.durable.step({ name: "photo", retry: { maxAttempts: 8 } }, async () => {
      const { product } = await shopify.graphql(PRODUCT, { id });
      const photo: string | undefined = product?.media.nodes[0]?.preview?.image?.url;
      if (!photo) throw new shopify.durable.TransientError("No photo yet", { retryAfterMs: 30000 });
      return { title: String(product.title), photo };
    });

    if (!(await shopify.durable.step("claim", () => claim(id)))) return Response.json({ skipped: true });

    const run: Run = await shopify.durable.step("keep", async () => {
      const shots = [shotFor("a1", id, product.title, product.photo)];
      const fresh: Run = { handle: crypto.randomUUID(), at: Date.now(), origin: "new", work, shots };
      await keepRun(fresh);
      return fresh;
    });
    await shopify.durable.step({ name: "send", retry: { maxAttempts: 1 } }, async () => {
      await send(env.IMAGENHUB_API_KEY, run, rule.kit);
      if (run.shots[0].state === "failed") await keepRun(run);
    });
    return Response.json({ started: true });
  },
};
