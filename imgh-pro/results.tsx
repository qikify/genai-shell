import { useSignal } from "@preact/signals";
import type { ComponentChildren } from "preact";
import { credits, many, Picture, ProductPicker, sized, Way, type Product } from "./parts";
import { draws, remediesFor, type Solve } from "./problems";
import { decide, start } from "./runs";
import { settings } from "./settings";
import {
  describe,
  isBanner,
  isBusy,
  isPrint,
  priceOf,
  shotFor,
  type Run,
  type Shot,
  type Work,
} from "./work";

export interface Entry {
  run: Run;
  shot: Shot;
}

export const entriesOf = (runs: Run[]): Entry[] =>
  runs.flatMap((run) => run.shots.filter((shot) => shot.state !== "added").map((shot) => ({ run, shot })));

// Nothing left to decide: it is in Files, or waits to be downloaded.
const isDone = ({ run, shot }: Entry) => shot.state === "ready" && (isBanner(run.work) || !shot.file);

// What the first screen says about photos that are not on a product yet.
export function awaiting(entries: Entry[]): string {
  const count = (test: (entry: Entry) => boolean) => entries.filter(test).length;
  const ready = count((entry) => entry.shot.state === "ready" && !isDone(entry));
  const busy = count(({ shot }) => isBusy(shot));
  const failed = count(({ shot }) => shot.state === "failed");
  return [
    ready > 0 && `${many(ready, "photo")} waiting for your yes`,
    busy > 0 && `${many(busy, "photo")} on the way`,
    failed > 0 && `${many(failed, "photo")} did not work`,
  ]
    .filter(Boolean)
    .join(", ");
}

export const pictureOf = (shot: Shot) => shot.url || (shot.state === "saving" ? shot.made : "");

export function Compare({
  shot,
  before,
  count = 1,
  thing = "photo",
  told = false,
}: {
  shot?: Shot;
  before: string;
  count?: number;
  thing?: string;
  told?: boolean;
}) {
  const alone = before === "" && (!shot || shot.bare === true);
  return (
    <div class={alone ? "alone" : "pair close"}>
      {!alone && <Picture url={sized(before, 700)} alt="Before" waiting="Saving your photo" />}
      {shot?.state === "failed" ? (
        <div class="picture center said">
          <s-text color="subdued">{told ? "Not made" : shot.problem}</s-text>
          {!told && <Way help={shot.help} />}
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
          <s-text color="subdued">
            {count > 1 ? `Your ${count} new ${thing}s show here` : `Your new ${thing} shows here`}
          </s-text>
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

// One press for the usual complaints. Words are for the rest, and they only add to the recipe.
function NotRight({ entry, onAgain }: { entry: Entry; onAgain: (work: Work) => Promise<void> }) {
  const { run, shot } = entry;
  const said = useSignal("");
  const busy = useSignal(false);
  const again = async (work: Work) => {
    busy.value = true;
    await onAgain(work);
    busy.value = false;
  };
  const price = (work: Work) => {
    const each = priceOf(work, shot);
    return each === null ? "" : credits(each);
  };
  const solve = run.work.kind === "solve" ? run.work : null;
  const ways = solve ? remediesFor(solve, shot) : [{ label: "Make it again", work: run.work }];
  const worded = (work: Solve): Solve => ({
    ...work,
    more: [work.more, said.value.trim()].filter(Boolean).join(". "),
    ...(!draws(work, shot) && { other: !work.other }),
  });
  return (
    <div class="note stack tight">
      <div class="chips">
        {ways.map(({ label, work }) => (
          <button key={label} type="button" class="chip" disabled={busy.value} onClick={() => again(work)}>
            {label}
            <s-text color="subdued">{price(work)}</s-text>
          </button>
        ))}
      </div>
      {solve && !isPrint(solve) && (
        <div class="use">
          <div class="grow">
            <s-text-field
              label="Or say what to change"
              labelAccessibilityVisibility="exclusive"
              placeholder="Or say what to change"
              value={said.value}
              onInput={(event) => (said.value = event.currentTarget.value)}
            />
          </div>
          <s-button
            loading={busy.value}
            disabled={said.value.trim().length < 3}
            onClick={() => again(worded(solve))}
          >
            {`Make it again, ${price(worded(solve))}`}
          </s-button>
        </div>
      )}
    </div>
  );
}

function Note({ children, url }: { children: ComponentChildren; url?: string }) {
  return (
    <div class="foot note">
      <s-text>{children}</s-text>
      {url && (
        <s-button href={url} target="_blank" icon="download">
          Download
        </s-button>
      )}
    </div>
  );
}

function Card({
  entry,
  products,
  told,
  onAgain,
  onDrop,
  onAdd,
}: {
  entry: Entry;
  products: Product[];
  told: boolean;
  onAgain: (work: Work) => Promise<void>;
  onDrop: () => void;
  onAdd: (product: Product) => void;
}) {
  const { run, shot } = entry;
  const open = useSignal(false);
  const done = isDone(entry);
  const { work } = run;
  // Google wants pictures made by AI to say so inside the file, and this one does.
  const labelled = work.kind === "solve" && work.id === "rejected" && draws(work, shot);
  return (
    <div class="stack tight">
      <Compare shot={shot} before={shot.before} told={told} />
      <div class="row">
        <span class="grow">
          {describe(run.work, shot) || "Your photo"}
          <s-text color="subdued">
            {[run.origin === "new" && "New product", run.work.name, shot.credits > 0 && credits(shot.credits)]
              .filter(Boolean)
              .join(" · ")}
          </s-text>
        </span>
        {shot.state === "failed" ? (
          <s-button variant="tertiary" onClick={() => onAgain(run.work)}>
            Try again
          </s-button>
        ) : (
          !isBusy(shot) && (
            <s-button variant="tertiary" onClick={() => (open.value = !open.value)}>
              Not right?
            </s-button>
          )
        )}
        <s-button variant="tertiary" icon="x" accessibilityLabel="Leave this one out" onClick={onDrop} />
      </div>
      {open.value && shot.state === "ready" && <NotRight entry={entry} onAgain={onAgain} />}
      {labelled && shot.state === "ready" && (
        <Note>
          AI drew this one, and the file carries the label that Google asks for. Another editor may take it
          out.
        </Note>
      )}
      {done && (
        <Note url={shot.file ? shot.url : shot.made}>
          {shot.file
            ? "It is in your store's Files, ready for your theme."
            : `${isPrint(work) ? "" : "It is too large for Shopify Files. "}Download it now. ImagenHub keeps it for 7 days.`}
        </Note>
      )}
      {!done && shot.state === "ready" && !shot.product && (
        <ProductPicker
          id={`to-${run.handle}-${shot.key}`}
          label="Saved in Files. Add it to a product"
          products={products}
          value={null}
          onPick={(product) => product && onAdd(product)}
        />
      )}
    </div>
  );
}

export function Results({
  entries,
  products,
  thing = "photo",
  onAgain,
  onAdded,
  onProblem,
}: {
  entries: Entry[];
  products: Product[];
  thing?: string;
  onAgain?: (handle: string) => void;
  onAdded: (count: number, work: Work) => void;
  onProblem: (error: unknown) => void;
}) {
  const first = useSignal(settings.mainPhoto);
  const adding = useSignal(false);
  const busy = entries.filter(({ shot }) => isBusy(shot)).length;
  const ready = entries.filter(({ shot }) => shot.state === "ready");
  const failed = entries.filter(({ shot }) => shot.state === "failed");
  const addable = ready.filter((entry) => entry.shot.product && !isDone(entry));
  // One reason for many photos, such as no credits left, is said once.
  const reasons = new Set(failed.map(({ shot }) => shot.problem));
  const reason = failed.length > 1 && reasons.size === 1 ? failed[0].shot : null;

  const attempt = async (work: () => Promise<unknown>) => {
    onProblem(null);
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
      const { work } = addable[0].run;
      try {
        for (const { run, keys } of groupByRun(addable)) await decide(run, { add: keys, first: first.value });
        onAdded(count, work);
      } finally {
        adding.value = false;
      }
    });

  const again = (some: Entry[], change?: Work) =>
    attempt(async () => {
      for (const { run, keys } of groupByRun(some)) {
        const old = run.shots.filter((shot) => keys.includes(shot.key));
        const shots = old.map((shot, index) => shotFor(`a${index + 1}`, shot.product, shot.before, shot));
        const handle = await start(change ?? run.work, shots);
        onAgain?.(handle);
        await decide(run, { drop: keys });
      }
    });

  const shown = entries.filter(({ shot }) => pictureOf(shot)).length;
  const drop = (some: Entry[]) =>
    attempt(async () => {
      for (const { run, keys } of groupByRun(some)) await decide(run, { drop: keys });
    });

  return (
    <div class="stack">
      <div class="stack tight">
        <s-heading>
          {busy > 0
            ? `${shown} of ${many(entries.length, thing)} ready`
            : `${many(ready.length, thing)} ready${failed.length > 0 ? `, ${failed.length} did not work` : ""}`}
        </s-heading>
        {busy > 0 && (
          <>
            <s-progress
              value={shown + failed.length}
              max={entries.length}
              accessibilityLabel={`${many(entries.length, thing)} on the way`}
            />
            <s-text color="subdued">
              {`You can close this page. The ${thing}s are made anyway and wait here for you.`}
            </s-text>
          </>
        )}
      </div>
      {reason && (
        <div class="foot note">
          <s-text>{reason.problem}</s-text>
          <Way help={reason.help} />
        </div>
      )}
      {failed.length > 1 && busy === 0 && (
        <span class="buttons">
          <s-button icon="refresh" onClick={() => again(failed)}>
            {`Try the ${failed.length} again`}
          </s-button>
          <s-button variant="tertiary" onClick={() => drop(failed)}>
            Leave them out
          </s-button>
        </span>
      )}
      <div class="cards">
        {entries.map((entry) => (
          <Card
            key={`${entry.run.handle}${entry.shot.key}`}
            entry={entry}
            products={products}
            told={reason !== null}
            onAgain={(work) => again([entry], work)}
            onDrop={() => drop([entry])}
            onAdd={(product) =>
              attempt(async () => {
                await decide(entry.run, { add: [entry.shot.key], first: first.value, product: product.id });
                onAdded(1, entry.run.work);
              })
            }
          />
        ))}
      </div>
      {addable.length > 0 && (
        <div class="foot stay">
          <s-checkbox
            label={addable.length === 1 ? "Make it the main photo" : "Make them the main photos"}
            details="The old photos stay on the product"
            checked={first.value}
            onChange={(event) => (first.value = event.currentTarget.checked)}
          />
          <s-button variant="primary" loading={adding.value} onClick={addAll}>
            {addable.length === 1 ? "Add it to its product" : `Add ${addable.length} to their products`}
          </s-button>
        </div>
      )}
    </div>
  );
}
