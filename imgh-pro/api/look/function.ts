import { patient } from "../../patient";
import { readFinish } from "../../tools";

export const scopes = ["read_products"];
export const maxDuration = 60;

const SHOP = `query Shop { shop { id } }`;

const KEEP = `
  mutation KeepLook($metafields: [MetafieldsSetInput!]!) {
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
    const { look } = await request.json();
    const { shop } = await patient(() => shopify.graphql(SHOP));
    const { metafieldsSet } = await patient(() =>
      shopify.graphql(KEEP, {
        metafields: [
          {
            ownerId: shop.id,
            namespace: "$app",
            key: "imgh-look",
            type: "json",
            value: JSON.stringify(readFinish(look)),
          },
        ],
      }),
    );
    const refused = metafieldsSet.userErrors[0];
    if (refused) return Response.json({ error: refused.message }, { status: 422 });
    return Response.json({ ok: true });
  },
};
