import { patient } from "../../patient";
import { MOST_AT_ONCE, setImage, TYPE } from "../../records";

export const scopes = ["write_products", "write_files", "write_metaobjects"];
export const maxDuration = 120;

const ENTRY = `
  query Entry($handle: MetaobjectHandleInput!) {
    metaobjectByHandle(handle: $handle) {
      image: field(key: "image") { value }
      product: field(key: "product") { value }
      state: field(key: "state") { value }
    }
  }
`;

const ATTACH = `
  mutation AttachImages($files: [FileUpdateInput!]!) {
    fileUpdate(files: $files) {
      files { id }
      userErrors { field message }
    }
  }
`;

export default {
  async fetch(request: Request, env: BackendFunctionEnv): Promise<Response> {
    if (env.execution !== "request" || env.caller.kind !== "staff") {
      return Response.json({ error: "Only staff can change products." }, { status: 403 });
    }
    const body = await request.json();
    const handles: string[] = Array.isArray(body.handles)
      ? body.handles.slice(0, MOST_AT_ONCE).map(String)
      : [];
    const found = await Promise.all(
      handles.map(async (handle) => {
        const { metaobjectByHandle: entry } = await patient(() =>
          shopify.graphql(ENTRY, { handle: { type: TYPE, handle } }),
        );
        const file = entry?.image?.value;
        const product = entry?.product?.value;
        return file && product && entry.state?.value === "ready" ? [{ handle, file, product }] : [];
      }),
    );
    const entries = found.flat();
    if (entries.length === 0) return Response.json({ error: "Nothing to add." }, { status: 422 });
    const { fileUpdate } = await patient(() =>
      shopify.graphql(ATTACH, {
        files: entries.map((entry) => ({ id: entry.file, referencesToAdd: [entry.product] })),
      }),
    );
    const refused = fileUpdate.userErrors[0];
    if (refused) return Response.json({ error: refused.message }, { status: 422 });
    await Promise.all(entries.map((entry) => setImage(entry.handle, { state: "added" })));
    return Response.json({ added: entries.length });
  },
};
