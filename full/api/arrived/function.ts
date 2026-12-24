import { MOST_A_DAY, setImage, type Automatic } from "../../records";

export const callable = false;
export const scopes = ["read_products", "write_metaobjects"];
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

const PHOTO = `
  query Photo($id: ID!) {
    product(id: $id) { media(first: 1) { nodes { preview { image { url } } } } }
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
  async fetch(request: Request, env: BackendFunctionEnv): Promise<Response> {
    if (env.caller.kind !== "event") return new Response("Expected a new product.", { status: 400 });
    const body = await request.json();
    const id: string = body.data.product.id;
    const handle = `new-${id.split("/").pop()}`;

    const look = await shopify.durable.step("rule", async () => {
      const { shop } = await shopify.graphql(RULE);
      const rule: Automatic = JSON.parse(shop.automatic?.value ?? '{"on":false,"look":null}');
      return rule.on ? rule.look : null;
    });
    if (!look) return Response.json({ skipped: true });

    const photo = await shopify.durable.step({ name: "photo", retry: { maxAttempts: 8 } }, async () => {
      const { product } = await shopify.graphql(PHOTO, { id });
      const url: string | undefined = product?.media.nodes[0]?.preview?.image?.url;
      if (!url) throw new shopify.durable.TransientError("No photo yet", { retryAfterMs: 30000 });
      return url;
    });

    if (!(await shopify.durable.step("claim", () => claim(id)))) return Response.json({ skipped: true });

    await shopify.durable.step("queue", () =>
      setImage(handle, {
        product: id,
        before: photo,
        state: "waiting",
        origin: "new",
        look: JSON.stringify(look),
        problem: "",
      }),
    );
    await shopify.durable.step("start", () =>
      shopify.scheduleRun("/api/work", { runKey: handle, args: { handle } }),
    );
    return Response.json({ started: true });
  },
};
