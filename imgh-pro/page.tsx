import { useSignal } from "@preact/signals";
import { useEffect } from "preact/hooks";
import { Account } from "./account";
import { NewProducts, readRule } from "./automatic";
import { goodsOf } from "./goods";
import History from "./history";
import Doing, { type Job } from "./job";
import { readLook } from "./look";
import { Mine } from "./looks";
import One from "./one";
import { many, Problem } from "./parts";
import type { Pick } from "./picks";
import { problemOf } from "./problems";
import { awaiting, entriesOf, Results } from "./results";
import { finishOpen, trouble, useRuns } from "./runs";
import { settings } from "./settings";
import { KeyCheck, Setup } from "./setup";
import { guide, tell } from "./sidekick";
import Start from "./start";
import type { Store } from "./view";
import type { Run, Work } from "./work";

type Tab = "start" | "looks" | "editor" | "results";

const TABS: { value: Tab; label: string }[] = [
  { value: "start", label: "Start" },
  { value: "looks", label: "My looks" },
  { value: "editor", label: "Photo editor" },
  { value: "results", label: "Results" },
];

const headingOf = (job: Job | null) => {
  if (!job) return "What do your photos need?";
  if (!job.work) return "Turn a pet or a person into art";
  return job.work.kind === "solve" ? problemOf(job.work.id).title : job.work.name;
};

export default function Page({ store, saved }: { store: Store; saved: Run[] }) {
  const tab = useSignal<Tab>("start");
  const job = useSignal<Job | null>(null);
  const problem = useSignal<unknown>(null);
  const sent = useSignal("");
  const added = useSignal(0);
  const runs = useRuns(saved);
  readRule(store.automatic);
  readLook(store.look);
  useEffect(() => finishOpen(saved), []);

  const now = tab.value;
  const doing = job.value;
  const entries = entriesOf(runs);
  const goods = goodsOf(store.shelf);

  const go = (next: Tab) => {
    tab.value = next;
    problem.value = null;
    added.value = 0;
  };
  function begin(work: Work | null, picks: Pick[] = []) {
    job.value = { key: Date.now(), work, picks };
    go("start");
  }
  async function tailor() {
    try {
      await tell(`${guide("TAILOR")} for my store.`);
      sent.value = "Sent. Sidekick answers in the chat.";
    } catch {
      sent.value = `Sidekick did not get it. Write it in the chat: ${guide("TAILOR")} for my store.`;
    }
  }

  return (
    <s-page heading={now === "start" ? headingOf(doing) : settings.title} inlineSize="large">
      <div class="stack wide">
        <KeyCheck />
        <s-tab-list accessibilityLabel={settings.title}>
          {TABS.map(({ value, label }) => (
            <s-tab key={value} selected={value === now} onClick={() => go(value)}>
              {value === "results" && entries.length > 0 ? `${label} (${entries.length})` : label}
            </s-tab>
          ))}
        </s-tab-list>

        {doing && (
          <div class="stack" hidden={now !== "start"}>
            <span class="buttons">
              <s-button variant="tertiary" icon="chevron-left" onClick={() => (job.value = null)}>
                Back
              </s-button>
            </span>
            <Doing
              key={doing.key}
              store={store}
              runs={runs}
              job={doing}
              onBack={() => (job.value = null)}
              onResults={() => go("results")}
            />
          </div>
        )}
        {!doing && now === "start" && (
          <Start goods={goods} waiting={awaiting(entries)} onStart={begin} onResults={() => go("results")} />
        )}
        {now === "looks" && <Mine onPick={(work) => begin(work)} />}
        <div hidden={now !== "editor"}>
          <One store={store} />
        </div>
        {now === "results" && (
          <div class="stack wide">
            <Problem error={problem.value || trouble.value} />
            {added.value > 0 && (
              <s-banner tone="success" heading={`${many(added.value, "photo")} added to your products`} />
            )}
            {entries.length > 0 && (
              <Results
                entries={entries}
                products={goods}
                onAdded={(count) => (added.value += count)}
                onProblem={(error) => (problem.value = error)}
              />
            )}
            <NewProducts onProblem={(error) => (problem.value = error)} />
            {runs.length > 0 ? (
              <div class="stack">
                <s-heading>Everything you made</s-heading>
                <History runs={runs} onReuse={(work) => begin(work)} />
              </div>
            ) : (
              <s-empty-state heading="Nothing made yet">
                <s-paragraph>Your new photos wait here until you add them to your products.</s-paragraph>
              </s-empty-state>
            )}
            <Account />
          </div>
        )}
        {now === "looks" && <Setup heading="Two steps to your own looks" />}

        <div class="foot">
          <span class="buttons">
            <s-button variant="tertiary" icon="compose" onClick={tailor}>
              Let Sidekick set this app up for my store
            </s-button>
          </span>
          {sent.value && <s-text color="subdued">{sent.value}</s-text>}
        </div>
      </div>
    </s-page>
  );
}
