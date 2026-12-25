import { runModel, savedUrl, saveImage } from "../../imagenhub";
import { setImage } from "../../records";
import { failEntry, findEntry, mayPass, takeEntry } from "../../turn";

export const scopes = ["read_products", "write_files", "write_metaobjects"];
export const allowedHosts = ["api.imagenhub.ai"];
export const secrets = ["IMAGENHUB_API_KEY"];
export const maxDuration = 240;

async function twice<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (!mayPass(error)) throw error;
    await new Promise((resolve) => setTimeout(resolve, 2000));
    return work();
  }
}

export default {
  async fetch(request: Request, env: BackendFunctionEnv & { IMAGENHUB_API_KEY: string }): Promise<Response> {
    if (env.execution !== "request" || env.caller.kind !== "staff") {
      return Response.json({ error: "Only staff can make images." }, { status: 403 });
    }
    const { handle } = await request.json();
    const entry = await findEntry(String(handle));
    if (entry?.state !== "waiting") return Response.json({ skipped: true });
    try {
      const order = await takeEntry(handle, entry);
      const output = await twice(() => runModel(env.IMAGENHUB_API_KEY, order));
      const id = await saveImage(output, order.prompt || "Product on a clear background");
      const url = await twice(() => savedUrl(id));
      await setImage(handle, { image: id, state: "ready" });
      return Response.json({ id, url });
    } catch (error) {
      return Response.json({ error: await failEntry(handle, error) });
    }
  },
};
