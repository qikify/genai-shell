import { answerFor, Refused, send } from "../../imagenhub";
import { keepRun } from "../../records";
import { settings } from "../../settings";
import { isBanner, isUuid, MOST, readWork, shotFor, type Run } from "../../work";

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
    const work = readWork(body.work);
    if (!work || !isUuid(body.handle))
      return Response.json({ error: "Choose what to do first." }, { status: 422 });
    const asked: any[] = Array.isArray(body.shots) ? body.shots : [];
    const shots = asked
      .filter(
        (shot) =>
          /^[a-z0-9]{1,12}$/.test(shot.key) &&
          /^(gid:\/\/shopify\/Product\/\d+)?$/.test(shot.product) &&
          // Only a banner can start from nothing.
          (String(shot.before).startsWith("https://cdn.shopify.com/") ||
            (shot.before === "" && shot.bare === true && isBanner(work))),
      )
      .map((shot) => shotFor(shot.key, shot.product, shot.before, shot));
    const most = Math.min(settings.most, MOST);
    if (shots.length === 0 || shots.length > most) {
      return Response.json({ error: `Choose 1 to ${most} photos.` }, { status: 422 });
    }
    const run: Run = { handle: body.handle, at: Date.now(), origin: "staff", work, shots };
    try {
      await keepRun(run);
      const kept = JSON.stringify(run.shots);
      await send(env.IMAGENHUB_API_KEY, run);
      if (JSON.stringify(run.shots) !== kept) await keepRun(run);
      return Response.json({ run });
    } catch (error) {
      if (error instanceof Refused) return answerFor(error);
      throw error;
    }
  },
};
