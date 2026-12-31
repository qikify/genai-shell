import { answerFor, ask, Refused } from "../../imagenhub";

export const allowedHosts = ["api.imagenhub.ai"];
export const secrets = ["IMAGENHUB_API_KEY"];
export const maxDuration = 60;

const WEEK = 7 * 24 * 60 * 60 * 1000;
const MOST_PAGES = 5;

export default {
  async fetch(_request: Request, env: BackendFunctionEnv & { IMAGENHUB_API_KEY: string }): Promise<Response> {
    if (env.execution !== "request" || env.caller.kind !== "staff") {
      return Response.json({ error: "Only staff can see what was used." }, { status: 403 });
    }
    const used = { images: 0, failed: 0, credits: 0 };
    let cursor = "";
    try {
      for (let page = 1; page <= MOST_PAGES; page++) {
        const search = new URLSearchParams({
          created_after: new Date(Date.now() - WEEK).toISOString(),
          per_page: "100",
          ...(cursor ? { cursor } : {}),
        });
        const { data, meta } = await ask(env.IMAGENHUB_API_KEY, `/tasks?${search}`);
        for (const task of data) {
          // The credits of a failed one go back to the account.
          if (task.status === "error") used.failed++;
          else {
            used.images++;
            used.credits += task.total_credit_cost ?? 0;
          }
        }
        cursor = meta?.next_cursor ?? "";
        if (!cursor) break;
      }
      return Response.json({ ...used, more: cursor !== "" });
    } catch (error) {
      if (error instanceof Refused) return answerFor(error);
      throw error;
    }
  },
};
