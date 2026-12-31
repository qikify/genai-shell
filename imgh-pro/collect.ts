import { lookAt, saveImages } from "./files";
import { labelOf, lookUp, send } from "./imagenhub";
import { keepRun } from "./records";
import { endOf } from "./tools";
import { describe, isPrint, shotFor, stepsOf, type Run, type Shot } from "./work";

const LOST_AFTER = 5 * 60 * 1000;
const MOST_SHOTS = 200;

const lose = (shot: Shot, problem: string) => Object.assign(shot, { state: "failed", problem });

function whyLost(run: Run, shot: Shot): string {
  if (isPrint(run.work))
    return "The app lost sight of this one. Look for it in ImagenHub under Task history.";
  return shot.step
    ? "ImagenHub never got the next step of this one. Make it again."
    : "ImagenHub never got this one, so it cost nothing. Make it again.";
}

async function takeFinished(key: string, run: Run) {
  const making = run.shots.filter((shot) => shot.state === "making");
  if (making.length === 0) return;
  const found = await lookUp(key, run);
  const next: Shot[] = [];
  for (const shot of making) {
    const result = found.get(labelOf(shot));
    if (!result) {
      if (Date.now() - (shot.sent ?? run.at) > LOST_AFTER) lose(shot, whyLost(run, shot));
      continue;
    }
    if (!result.done) continue;
    const [first, ...others] = result.output;
    shot.credits += result.credits;
    if (result.problem || !first) {
      if (first) shot.made = first;
      lose(shot, result.problem || "ImagenHub made no image for this one.");
      continue;
    }
    if (isPrint(run.work)) {
      // Too large for Files, so it stays in ImagenHub until staff download it.
      Object.assign(shot, { state: "ready", made: first, url: result.small || first });
      continue;
    }
    const steps = stepsOf(run.work, shot);
    const at = shot.step ?? 0;
    const done = result.whole ? endOf(steps, at) : at;
    if (done < steps.length - 1) {
      const later = steps.some(({ on, behind }) => on === done || behind === done);
      if (later) shot.kept = { ...shot.kept, [done]: first };
      Object.assign(shot, { made: first, step: done + 1, sent: Date.now() });
      // Another page may have sent it already.
      if (!found.has(labelOf(shot))) next.push(shot);
      continue;
    }
    Object.assign(shot, { state: "saving", made: first });
    others.slice(0, MOST_SHOTS - run.shots.length).forEach((made, index) => {
      const more = shotFor(`${shot.key}-${index + 2}`, shot.product, shot.before, shot);
      run.shots.push({ ...more, state: "saving", made });
    });
  }
  if (next.length === 0) return;
  // Keep the run first: a stop in between then loses a step, and never pays for it twice.
  await keepRun(run);
  await send(key, run, next);
}

async function saveFinished(run: Run) {
  const fresh = run.shots.filter((shot) => shot.state === "saving" && !shot.file);
  const results = await saveImages(fresh.map((shot) => ({ url: shot.made, alt: describe(run.work, shot) })));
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
    // Mostly a print file that is too large for Files. The picture is fine, so staff download it.
    if (file?.state === "failed") Object.assign(shot, { state: "ready", file: "", url: shot.made });
  }
}

export async function collect(key: string, run: Run): Promise<boolean> {
  const before = JSON.stringify(run.shots);
  await takeFinished(key, run);
  await showSaved(run);
  await saveFinished(run);
  return JSON.stringify(run.shots) !== before;
}
