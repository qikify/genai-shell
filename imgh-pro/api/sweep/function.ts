import { collect } from "../../collect";
import { patient } from "../../patient";
import { keepRun } from "../../records";
import { kitOf } from "../../settings";
import { isBusy, toRun } from "../../work";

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
    shop { use: metafield(namespace: "$app", key: "imgh-use") { value } }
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
    const { shop, metaobjects } = await patient(() => shopify.graphql(OPEN));
    const until = Date.now() + STOP_AFTER;
    const kit = kitOf(shop.use?.value).id;
    let changed = 0;
    for (const node of metaobjects.nodes) {
      if (node.open?.value !== "yes" || Date.now() - Date.parse(node.updatedAt) < PAGE_FIRST) continue;
      const run = toRun(node);
      let moved = await collect(env.IMAGENHUB_API_KEY, run, kit);
      if (moved) await keepRun(run);
      // A look of several steps goes on here, since the next sweep is an hour away.
      while (run.work.kind === "match" && run.shots.some(isBusy) && Date.now() < until) {
        await wait(5000);
        if (!(await collect(env.IMAGENHUB_API_KEY, run, kit))) continue;
        await keepRun(run);
        moved = true;
      }
      if (moved) changed++;
    }
    return Response.json({ changed });
  },
};
