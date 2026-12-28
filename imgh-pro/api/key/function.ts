import { ask, reasonOf, Refused } from "../../imagenhub";

export const allowedHosts = ["api.imagenhub.ai"];
export const secrets = ["IMAGENHUB_API_KEY"];
export const maxDuration = 60;

export default {
  async fetch(_request: Request, env: BackendFunctionEnv & { IMAGENHUB_API_KEY: string }): Promise<Response> {
    if (env.execution !== "request" || env.caller.kind !== "staff") {
      return Response.json({ error: "Only staff can check the key." }, { status: 403 });
    }
    if (!env.IMAGENHUB_API_KEY) return Response.json({ state: "missing" });
    try {
      await ask(env.IMAGENHUB_API_KEY, "/templates?per_page=1");
      return Response.json({ state: "ok" });
    } catch (error) {
      const status = error instanceof Refused ? error.status : 502;
      if (status === 401) return Response.json({ state: "rejected" });
      if (status === 502) return Response.json({ state: "away" });
      return Response.json({ state: "refused", said: reasonOf(error) });
    }
  },
};
