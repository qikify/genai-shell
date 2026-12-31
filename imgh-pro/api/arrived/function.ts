import { send } from "../../imagenhub";
import { keepRun } from "../../records";
import { settings } from "../../settings";
import { isLight, isSmall, standsUp } from "../../tools";
import { MOST_A_DAY, readWork, runsAlone, shotFor, type Run, type Work } from "../../work";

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
    shop { automatic: metafield(namespace: "$app", key: "imgh-automatic") { value } }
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
    product(id: $id) {
      title
      productType
      media(first: 1) { nodes { preview { image { url width height } } } }
    }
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

    const work: Work | null = await shopify.durable.step("rule", async () => {
      const { shop } = await shopify.graphql(RULE);
      const rule = JSON.parse(shop.automatic?.value ?? '{"on":false}');
      const read = readWork(rule.work);
      // Without the switch on the page staff could not turn it off, so it must not spend credits then.
      return rule.on && settings.newProducts && read && runsAlone(read) ? read : null;
    });
    if (!work) return Response.json({ skipped: true });

    const product = await shopify.durable.step({ name: "photo", retry: { maxAttempts: 8 } }, async () => {
      const { product } = await shopify.graphql(PRODUCT, { id });
      const image = product?.media.nodes[0]?.preview?.image;
      if (!image?.url) throw new shopify.durable.TransientError("No photo yet", { retryAfterMs: 30000 });
      const title = String(product.title);
      const stands = standsUp(title, String(product.productType ?? ""));
      const { width: wide, height: tall } = image;
      // Nobody has looked at this photo, so it gets the way that also works on a table or a shelf.
      const known = { busy: true, small: isSmall(wide, tall), light: isLight(wide, tall) };
      const asked = { title, stands, ...known, wide, tall };
      return { photo: String(image.url), asked };
    });

    if (!(await shopify.durable.step("claim", () => claim(id)))) return Response.json({ skipped: true });

    const run: Run = await shopify.durable.step("keep", async () => {
      const shots = [shotFor("a1", id, product.photo, product.asked)];
      const fresh: Run = { handle: crypto.randomUUID(), at: Date.now(), origin: "new", work, shots };
      await keepRun(fresh);
      return fresh;
    });
    await shopify.durable.step({ name: "send", retry: { maxAttempts: 1 } }, async () => {
      await send(env.IMAGENHUB_API_KEY, run);
      if (run.shots[0].state === "failed") await keepRun(run);
    });
    return Response.json({ started: true });
  },
};
