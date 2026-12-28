import { RUNS } from "./home";
import { patient } from "./patient";
import { isBusy, toRun, type Run } from "./work";

const READ = `
  query ReadRun($handle: MetaobjectHandleInput!) {
    metaobjectByHandle(handle: $handle) {
      id
      handle
      at: field(key: "at") { value }
      origin: field(key: "origin") { value }
      work: field(key: "work") { value }
      shots: field(key: "shots") { value }
    }
  }
`;

const KEEP = `
  mutation KeepRun($handle: MetaobjectHandleInput!, $metaobject: MetaobjectUpsertInput!) {
    metaobjectUpsert(handle: $handle, metaobject: $metaobject) {
      metaobject { id }
      userErrors { field message }
    }
  }
`;

const FORGET = `
  mutation ForgetRun($id: ID!) {
    metaobjectDelete(id: $id) {
      deletedId
      userErrors { field message }
    }
  }
`;

export async function readRun(handle: string): Promise<{ id: string; run: Run } | null> {
  const { metaobjectByHandle: node } = await patient(() =>
    shopify.graphql(READ, { handle: { type: RUNS, handle } }),
  );
  return node ? { id: node.id, run: toRun(node) } : null;
}

export async function keepRun(run: Run): Promise<void> {
  const fields = {
    name: run.work.name || "Look",
    at: String(run.at),
    origin: run.origin,
    open: run.shots.some(isBusy) ? "yes" : "no",
    work: JSON.stringify(run.work),
    shots: JSON.stringify(run.shots),
  };
  const { metaobjectUpsert } = await patient(() =>
    shopify.graphql(KEEP, {
      handle: { type: RUNS, handle: run.handle },
      metaobject: { fields: Object.entries(fields).map(([key, value]) => ({ key, value })) },
    }),
  );
  const refused = metaobjectUpsert.userErrors[0];
  if (refused) throw new Error(refused.message);
}

export async function forgetRun(id: string): Promise<void> {
  await patient(() => shopify.graphql(FORGET, { id }));
}
