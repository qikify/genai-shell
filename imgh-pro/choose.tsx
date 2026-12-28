import { useSignal } from "@preact/signals";
import { LookPicture, type Icon } from "./looks";
import { Problem, reason, sized } from "./parts";
import type { Use } from "./settings";
import { promptOf, tell } from "./sidekick";
import { choose } from "./use";

const USES: { use: Use; title: string; line: string; icon: Icon }[] = [
  {
    use: "looks",
    title: "Reuse a look",
    line: "Your ImagenHub templates and workflows on your product photos",
    icon: "workflow",
  },
  {
    use: "editor",
    title: "Edit one photo",
    line: "Background, size, shadow, or a change in your own words",
    icon: "eraser",
  },
  { use: "batch", title: "Fix many photos", line: "One look for up to 100 product photos", icon: "expand" },
  { use: "all", title: "All of ImagenHub", line: "The three above in one app", icon: "image" },
];
const MOST_LETTERS = 4000;

export default function Choose({ photos, onProblem }: { photos: string[]; onProblem: (said: string) => void }) {
  const need = useSignal("");
  const sent = useSignal(false);
  const problem = useSignal("");

  const pick = (use: Use) => {
    onProblem("");
    choose(use).catch((error) => onProblem(`Your choice was not saved: ${reason(error)}`));
  };

  async function build() {
    problem.value = "";
    try {
      await tell(`${promptOf("other")}. What I need is in the data.`, {
        need: need.value.trim().slice(0, MOST_LETTERS),
      });
      sent.value = true;
    } catch {
      problem.value = `Sidekick did not get it. Write it in the chat: ${promptOf("other")}. I need: ${need.value.trim()}`;
    }
  }

  return (
    <div class="room">
      <div class="uses">
        {USES.map(({ use, title, line, icon }, index) => (
          <button key={use} type="button" class="scene" onClick={() => pick(use)}>
            <LookPicture name={title} picture={sized(photos[index] ?? "", 500)} icon={icon} />
            <span class="grow">
              <span class="name">{title}</span>
              <s-text color="subdued">{line}</s-text>
            </span>
          </button>
        ))}
        <div class="scene other">
          <span class="row">
            <s-icon type="compose" />
            <span class="name">Something else</span>
          </span>
          <s-text-area
            label="Describe what you need"
            rows={3}
            value={need.value}
            onInput={(event) => {
              need.value = event.currentTarget.value;
              sent.value = false;
            }}
          />
          <s-button disabled={need.value.trim().length < 3 || sent.value} onClick={build}>
            Build it with Sidekick
          </s-button>
          {sent.value && <s-text color="subdued">Sent. Sidekick answers in the chat.</s-text>}
          <Problem said={problem.value} />
        </div>
      </div>
    </div>
  );
}
