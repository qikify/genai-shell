import { signal, useSignal } from "@preact/signals";
import { useEffect } from "preact/hooks";
import { SITE } from "./home";
import { call, inDraft, Problem, stopped } from "./parts";
import { openReview } from "./sidekick";

// A free ImagenHub plan makes 20 images a day, so the page says it before staff choose more.
export const freePlan = signal(false);
export const FREE_A_DAY = 20;

export function Setup({ heading }: { heading: string }) {
  const blocked = useSignal(false);
  if (!inDraft()) return null;
  return (
    <s-section>
      <div class="stack">
        <s-heading>{heading}</s-heading>
        <div class="keys">
          <div class="stack tight">
            <s-text>1. Get your ImagenHub key</s-text>
            <span class="buttons">
              <s-button href={`${SITE}/login`} target="_blank">
                Sign in or sign up
              </s-button>
              <s-button href={`${SITE}/api-keys`} target="_blank" icon="key">
                Get my key
              </s-button>
            </span>
            <s-text color="subdued">
              A new account starts with free credits. Once you are in, press Get my key, then Create API Key.
              Owned by: Organization. Credit limit: No limit. Expiration: No expiration.
            </s-text>
          </div>
          <div class="stack tight">
            <s-text>2. Put it in this app</s-text>
            <span class="buttons">
              <s-button onClick={() => openReview().catch(() => (blocked.value = true))}>Add my key</s-button>
            </span>
            <s-text color="subdued">
              {blocked.value && "Press Review at the top of Shell. "}
              Press Add key for IMAGENHUB_API_KEY, paste it, then Apply. The app then works on your own
              photos.
            </s-text>
          </div>
        </div>
      </div>
    </s-section>
  );
}

const SAID: Record<string, Error> = {
  missing: stopped(
    "The ImagenHub key is missing. Open a draft of this app, press Review at the top, then Add key for IMAGENHUB_API_KEY, then Apply.",
  ),
  rejected: stopped(
    "ImagenHub rejected the key. It may be deleted, expired or copied in part. Create a new one and add it when you review a draft of this app.",
    "key",
  ),
  away: stopped("ImagenHub is not reachable right now. Your key may be fine. Try again in a few minutes."),
};
const USED_UP = stopped("This app's API key has used up its own credit limit in ImagenHub.", "limit");

export function KeyCheck() {
  const problem = useSignal<unknown>(null);
  const draft = inDraft();
  useEffect(() => {
    problem.value = null;
    if (draft) return;
    call("key")
      .then(({ state, said, free, left }) => {
        freePlan.value = free === true;
        problem.value = SAID[state] ?? said ?? (left === 0 ? USED_UP : null);
      })
      .catch(() => {});
  }, [draft]);
  return <Problem error={problem.value} />;
}
