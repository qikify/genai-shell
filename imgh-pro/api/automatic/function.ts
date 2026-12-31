import { patient } from "../../patient";
import { readWork, runsAlone } from "../../work";

export const scopes = ["read_products"];
export const maxDuration = 60;

const SHOP = `query Shop { shop { id } }`;

const KEEP = `
  mutation KeepRule($metafields: [MetafieldsSetInput!]!) {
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
    const body = await request.json();
    const on = body.on === true;
    const work = readWork(body.work);
    if (on && !(work && runsAlone(work)))
      return Response.json(
        { error: "Choose something that needs no answer for each product." },
        { status: 422 },
      );
    const { shop } = await patient(() => shopify.graphql(SHOP));
    const { metafieldsSet } = await patient(() =>
      shopify.graphql(KEEP, {
        metafields: [
          {
            ownerId: shop.id,
            namespace: "$app",
            key: "imgh-automatic",
            type: "json",
            value: JSON.stringify({ on, work }),
          },
        ],
      }),
    );
    const refused = metafieldsSet.userErrors[0];
    if (refused) return Response.json({ error: refused.message }, { status: 422 });
    return Response.json({ ok: true });
  },
};
