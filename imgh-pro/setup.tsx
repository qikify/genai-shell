import { useSignal } from "@preact/signals";
import { useEffect } from "preact/hooks";
import { SITE } from "./home";
import { call, inDraft, Problem } from "./parts";
import { openReview } from "./sidekick";

export function Setup() {
  const blocked = useSignal(false);
  if (!inDraft()) return null;
  return (
    <s-section>
      <div class="stack">
        <s-heading>Samples for now. Two steps to real images</s-heading>
        <div class="keys">
          <div class="stack tight">
            <span class="buttons">
              <s-button href={`${SITE}/api-keys`} target="_blank" icon="key">
                Get my key
              </s-button>
            </span>
            <s-text color="subdued">
              Create API Key. Name: Shopify Shell. Owned by: Organization. A key owned by You stops working if
              that person leaves. Credit limit: required, set it high enough for your batches. Expiration: No
              expiration. The owner or an admin can do it.
            </s-text>
          </div>
          <div class="stack tight">
            <span class="buttons">
              <s-button onClick={() => openReview().catch(() => (blocked.value = true))}>Add my key</s-button>
            </span>
            <s-text color="subdued">
              {blocked.value && "Press Review at the top of Shell. "}
              Press Add key for IMAGENHUB_API_KEY, then Apply.
            </s-text>
          </div>
        </div>
      </div>
    </s-section>
  );
}

const SAID: Record<string, string> = {
  missing:
    "The ImagenHub key is missing. Open a draft of this app, press Review at the top, then Add key for IMAGENHUB_API_KEY, then Apply.",
  rejected:
    "ImagenHub rejected the key. It may be deleted, expired or copied in part. Create a new one in ImagenHub and add it when you review a draft of this app.",
  away: "ImagenHub is not reachable right now. Your key may be fine. Try again in a few minutes.",
};

export function KeyCheck() {
  const said = useSignal("");
  const draft = inDraft();
  useEffect(() => {
    said.value = "";
    if (draft) return;
    call("key")
      .then(({ state, said: more }) => (said.value = SAID[state] ?? more ?? ""))
      .catch(() => {});
  }, [draft]);
  return <Problem said={said.value} />;
}
