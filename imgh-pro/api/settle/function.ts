import { addToProducts } from "../../files";
import { forgetRun, keepRun, readRun } from "../../records";
import { isUuid } from "../../work";

export const scopes = ["write_products", "write_files", "write_metaobjects"];
export const maxDuration = 180;

const names = (raw: unknown) => new Set(Array.isArray(raw) ? raw.map(String) : []);

export default {
  async fetch(request: Request, env: BackendFunctionEnv): Promise<Response> {
    if (env.execution !== "request" || env.caller.kind !== "staff") {
      return Response.json({ error: "Only staff can change products." }, { status: 403 });
    }
    const body = await request.json();
    const found = isUuid(body.handle) ? await readRun(body.handle) : null;
    if (!found) return Response.json({ gone: true });
    const { run } = found;
    const drop = names(body.drop);
    const add = names(body.add);
    const chosen = /^gid:\/\/shopify\/Product\/\d+$/.test(body.product) ? String(body.product) : "";

    run.shots = run.shots.filter((shot) => !drop.has(shot.key));
    const ready = run.shots.filter(
      (shot) => add.has(shot.key) && shot.state === "ready" && shot.file && (shot.product || chosen),
    );
    const links = ready.map((shot) => ({ file: shot.file, product: shot.product || chosen }));
    const results = await addToProducts(links, body.first === true);
    const problems = new Set<string>();
    results.forEach((result, index) => {
      if ("problem" in result) problems.add(result.problem);
      else Object.assign(ready[index], { state: "added", product: links[index].product });
    });

    if (run.shots.length === 0) await forgetRun(found.id);
    else await keepRun(run);
    return Response.json({ run, error: [...problems][0] ?? "" });
  },
};
