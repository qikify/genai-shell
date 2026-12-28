import { send } from "../../imagenhub";
import { keepRun } from "../../records";
import { kitOf } from "../../settings";
import { isUuid, MOST, readWork, shotFor, type Run } from "../../work";

export const scopes = ["write_metaobjects"];
export const allowedHosts = ["api.imagenhub.ai"];
export const secrets = ["IMAGENHUB_API_KEY"];
export const maxDuration = 180;

export default {
  async fetch(request: Request, env: BackendFunctionEnv & { IMAGENHUB_API_KEY: string }): Promise<Response> {
    if (env.execution !== "request" || env.caller.kind !== "staff") {
      return Response.json({ error: "Only staff can make images." }, { status: 403 });
    }
    const body = await request.json();
    const kit = kitOf(body.use);
    const work = readWork(body.work);
    if (!work || !isUuid(body.handle))
      return Response.json({ error: "Choose a look first." }, { status: 422 });
    const asked: any[] = Array.isArray(body.shots) ? body.shots : [];
    const shots = asked
      .filter(
        (shot) =>
          /^[a-z0-9]{1,12}$/.test(shot.key) &&
          /^(gid:\/\/shopify\/Product\/\d+)?$/.test(shot.product) &&
          String(shot.before).startsWith("https://cdn.shopify.com/"),
      )
      .map((shot) => shotFor(shot.key, shot.product, String(shot.title ?? ""), shot.before));
    const most = Math.min(kit.most, MOST);
    if (shots.length === 0 || shots.length > most) {
      return Response.json({ error: `Choose 1 to ${most} photos.` }, { status: 422 });
    }
    const run: Run = { handle: body.handle, at: Date.now(), origin: "staff", work, shots };
    await keepRun(run);
    await send(env.IMAGENHUB_API_KEY, run, kit.id);
    if (run.shots.some((shot) => shot.state === "failed")) await keepRun(run);
    return Response.json({ run });
  },
};
