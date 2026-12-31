import { collect } from "../../collect";
import { patient } from "../../patient";
import { keepRun } from "../../records";
import { isBusy, stepsOf, toRun } from "../../work";

export const callable = false;
export const scopes = ["write_files", "write_metaobjects"];
export const allowedHosts = ["api.imagenhub.ai"];
export const secrets = ["IMAGENHUB_API_KEY"];
export const maxDuration = 240;

const PAGE_FIRST = 3 * 60 * 1000;
const STOP_AFTER = 150 * 1000;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const OPEN = `
  query OpenRuns {
    metaobjects(type: "$app:imgh-run", first: 50, query: "fields.open:yes") {
      nodes {
        handle
        updatedAt
        at: field(key: "at") { value }
        origin: field(key: "origin") { value }
        open: field(key: "open") { value }
        work: field(key: "work") { value }
        shots: field(key: "shots") { value }
      }
    }
  }
`;

export default {
  async fetch(_request: Request, env: BackendFunctionEnv & { IMAGENHUB_API_KEY: string }): Promise<Response> {
    if (env.caller.trigger.kind !== "job") return new Response("Expected the schedule.", { status: 400 });
    const { metaobjects } = await patient(() => shopify.graphql(OPEN));
    const until = Date.now() + STOP_AFTER;
    let changed = 0;
    for (const node of metaobjects.nodes) {
      if (node.open?.value !== "yes" || Date.now() - Date.parse(node.updatedAt) < PAGE_FIRST) continue;
      const run = toRun(node);
      let moved = await collect(env.IMAGENHUB_API_KEY, run);
      if (moved) await keepRun(run);
      // Steps that go one by one are finished here, since the next sweep is an hour away.
      const several = run.shots.some((shot) => stepsOf(run.work, shot).length > 1);
      while (several && run.shots.some(isBusy) && Date.now() < until) {
        await wait(5000);
        if (!(await collect(env.IMAGENHUB_API_KEY, run))) continue;
        await keepRun(run);
        moved = true;
      }
      if (moved) changed++;
    }
    return Response.json({ changed });
  },
};
