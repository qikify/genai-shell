import { collect } from "../../collect";
import { reasonOf, Refused } from "../../imagenhub";
import { keepRun, readRun } from "../../records";
import { kitOf } from "../../settings";
import { isUuid } from "../../work";

export const scopes = ["write_files", "write_metaobjects"];
export const allowedHosts = ["api.imagenhub.ai"];
export const secrets = ["IMAGENHUB_API_KEY"];
export const maxDuration = 180;

export default {
  async fetch(request: Request, env: BackendFunctionEnv & { IMAGENHUB_API_KEY: string }): Promise<Response> {
    if (env.execution !== "request" || env.caller.kind !== "staff") {
      return Response.json({ error: "Only staff can see the images." }, { status: 403 });
    }
    const { handle, use } = await request.json();
    const found = isUuid(handle) ? await readRun(handle) : null;
    if (!found) return Response.json({ gone: true });
    try {
      if (await collect(env.IMAGENHUB_API_KEY, found.run, kitOf(use).id)) await keepRun(found.run);
      return Response.json({ run: found.run });
    } catch (error) {
      if (error instanceof Refused)
        return Response.json({ error: reasonOf(error) }, { status: error.status });
      throw error;
    }
  },
};
