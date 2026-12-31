import { signal } from "@preact/signals";
import { call, inDraft, pause } from "./parts";
import { isBusy, type Automatic, type Run, type Shot, type Work } from "./work";

const here = signal<Run[]>([]);
const gone = signal<string[]>([]);
const watched = new Set<string>();
const turns = new Map<string, Promise<unknown>>();

export const trouble = signal<unknown>(null);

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
          const answer = await call("check", { handle });
          if (answer.gone) forget(handle);
          else put(answer.run);
          return !answer.gone && answer.run.shots.some(isBusy);
        });
        if (!busy) return;
        misses = 0;
      } catch (error) {
        misses++;
        if (misses === 5) trouble.value = error;
      }
    }
  } finally {
    watched.delete(handle);
  }
}

export function useRuns(saved: Run[]): Run[] {
  // A draft cannot reach ImagenHub, so earlier results only wait in the app itself.
  const others = (inDraft() ? [] : saved).filter(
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

export async function start(work: Work, shots: Shot[]): Promise<string> {
  const run: Run = { handle: crypto.randomUUID(), at: Date.now(), origin: "staff", work, shots };
  trouble.value = null;
  put(run);
  try {
    const answer = await inTurn(run.handle, () => call("start", { handle: run.handle, work, shots }));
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
  const answer = await inTurn(run.handle, () =>
    call("settle", { handle: run.handle, add, drop, first, product }),
  );
  if (answer.gone || answer.run.shots.length === 0) forget(run.handle);
  else put(answer.run);
  if (answer.error) throw new Error(answer.error);
}

export const setAutomatic = (rule: Automatic) => call("automatic", rule);
