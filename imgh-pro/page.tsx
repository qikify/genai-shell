import { useSignal } from "@preact/signals";
import { useEffect } from "preact/hooks";
import Choose from "./choose";
import { goodsOf } from "./goods";
import History from "./history";
import type { Tab } from "./kits/kit";
import Many from "./many";
import One from "./one";
import { Problem, reason } from "./parts";
import { finishOpen, useRuns } from "./runs";
import { KeyCheck, Setup } from "./setup";
import { promptOf, tell } from "./sidekick";
import { kit as current, use } from "./use";
import type { Store } from "./view";
import type { Run, Work } from "./work";

const LABELS: Record<Tab, string> = { many: "Many photos", one: "One photo", history: "History" };

function Tabs({ store, runs }: { store: Store; runs: Run[] }) {
  const kit = current.value;
  const tab = useSignal(kit.tabs[0]);
  const look = useSignal<Work | null>(null);
  return (
    <>
      {kit.tabs.length > 1 && (
        <s-tab-list accessibilityLabel={kit.title}>
          {kit.tabs.map((name) => (
            <s-tab key={name} selected={name === tab.value} onClick={() => (tab.value = name)}>
              {LABELS[name]}
            </s-tab>
          ))}
        </s-tab-list>
      )}
      {kit.tabs.includes("many") && (
        <div hidden={tab.value !== "many"}>
          <Many store={store} runs={runs} look={look.value} />
        </div>
      )}
      {kit.tabs.includes("one") && (
        <div hidden={tab.value !== "one"}>
          <One store={store} />
        </div>
      )}
      {tab.value === "history" && (
        <History
          runs={runs}
          onReuse={(work) => {
            look.value = { ...work };
            tab.value = "many";
          }}
        />
      )}
    </>
  );
}

export default function Page({ store, saved }: { store: Store; saved: Run[] }) {
  const problem = useSignal("");
  const sent = useSignal("");
  const runs = useRuns(saved);
  useEffect(() => finishOpen(saved), []);
  const now = use.value;

  async function tailor() {
    problem.value = "";
    const message = `${promptOf(now || "all")} for my store.`;
    try {
      await tell(message);
      sent.value = now || "";
    } catch (error) {
      problem.value = `Sidekick did not get it: ${reason(error)} Write it in the chat: ${message}`;
    }
  }

  return (
    <s-page heading={now ? current.value.title : "What do you want to make?"} inlineSize="large">
      <div class="stack wide">
        <Problem said={problem.value} />
        <KeyCheck />
        {now && <Setup />}
        {now ? (
          <Tabs key={now} store={store} runs={runs} />
        ) : (
          <Choose
            photos={goodsOf(store.shelf).flatMap((good) => good.photos.slice(0, 1))}
            onProblem={(said) => (problem.value = said)}
          />
        )}
        {!now && <Setup />}
        {now && (
          <div class="foot">
            <s-button variant="tertiary" onClick={() => (use.value = "")}>
              Change what this app does
            </s-button>
            <span class="buttons">
              {sent.value === now && <s-text color="subdued">Sent. Sidekick answers in the chat.</s-text>}
              <s-button icon="compose" onClick={tailor}>
                Tailor it to my store
              </s-button>
            </span>
          </div>
        )}
      </div>
    </s-page>
  );
}
