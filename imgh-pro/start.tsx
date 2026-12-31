import { useSignal } from "@preact/signals";
import { useEffect } from "preact/hooks";
import { findings, lookOver, type Finding } from "./checkup";
import { Example } from "./examples";
import type { Good } from "./goods";
import { look } from "./look";
import { credits, many, sized } from "./parts";
import { mix, pickOf, type Pick } from "./picks";
import { GROUPS, isProblem, problemOf, PROBLEMS, type Problem, type Solve } from "./problems";
import { settings } from "./settings";
import { Setup } from "./setup";
import { guide, tell } from "./sidekick";
import { OWN_WORDS, priceOf, type Work } from "./work";
import { firstWish } from "./words";

type Card = Problem | "art";

const ART = {
  title: "Turn a pet or a person into art",
  line: "Oil painting, royal portrait, line art and more, from one photo",
};
const MOST_FOUND = 3;
const MOST_LETTERS = 4000;

const IDS = Object.keys(PROBLEMS).filter(isProblem);

const cardsOf = (group: string): Card[] =>
  [
    ...IDS.filter((id) => problemOf(id).group === group),
    ...(group === "print" ? (["art"] as const) : []),
  ].filter((id) => !settings.hidden.includes(id));

const solveOf = (id: Problem): Solve => ({
  kind: "solve",
  id,
  name: problemOf(id).name,
  finish: look.value,
  more: "",
  other: false,
  careful: false,
});

const priceFor = (id: Card) => {
  const price = id === "art" ? null : priceOf(solveOf(id));
  return price === null ? "Price on each style" : `${credits(price)} a photo`;
};

function Seen({ finding, onFix }: { finding: Finding; onFix: () => void }) {
  return (
    <div class="row">
      <span class="minis">
        {finding.goods.slice(0, 3).map((good) => (
          <img key={good.id} class="mini" src={sized(good.photos[0], 120)} alt={good.title} loading="lazy" />
        ))}
      </span>
      <span class="grow">{finding.said}</span>
      <s-button onClick={onFix}>
        {problemOf(finding.problem).verb === "Fix" ? "Fix them" : "Make more"}
      </s-button>
    </div>
  );
}

export default function Start({
  goods,
  waiting,
  onStart,
  onResults,
}: {
  goods: Good[];
  waiting: string;
  onStart: (work: Work | null, picks: Pick[]) => void;
  onResults: () => void;
}) {
  const words = useSignal("");
  const sent = useSignal("");
  useEffect(() => void lookOver(goods), [goods.length]);

  const found = findings(goods).filter(({ problem }) => !settings.hidden.includes(problem));
  const shown = goods.filter((good) => good.photos.length > 0).map(pickOf);

  // Photos the app can already tell have the problem come first. With no idea, staff choose.
  function open(id: Card) {
    if (id === "art") return onStart(null, []);
    const { tries } = problemOf(id);
    const seen = found.find((finding) => finding.problem === id)?.goods.map(pickOf) ?? [];
    const known = id === "background" || id === "small" ? seen : seen.length > 0 ? seen : shown;
    onStart(solveOf(id), mix(known, tries || (id === "small" ? 1 : 0)));
  }

  async function askSidekick() {
    const need = words.value.trim().slice(0, MOST_LETTERS);
    try {
      await tell(`${guide("EXTEND")}. What I need is in the data.`, { need });
      sent.value = "Sent. Sidekick answers in the chat.";
    } catch {
      sent.value = `Sidekick did not get it. Write it in the chat: ${guide("EXTEND")}. I need: ${need}`;
    }
  }

  return (
    <div class="room">
      <div class="studio">
        {waiting && (
          <div class="foot note">
            <s-text>{waiting}</s-text>
            <s-button onClick={onResults}>See them</s-button>
          </div>
        )}
        {found.length > 0 && (
          <div class="stack seen">
            <span class="grow">
              <s-heading>Seen in your store</s-heading>
              <s-text color="subdued">
                {`In the main photos of your newest ${many(shown.length, "product")}. Nothing was changed.`}
              </s-text>
            </span>
            {found.slice(0, MOST_FOUND).map((finding) => (
              <Seen
                key={finding.problem}
                finding={finding}
                onFix={() =>
                  onStart(
                    solveOf(finding.problem),
                    finding.goods.slice(0, finding.problem === "more" ? 1 : settings.most).map(pickOf),
                  )
                }
              />
            ))}
          </div>
        )}
        {GROUPS.map(({ value, title }) => {
          const cards = cardsOf(value);
          return (
            cards.length > 0 && (
              <div class="stack" key={value}>
                <s-heading>{title}</s-heading>
                <div class="problems">
                  {cards.map((id) => {
                    const { title: said, line } = id === "art" ? ART : problemOf(id);
                    return (
                      <button key={id} type="button" class="scene" onClick={() => open(id)}>
                        <Example of={id} />
                        <span class="grow">
                          <span class="name">{said}</span>
                          <s-text color="subdued">{line}</s-text>
                          <s-text color="subdued">{priceFor(id)}</s-text>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )
          );
        })}
        <div class="stack">
          <s-heading>Something else</s-heading>
          <s-text-area
            label="Say it in your own words"
            placeholder="Put it on a beach towel, with sunglasses next to it"
            rows={2}
            value={words.value}
            onInput={(event) => {
              words.value = event.currentTarget.value;
              sent.value = "";
            }}
          />
          <span class="buttons">
            <s-button
              disabled={words.value.trim().length < 3}
              onClick={() =>
                onStart({ kind: "words", name: OWN_WORDS, ...firstWish(words.value.trim()) }, mix(shown, 1))
              }
            >
              Make this photo
            </s-button>
            <s-button variant="tertiary" disabled={words.value.trim().length < 3} onClick={askSidekick}>
              Ask Sidekick to add it to this app
            </s-button>
          </span>
          {sent.value && <s-text color="subdued">{sent.value}</s-text>}
        </div>
        <Setup heading="These are examples. Two steps to your own photos" />
      </div>
    </div>
  );
}
