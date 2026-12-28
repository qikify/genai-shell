import { lookAt, saveImages } from "./files";
import { labelOf, lookUp, send, stepsOf } from "./imagenhub";
import { keepRun } from "./records";
import { shotFor, type Run, type Shot } from "./work";

const LOST_AFTER = 5 * 60 * 1000;
const MOST_SHOTS = 200;

const lose = (shot: Shot, problem: string) => Object.assign(shot, { state: "failed", problem });

async function takeFinished(key: string, run: Run, kit: string) {
  const making = run.shots.filter((shot) => shot.state === "making");
  if (making.length === 0) return;
  const found = await lookUp(key, run);
  const last = stepsOf(run.work).length - 1;
  const next: Shot[] = [];
  for (const shot of making) {
    const result = found.get(labelOf(shot));
    if (!result) {
      if (Date.now() - (shot.sent ?? run.at) > LOST_AFTER)
        lose(
          shot,
          shot.step
            ? "ImagenHub never got the next step of this one. Make it again."
            : "ImagenHub never got this one, so it cost nothing. Make it again.",
        );
      continue;
    }
    if (!result.done) continue;
    const [first, ...others] = result.output;
    shot.credits += result.credits;
    if (result.problem || !first) {
      lose(shot, result.problem || "ImagenHub made no image for this one.");
      continue;
    }
    const step = shot.step ?? 0;
    if (step < last) {
      Object.assign(shot, { made: first, step: step + 1, sent: Date.now() });
      // Another page may have sent it already.
      if (!found.has(labelOf(shot))) next.push(shot);
      continue;
    }
    Object.assign(shot, { state: "saving", made: first });
    others.slice(0, MOST_SHOTS - run.shots.length).forEach((made, index) => {
      const more = shotFor(`${shot.key}-${index + 2}`, shot.product, shot.title, shot.before);
      run.shots.push({ ...more, state: "saving", made });
    });
  }
  if (next.length === 0) return;
  // Keep the run first: a stop in between then loses a step, and never pays for it twice.
  await keepRun(run);
  await send(key, run, kit, next);
}

async function saveFinished(run: Run) {
  const fresh = run.shots.filter((shot) => shot.state === "saving" && !shot.file);
  const results = await saveImages(fresh.map((shot) => ({ url: shot.made, alt: shot.title })));
  results.forEach((result, index) => {
    if ("value" in result) fresh[index].file = result.value;
    else lose(fresh[index], result.problem);
  });
}

async function showSaved(run: Run) {
  const saving = run.shots.filter((shot) => shot.state === "saving" && shot.file);
  const files = await lookAt(saving.map((shot) => shot.file));
  for (const shot of saving) {
    const file = files.get(shot.file);
    if (file?.state === "ready") Object.assign(shot, { state: "ready", url: file.url });
    if (file?.state === "failed")
      lose(shot, "Shopify could not save this one, mostly because it is too large.");
  }
}

export async function collect(key: string, run: Run, kit: string): Promise<boolean> {
  const before = JSON.stringify(run.shots);
  await takeFinished(key, run, kit);
  await showSaved(run);
  await saveFinished(run);
  return JSON.stringify(run.shots) !== before;
}
