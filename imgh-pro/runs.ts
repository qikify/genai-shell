import { signal } from "@preact/signals";
import { call, inDraft, pause, reason } from "./parts";
import { use } from "./use";
import { isBusy, type Automatic, type Run, type Shot, type Work } from "./work";

const here = signal<Run[]>([]);
const gone = signal<string[]>([]);
const watched = new Set<string>();
const turns = new Map<string, Promise<unknown>>();
let wasDraft = false;

export const trouble = signal("");

const put = (run: Run) => {
  const known = here.value.some((entry) => entry.handle === run.handle);
  here.value = known
    ? here.value.map((entry) => (entry.handle === run.handle ? run : entry))
    : [run, ...here.value];
};

const forget = (handle: string) => {
  here.value = here.value.filter((entry) => entry.handle !== handle);
  gone.value = [...gone.value, handle];
};

function inTurn<T>(handle: string, work: () => Promise<T>): Promise<T> {
  const next = (turns.get(handle) ?? Promise.resolve()).catch(() => {}).then(work);
  turns.set(handle, next);
  return next;
}

async function watch(handle: string) {
  if (watched.has(handle)) return;
  watched.add(handle);
  try {
    for (let misses = 0; misses < 5;) {
      await pause(3000 + misses * 5000);
      if (gone.value.includes(handle)) return;
      try {
        const busy = await inTurn(handle, async () => {
          const answer = await call("check", { handle, use: use.value });
          if (answer.gone) forget(handle);
          else put(answer.run);
          return !answer.gone && answer.run.shots.some(isBusy);
        });
        if (!busy) return;
        misses = 0;
      } catch (error) {
        misses++;
        if (misses === 5) trouble.value = reason(error);
      }
    }
  } finally {
    watched.delete(handle);
  }
}

async function pretend(run: Run, sampleOf: (shot: Shot) => string) {
  await Promise.all(
    run.shots.map(async ({ key }, index) => {
      await pause(1200 + (index % 12) * 350 + Math.random() * 1200);
      const now = here.value.find((entry) => entry.handle === run.handle);
      if (!now) return;
      put({
        ...now,
        shots: now.shots.map((shot) =>
          shot.key === key ? { ...shot, state: "ready", file: "sample", url: sampleOf(shot) } : shot,
        ),
      });
    }),
  );
}

export function useRuns(saved: Run[]): Run[] {
  const draft = inDraft();
  if (wasDraft !== draft) {
    wasDraft = draft;
    here.value = [];
  }
  const others = draft
    ? []
    : saved.filter(
        (run) => !gone.value.includes(run.handle) && !here.value.some((entry) => entry.handle === run.handle),
      );
  return [...here.value, ...others]
    .filter((run) => run.work && run.shots.length > 0)
    .sort((a, b) => b.at - a.at);
}

export function finishOpen(runs: Run[]) {
  if (inDraft()) return;
  runs.filter((run) => run.shots.some(isBusy)).forEach((run) => void watch(run.handle));
}

export async function start(work: Work, shots: Shot[], sampleOf: (shot: Shot) => string): Promise<string> {
  const run: Run = { handle: crypto.randomUUID(), at: Date.now(), origin: "staff", work, shots };
  trouble.value = "";
  put(run);
  if (inDraft()) {
    void pretend(run, sampleOf);
    return run.handle;
  }
  try {
    const asked = shots.map(({ key, product, title, before }) => ({ key, product, title, before }));
    const answer = await inTurn(run.handle, () => call("start", { handle: run.handle, work, shots: asked, use: use.value }));
    put(answer.run);
  } catch (error) {
    forget(run.handle);
    throw error;
  }
  void watch(run.handle);
  return run.handle;
}

export async function decide(
  run: Run,
  {
    add = [],
    drop = [],
    first = false,
    product = "",
  }: { add?: string[]; drop?: string[]; first?: boolean; product?: string },
) {
  if (inDraft()) {
    await pause(700);
    const now = here.value.find((entry) => entry.handle === run.handle) ?? run;
    const shots = now.shots
      .filter((shot) => !drop.includes(shot.key))
      .map((shot): Shot =>
        add.includes(shot.key) ? { ...shot, state: "added", product: shot.product || product } : shot,
      );
    if (shots.length > 0) put({ ...now, shots });
    else forget(run.handle);
    return;
  }
  const answer = await inTurn(run.handle, () =>
    call("settle", { handle: run.handle, add, drop, first, product }),
  );
  if (answer.gone || answer.run.shots.length === 0) forget(run.handle);
  else put(answer.run);
  if (answer.error) throw new Error(answer.error);
}

export async function setAutomatic(rule: Automatic) {
  if (!inDraft()) await call("automatic", rule);
}
