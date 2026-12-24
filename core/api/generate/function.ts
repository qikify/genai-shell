import { readOrder, Refused, runModel, savedUrl, saveImage } from "../../imagenhub";

export const scopes = ["write_files"];
export const allowedHosts = ["api.imagenhub.ai"];
export const secrets = ["IMAGENHUB_API_KEY"];
export const maxDuration = 120;

export default {
  async fetch(request: Request, env: BackendFunctionEnv & { IMAGENHUB_API_KEY: string }): Promise<Response> {
    if (env.execution !== "request" || env.caller.kind !== "staff") {
      return Response.json({ error: "Only staff can make images." }, { status: 403 });
    }
    try {
      const order = readOrder(await request.json());
      const output = await runModel(env.IMAGENHUB_API_KEY, order);
      const id = await saveImage(output, order.prompt || "Product on a clear background");
      return Response.json({ id, url: await savedUrl(id) });
    } catch (error) {
      if (error instanceof Refused) return Response.json({ error: error.message }, { status: error.status });
      throw error;
    }
  },
};
