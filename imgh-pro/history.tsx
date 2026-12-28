import { LookPicture } from "./looks";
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
  if (runs.length === 0) {
    return (
      <s-empty-state heading="Nothing made yet">
        <s-paragraph>
          Every run shows here with its look, its images and what it cost, so you can use it again.
        </s-paragraph>
      </s-empty-state>
    );
  }
  return (
    <div class="stack wide">
      {runs.map((run) => {
        const spent = run.shots.reduce((sum, shot) => sum + shot.credits, 0);
        const waiting = countOf(run, "ready");
        const added = countOf(run, "added");
        return (
          <s-section key={run.handle}>
            <div class="stack">
              <div class="row">
                <LookPicture name={run.work.name} picture={"picture" in run.work ? run.work.picture : ""} />
                <span class="grow">
                  <span class="name">{run.work.name}</span>
                  <s-text color="subdued">
                    {[
                      day(run.at),
                      many(run.shots.length, "image"),
                      added > 0 && `${added} added`,
                      waiting > 0 && `${waiting} waiting for your yes`,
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
          </s-section>
        );
      })}
    </div>
  );
}
