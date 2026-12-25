import { MODELS } from "../../models";
import { patient } from "../../patient";
import type { Automatic } from "../../records";

export const scopes = ["read_products"];
export const maxDuration = 60;

const SHOP = `query Shop { shop { id } }`;

const KEEP = `
  mutation Keep($metafields: [MetafieldsSetInput!]!) {
    metafieldsSet(metafields: $metafields) {
      metafields { id }
      userErrors { field message }
    }
  }
`;

export default {
  async fetch(request: Request, env: BackendFunctionEnv): Promise<Response> {
    if (env.execution !== "request" || env.caller.kind !== "staff") {
      return Response.json({ error: "Only staff can change this." }, { status: 403 });
    }
    const { on, look }: Automatic = await request.json();
    if (on && !MODELS.some((entry) => entry.id === look?.model)) {
      return Response.json({ error: "Choose a model." }, { status: 422 });
    }
    const { shop } = await patient(() => shopify.graphql(SHOP));
    const { metafieldsSet } = await patient(() =>
      shopify.graphql(KEEP, {
        metafields: [
          {
            ownerId: shop.id,
            namespace: "$app",
            key: "imgh-automatic",
            type: "json",
            value: JSON.stringify({ on: on === true, look }),
          },
        ],
      }),
    );
    const refused = metafieldsSet.userErrors[0];
    if (refused) return Response.json({ error: refused.message }, { status: 422 });
    return Response.json({ ok: true });
  },
};
