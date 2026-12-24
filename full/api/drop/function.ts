import { MOST_AT_ONCE, TYPE } from "../../records";

export const scopes = ["write_metaobjects"];
export const maxDuration = 60;

const FIND = `
  query Find($handle: MetaobjectHandleInput!) {
    metaobjectByHandle(handle: $handle) { id }
  }
`;

const DROP = `
  mutation Drop($id: ID!) {
    metaobjectDelete(id: $id) {
      deletedId
      userErrors { field message }
    }
  }
`;

export default {
  async fetch(request: Request, env: BackendFunctionEnv): Promise<Response> {
    if (env.execution !== "request" || env.caller.kind !== "staff") {
      return Response.json({ error: "Only staff can drop images." }, { status: 403 });
    }
    const { handles } = await request.json();
    await Promise.all(
      handles.slice(0, MOST_AT_ONCE).map(async (handle: string) => {
        const { metaobjectByHandle } = await shopify.graphql(FIND, { handle: { type: TYPE, handle } });
        if (metaobjectByHandle) await shopify.graphql(DROP, { id: metaobjectByHandle.id });
      }),
    );
    return Response.json({ ok: true });
  },
};
