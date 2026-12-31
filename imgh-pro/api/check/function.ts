import { collect } from "../../collect";
import { answerFor, Refused } from "../../imagenhub";
import { keepRun, readRun } from "../../records";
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
    const { handle } = await request.json();
    const found = isUuid(handle) ? await readRun(handle) : null;
    if (!found) return Response.json({ gone: true });
    try {
      if (await collect(env.IMAGENHUB_API_KEY, found.run)) await keepRun(found.run);
      return Response.json({ run: found.run });
    } catch (error) {
      if (error instanceof Refused) return answerFor(error);
      throw error;
    }
  },
};
