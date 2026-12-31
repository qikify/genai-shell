import { useSignal } from "@preact/signals";
import { useEffect } from "preact/hooks";
import { SITE } from "./home";
import { call, credits, inDraft, many } from "./parts";
import { NEW_KEY, tell } from "./sidekick";

interface Used {
  images: number;
  failed: number;
  credits: number;
  // There were more than the app reads.
  more: boolean;
}

const say = ({ images, failed, credits: spent, more }: Used) =>
  images + failed === 0
    ? "Nothing made in the last 7 days."
    : `Last 7 days: ${more ? "more than " : ""}${many(images, "image")} for ${credits(spent)}, ${failed > 0 ? `${failed} failed and cost nothing` : "nothing failed"}.`;

// The balance itself is only for people signed in to ImagenHub, not for a key.
export function Account() {
  const draft = inDraft();
  const used = useSignal<Used | null>(null);
  const open = useSignal(false);
  const sent = useSignal("");
  useEffect(() => {
    if (draft) return;
    call("used")
      .then((found) => (used.value = found))
      .catch(() => {});
  }, [draft]);
  if (draft) return null;

  async function askSidekick() {
    try {
      await tell(NEW_KEY);
      sent.value = "Sent. Sidekick answers in the chat.";
    } catch {
      sent.value = `Sidekick did not get it. Write it in the chat: ${NEW_KEY}`;
    }
  }

  return (
    <div class="stack">
      <span class="grow">
        <s-heading>Your ImagenHub account</s-heading>
        {used.value && <s-text color="subdued">{say(used.value)}</s-text>}
      </span>
      <span class="buttons">
        <s-button href={`${SITE}/subscription`} target="_blank">
          See the credits I have left
        </s-button>
        <s-button variant="tertiary" icon="key" onClick={() => (open.value = !open.value)}>
          Use another key or account
        </s-button>
      </span>
      {open.value && (
        <div class="keys">
          <div class="stack tight">
            <s-text>1. Get the new key</s-text>
            <span class="buttons">
              <s-button href={`${SITE}/api-keys`} target="_blank">
                Open my API keys
              </s-button>
            </span>
            <s-text color="subdued">
              For another account, sign out of ImagenHub and sign in to that one first.
            </s-text>
          </div>
          <div class="stack tight">
            <s-text>2. Put it in this app</s-text>
            <span class="buttons">
              <s-button onClick={askSidekick}>Let Sidekick open a draft</s-button>
            </span>
            <s-text color="subdued">
              {sent.value ||
                "Then press Review at the top of Shell, put the new key in for IMAGENHUB_API_KEY, and press Apply. Never paste a key in the chat."}
            </s-text>
          </div>
        </div>
      )}
    </div>
  );
}
