import { credits, many, Shown, sized } from "./parts";
import { pictureOf } from "./results";
import type { Run, Work } from "./work";

const MOST_SHOWN = 12;

const day = (at: number) =>
  new Date(at).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

const countOf = (run: Run, state: string) => run.shots.filter((shot) => shot.state === state).length;

export default function History({ runs, onReuse }: { runs: Run[]; onReuse: (work: Work) => void }) {
  return (
    <div class="stack wide">
      {runs.map((run) => {
        const spent = run.shots.reduce((sum, shot) => sum + shot.credits, 0);
        const added = countOf(run, "added");
        return (
          <div class="stack" key={run.handle}>
            <div class="row">
              <span class="grow">
                <span class="name">{run.work.name}</span>
                <s-text color="subdued">
                  {[
                    day(run.at),
                    many(run.shots.length, "photo"),
                    added > 0 && `${added} added`,
                    spent > 0 && credits(spent),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </s-text>
              </span>
              <s-button onClick={() => onReuse(run.work)}>Use again</s-button>
            </div>
            <div class="photos">
              {run.shots.slice(0, MOST_SHOWN).map((shot) => (
                <Shown key={shot.key} url={sized(pictureOf(shot), 240)} alt={shot.title} kind="made">
                  <span class="made center">
                    <s-icon type={shot.state === "failed" ? "x" : "image"} color="subdued" />
                  </span>
                </Shown>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
