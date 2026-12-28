import { patient } from "../../patient";
import { isUse } from "../../settings";

export const scopes = ["read_products"];
export const maxDuration = 60;

const SHOP = `query Shop { shop { id } }`;

const KEEP = `
  mutation KeepUse($metafields: [MetafieldsSetInput!]!) {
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
    const { use } = await request.json();
    if (!isUse(use)) return Response.json({ error: "Choose what to make first." }, { status: 422 });
    const { shop } = await patient(() => shopify.graphql(SHOP));
    const { metafieldsSet } = await patient(() =>
      shopify.graphql(KEEP, {
        metafields: [
          {
            ownerId: shop.id,
            namespace: "$app",
            key: "imgh-use",
            type: "single_line_text_field",
            value: use,
          },
        ],
      }),
    );
    const refused = metafieldsSet.userErrors[0];
    if (refused) return Response.json({ error: refused.message }, { status: 422 });
    return Response.json({ ok: true });
  },
};
