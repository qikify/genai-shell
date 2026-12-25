import { patient } from "../../patient";

export const scopes = ["write_files", "write_products"];
export const maxDuration = 60;

const ATTACH = `
  mutation AttachImage($files: [FileUpdateInput!]!) {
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
    const { fileId, productId } = await request.json();
    const { fileUpdate } = await patient(() =>
      shopify.graphql(ATTACH, { files: [{ id: fileId, referencesToAdd: [productId] }] }),
    );
    const refused = fileUpdate.userErrors[0];
    if (refused) return Response.json({ error: refused.message }, { status: 422 });
    return Response.json({ ok: true });
  },
};
