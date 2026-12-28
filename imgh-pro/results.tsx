import { useSignal } from "@preact/signals";
import type { ComponentChildren } from "preact";
import { many, Picture, ProductPicker, sized, type Product } from "./parts";
import { decide, start } from "./runs";
import { kit } from "./use";
import { isBusy, shotFor, type Run, type Shot } from "./work";

export interface Entry {
  run: Run;
  shot: Shot;
}

export const entriesOf = (runs: Run[]): Entry[] =>
  runs.flatMap((run) => run.shots.filter((shot) => shot.state !== "added").map((shot) => ({ run, shot })));

export const pictureOf = (shot: Shot) => shot.url || (shot.state === "saving" ? shot.made : "");

export function Compare({ shot, before, wait }: { shot?: Shot; before: string; wait: string }) {
  return (
    <div class="pair close">
      <Picture url={sized(before, 700)} alt="Before" waiting="Saving your photo" />
      {shot?.state === "failed" ? (
        <div class="picture center said">
          <s-text color="subdued">{shot.problem}</s-text>
          {shot.made && (
            <s-button href={shot.made} target="_blank" icon="download">
              Download it
            </s-button>
          )}
        </div>
      ) : shot ? (
        <Picture
          url={sized(pictureOf(shot), 700)}
          alt="After"
          waiting={shot.state === "making" ? "Making" : "Saving"}
        />
      ) : (
        <div class="picture center">
          <s-text color="subdued">{wait}</s-text>
        </div>
      )}
    </div>
  );
}

export function groupByRun(entries: Entry[]): { run: Run; keys: string[] }[] {
  const runs = [...new Set(entries.map((entry) => entry.run))];
  return runs.map((run) => ({
    run,
    keys: entries.filter((entry) => entry.run === run).map((entry) => entry.shot.key),
  }));
}

export function Results({
  entries,
  products,
  head,
  sampleOf,
  onAdded,
  onProblem,
}: {
  entries: Entry[];
  products: Product[];
  head: ComponentChildren;
  sampleOf: (shot: Shot) => string;
  onAdded: (count: number) => void;
  onProblem: (error: unknown) => void;
}) {
  const first = useSignal(kit.value.mainPhoto);
  const adding = useSignal(false);
  const busy = entries.filter(({ shot }) => isBusy(shot)).length;
  const ready = entries.filter(({ shot }) => shot.state === "ready");
  const failed = entries.filter(({ shot }) => shot.state === "failed").length;
  const addable = ready.filter(({ shot }) => shot.product);

  const attempt = async (work: () => Promise<unknown>) => {
    try {
      await work();
    } catch (error) {
      onProblem(error);
    }
  };

  const addAll = () =>
    attempt(async () => {
      adding.value = true;
      const count = addable.length;
      try {
        for (const { run, keys } of groupByRun(addable)) await decide(run, { add: keys, first: first.value });
        onAdded(count);
      } finally {
        adding.value = false;
      }
    });

  const again = ({ run, shot }: Entry) =>
    attempt(async () => {
      await start(run.work, [shotFor("a1", shot.product, shot.title, shot.before)], sampleOf);
      await decide(run, { drop: [shot.key] });
    });

  return (
    <div class="stack">
      <div class="stack tight">
        <s-heading>
          {busy > 0
            ? `${ready.length} of ${many(entries.length, "image")} ready`
            : `${many(ready.length, "image")} ready${failed > 0 ? `, ${failed} did not work` : ""}`}
        </s-heading>
        {busy > 0 && (
          <>
            <s-progress
              value={entries.length - busy}
              max={entries.length}
              accessibilityLabel="Images ready"
            />
            <s-text color="subdued">
              You can close this page. The images are made anyway and wait here for you.
            </s-text>
          </>
        )}
      </div>
      {head}
      <div class="cards">
        {entries.map((entry) => {
          const { run, shot } = entry;
          return (
            <div class="stack tight" key={`${run.handle}${shot.key}`}>
              <Compare shot={shot} before={shot.before} wait="" />
              <div class="row">
                <span class="grow">
                  {shot.title || "Your photo"}
                  <s-text color="subdued">
                    {run.origin === "new"
                      ? `New product, ${run.work.name}`
                      : shot.product
                        ? run.work.name
                        : "Saved in Files"}
                  </s-text>
                </span>
                <s-button
                  variant="tertiary"
                  icon="refresh"
                  accessibilityLabel="Make it again"
                  disabled={isBusy(shot)}
                  onClick={() => again(entry)}
                />
                <s-button
                  variant="tertiary"
                  icon="x"
                  accessibilityLabel="Leave this one out"
                  onClick={() => attempt(() => decide(run, { drop: [shot.key] }))}
                />
              </div>
              {shot.state === "ready" && !shot.product && (
                <ProductPicker
                  id={`to-${run.handle}-${shot.key}`}
                  label="Add it to a product"
                  products={products}
                  value={null}
                  onPick={(product) =>
                    product &&
                    attempt(() => decide(run, { add: [shot.key], first: first.value, product: product.id }))
                  }
                />
              )}
            </div>
          );
        })}
      </div>
      {addable.length > 0 && (
        <div class="foot stay">
          <s-checkbox
            label="Make them the main photos"
            details="The old photos stay on the products"
            checked={first.value}
            onChange={(event) => (first.value = event.currentTarget.checked)}
          />
          <s-button variant="primary" loading={adding.value} onClick={addAll}>
            {`Add ${many(addable.length, "image")}`}
          </s-button>
        </div>
      )}
    </div>
  );
}
