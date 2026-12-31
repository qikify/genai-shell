import { patient } from "../../patient";

export const scopes = ["read_products"];
export const maxDuration = 60;

const MOST = 50;
const COLOR = /^(colou?rs?|colou?rway|couleur|farbe|kleur|colore|cor|màu( sắc)?|カラー|色|颜色)$/i;

const OPTIONS = `
  query Options($ids: [ID!]!) {
    nodes(ids: $ids) { ... on Product { options { name values } } }
  }
`;

export default {
  async fetch(request: Request, env: BackendFunctionEnv): Promise<Response> {
    if (env.execution !== "request" || env.caller.kind !== "staff") {
      return Response.json({ error: "Only staff can see the products." }, { status: 403 });
    }
    const { products } = await request.json();
    const ids = (Array.isArray(products) ? products : [])
      .map(String)
      .filter((id) => /^gid:\/\/shopify\/Product\/\d+$/.test(id))
      .slice(0, MOST);
    if (ids.length === 0) return Response.json({ colors: [] });
    const { nodes } = await patient(() => shopify.graphql(OPTIONS, { ids }));
    const colors: string[] = nodes
      .flatMap((node: any) => node?.options ?? [])
      .filter((option: any) => COLOR.test(String(option.name).trim()))
      .flatMap((option: any) => option.values);
    return Response.json({ colors: [...new Set(colors)] });
  },
};
