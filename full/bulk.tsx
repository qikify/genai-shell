import { useSignal } from "@preact/signals";
import {
  EVERY,
  Find,
  inCollection,
  madeHere,
  More,
  thisWeek,
  useGoods,
  type Good,
  type Group,
} from "./goods";
import { FIRST_LOOK, LookForm, modelOf, priceOf, type Look } from "./look";
import { MODELS } from "./models";
import { credits, inDraft, Picker, Picture, reason, SettingRow, sized } from "./parts";
import { useQueue, type Entry, type Queue, type Shot, type Store } from "./queue";
import { MOST_AT_ONCE, type Automatic } from "./records";

const STEPS = [
  { step: 1, label: "Products" },
  { step: 2, label: "Look" },
  { step: 3, label: "Review" },
];

const TRIES = 3;

const images = (count: number) => (count === 1 ? "1 image" : `${count} images`);
const goods = (count: number) => (count === 1 ? "1 product" : `${count} products`);

const ONE_PHOTO: Group = {
  value: "one",
  title: "Only one photo",
  search: "",
  match: (good) => good.photos.length === 1,
};

const isWorking = (entry: Entry) => entry.state === "waiting" || entry.state === "making";

function lastLook(entries: Entry[]): Look {
  const look: Look | null = JSON.parse(entries[0]?.look || "null");
  return look && MODELS.some((model) => model.id === look.model) ? look : FIRST_LOOK;
}

function mix(chosen: Good[]): Good[] {
  const firsts = chosen.filter(
    (good, index) => chosen.findIndex((entry) => entry.type === good.type) === index,
  );
  return [...new Set([...firsts, ...chosen])].slice(0, TRIES);
}

function Compare({ entry, before, wait }: { entry?: Entry; before: string; wait: string }) {
  return (
    <div class="pair close">
      <Picture url={sized(before, 600)} alt="Before" waiting="" />
      {entry?.state === "failed" ? (
        <div class="picture center said">
          <s-text color="subdued">{entry.problem || "This one did not work"}</s-text>
        </div>
      ) : entry ? (
        <Picture
          url={entry.image && !isWorking(entry) ? sized(entry.image.url, 600) : ""}
          alt="After"
          waiting={entry.state === "waiting" ? "In line" : "Making"}
        />
      ) : (
        <div class="picture center">
          <s-text color="subdued">{wait}</s-text>
        </div>
      )}
    </div>
  );
}

function NewProducts({
  queue,
  look,
  onChange,
}: {
  queue: Queue;
  look: Look;
  onChange: (next: Automatic) => void;
}) {
  const { on } = queue.automatic;
  const used = queue.automatic.on && queue.automatic.look ? queue.automatic.look : look;
  const words = used.words.trim();
  const prompt = modelOf(used).prompt && words ? ` The prompt stays “${words}”.` : "";
  return (
    <div class="automatic">
      <s-switch
        label="Do the same for new products"
        details={`Each new product gets its image by itself and waits here for your approval.${prompt} ${modelOf(used).label}, about ${credits(priceOf(used))} each, at most 50 a day.`}
        checked={on}
        onChange={(event) => onChange({ on: event.currentTarget.checked, look: used })}
      />
    </div>
  );
}

export default function Bulk({
  store,
  saved,
  onSingle,
}: {
  store: Store;
  saved: Entry[];
  onSingle: () => void;
}) {
  const queue = useQueue(saved, store);
  const step = useSignal(
    queue.entries.some((entry) => entry.origin === "bulk" && entry.state !== "added") ? 3 : 1,
  );
  const chosen = useSignal<Good[]>([]);
  const look = useSignal<Look>(lastLook(queue.entries));
  const every = useSignal(false);
  const busy = useSignal<"" | "start" | "add" | "other">("");
  const added = useSignal(0);
  const problem = useSignal("");
  const shelf = useGoods(
    store.shelf,
    store.products.some(ONE_PHOTO.match) ? ONE_PHOTO : EVERY,
    (message) => (problem.value = message),
  );

  const open = queue.entries.filter((entry) => entry.state !== "added");
  const done = new Set(
    queue.entries.filter((entry) => entry.state === "added").map((entry) => entry.product),
  );
  const arrived = open.filter((entry) => entry.origin === "new" && entry.state === "ready");

  const groups: Group[] = [
    { ...EVERY, end: store.all },
    ONE_PHOTO,
    { ...EVERY, value: "week", title: "Added this week", end: store.week, search: thisWeek() },
    ...store.collections.map(({ id, title, amount }) => ({
      ...EVERY,
      value: id,
      title,
      end: amount,
      search: inCollection(id),
    })),
  ];
  const { shown } = shelf;

  const picked = chosen.value;
  const isChosen = (good: Good) => picked.some((entry) => entry.id === good.id);
  const full = picked.length >= MOST_AT_ONCE;
  const allShown = shown.length > 0 && (shown.every(isChosen) || (full && shown.some(isChosen)));
  const several = picked.some((good) => good.photos.length > 1);
  const shotsOf = (good: Good): Shot[] =>
    (every.value ? good.photos : good.photos.slice(0, 1)).map((photo) => ({ product: good, photo }));
  const shots = picked.flatMap(shotsOf);

  const key = JSON.stringify(look.value);
  const price = priceOf(look.value);
  const made = (shot: Shot) =>
    open.find(
      (entry) => entry.look === key && entry.product === shot.product.id && entry.before === shot.photo,
    );
  const trials = mix(picked).flatMap((good) => shotsOf(good).slice(0, 1));
  const tried = trials.length > 0 && trials.every(made);
  const trying = trials.some((shot) => ["waiting", "making"].includes(made(shot)?.state ?? ""));
  const rest = shots.filter((shot) => !made(shot));
  const few = shots.length <= TRIES;
  const tooMany = rest.length > MOST_AT_ONCE;

  const working = open.filter(isWorking);
  const ready = open.filter((entry) => entry.state === "ready");
  const failed = open.filter((entry) => entry.state === "failed").length;

  const toggle = (good: Good) =>
    (chosen.value = isChosen(good) ? picked.filter((entry) => entry.id !== good.id) : [...picked, good]);

  const toggleShown = () => {
    const others = picked.filter((entry) => !shown.some((good) => good.id === entry.id));
    chosen.value = allShown ? others : [...others, ...shown].slice(0, MOST_AT_ONCE);
  };

  async function run(name: "start" | "add" | "other", work: () => Promise<void>) {
    problem.value = "";
    busy.value = name;
    try {
      await work();
    } catch (error) {
      problem.value = reason(error);
    } finally {
      busy.value = "";
    }
  }

  const tryFew = () =>
    run("start", async () => {
      await queue.drop(open.filter((entry) => trials.some((shot) => shot.product.id === entry.product)));
      await queue.start(trials, look.value);
    });

  const makeAll = () =>
    run("start", async () => {
      if (rest.length > 0) await queue.start(rest, look.value);
      added.value = 0;
      step.value = 3;
    });

  const addAll = () =>
    run("add", async () => {
      const count = ready.length;
      await queue.add(ready);
      added.value = count;
      chosen.value = [];
    });

  const setRule = (next: Automatic) => void run("other", () => queue.setAutomatic(next));

  const go = (next: number) => {
    problem.value = "";
    if (next !== 3) added.value = 0;
    step.value = next;
  };
  const reachable = (next: number) =>
    next === 1 || (next === 2 ? picked.length > 0 : open.length > 0 || added.value > 0);

  return (
    <s-page heading="ImagenHub" inlineSize="large">
      <s-button slot="secondary-actions" onClick={onSingle}>
        One image
      </s-button>
      <div class="room">
        <div class="studio">
          <div class="steps" role="list">
            {STEPS.map((entry) => (
              <button
                key={entry.step}
                type="button"
                class="step"
                aria-current={entry.step === step.value ? "step" : undefined}
                disabled={busy.value !== "" || !reachable(entry.step)}
                onClick={() => go(entry.step)}
              >
                <span class="number">{entry.step}</span>
                {entry.label}
                {entry.step === 3 && open.length > 0 && <s-text color="subdued">{open.length}</s-text>}
              </button>
            ))}
          </div>

          {problem.value && (
            <s-banner tone="critical" heading="That did not work">
              <s-paragraph>{problem.value}</s-paragraph>
            </s-banner>
          )}

          {step.value === 1 && (
            <div class="stack">
              {arrived.length > 0 && (
                <div class="foot note">
                  <s-text>{`${images(arrived.length)} for new products, waiting for your approval`}</s-text>
                  <s-button onClick={() => go(3)}>Review</s-button>
                </div>
              )}
              <div class="use">
                <div class="grow">
                  <Find shelf={shelf} />
                </div>
                <Picker
                  id="show"
                  label="Show"
                  value={shelf.group}
                  rows={groups}
                  onPick={(value) => shelf.show(groups.find((entry) => entry.value === value) ?? EVERY)}
                />
                <s-button disabled={shelf.busy || shown.length === 0} onClick={toggleShown}>
                  {allShown ? "Choose none" : shown.length > 1 ? `Choose all ${shown.length}` : "Choose all"}
                </s-button>
              </div>
              <div class="goods" aria-busy={shelf.busy ? "true" : undefined}>
                {shown.map((good) => {
                  const on = isChosen(good);
                  return (
                    <button
                      key={good.id}
                      type="button"
                      class="good"
                      aria-current={on ? "true" : undefined}
                      disabled={full && !on}
                      onClick={() => toggle(good)}
                    >
                      <span class="shot">
                        <img src={sized(good.photos[0], 400)} alt="" loading="lazy" />
                        <span class="check" />
                      </span>
                      <span class="grow">
                        {good.title}
                        <s-text color="subdued">
                          {done.has(good.id) || good.photos.some(madeHere)
                            ? "Has a new image"
                            : good.photos.length === 1
                              ? "1 photo"
                              : `${good.photos.length} photos`}
                        </s-text>
                      </span>
                    </button>
                  );
                })}
              </div>
              <More shelf={shelf} />
              {queue.automatic.on && <NewProducts queue={queue} look={look.value} onChange={setRule} />}
              <div class="foot stay">
                <s-text color="subdued">
                  {picked.length === 0
                    ? "Choose the products to make images for"
                    : `${goods(picked.length)} chosen${full ? ", the most in one go" : ""}`}
                </s-text>
                <s-button variant="primary" disabled={picked.length === 0} onClick={() => go(2)}>
                  Next
                </s-button>
              </div>
            </div>
          )}

          {step.value === 2 && (
            <div class="form">
              <div class="stack">
                <LookForm
                  look={look.value}
                  withPhoto
                  placeholder="On a linen tablecloth, soft morning light"
                  details="Leave it empty and each product gets a scene that suits it. The product's name and type are added for you."
                  extra={
                    several && (
                      <SettingRow
                        id="every"
                        label="Photos"
                        value={every.value ? "every" : "main"}
                        rows={[
                          { value: "main", title: "Main photo" },
                          { value: "every", title: "Every photo" },
                        ]}
                        onPick={(value) => (every.value = value === "every")}
                      />
                    )
                  }
                  onChange={(next) => (look.value = next)}
                />
                {few || tried ? (
                  <div class="foot">
                    <s-text color="subdued">
                      {tooMany
                        ? `${rest.length} photos, ${MOST_AT_ONCE} at most in one go`
                        : rest.length > 0
                          ? `About ${credits(price * rest.length)}`
                          : "All made"}
                    </s-text>
                    <span class="buttons">
                      {tried && (
                        <s-button disabled={trying} onClick={tryFew}>
                          Try again
                        </s-button>
                      )}
                      <s-button
                        variant="primary"
                        disabled={trying || tooMany}
                        loading={busy.value === "start"}
                        onClick={makeAll}
                      >
                        {rest.length === 0
                          ? "Review"
                          : tried
                            ? `Make the other ${rest.length}`
                            : `Make ${images(rest.length)}`}
                      </s-button>
                    </span>
                  </div>
                ) : (
                  <div class="foot">
                    <s-text color="subdued">
                      {`${credits(price * trials.length)} to try, about ${price * shots.length} for all ${shots.length}`}
                    </s-text>
                    <s-button variant="primary" loading={busy.value === "start"} onClick={tryFew}>
                      {`Try ${trials.length} first`}
                    </s-button>
                  </div>
                )}
              </div>
              <div class="stack">
                {trials.map((shot) => (
                  <div class="stack tight" key={shot.product.id}>
                    <s-text>{shot.product.title}</s-text>
                    <Compare entry={made(shot)} before={shot.photo} wait="Your image shows here" />
                  </div>
                ))}
                {inDraft() && tried && (
                  <s-text color="subdued">
                    These are samples. Real images are made once you apply the draft.
                  </s-text>
                )}
              </div>
            </div>
          )}

          {step.value === 3 && (
            <div class="stack">
              {added.value > 0 && open.every((entry) => entry.origin === "new") ? (
                <>
                  <s-heading>{`${images(added.value)} added to your products`}</s-heading>
                  <NewProducts queue={queue} look={look.value} onChange={setRule} />
                  <div class="foot end">
                    <s-button variant="primary" onClick={() => go(1)}>
                      Choose more products
                    </s-button>
                  </div>
                </>
              ) : (
                <>
                  <div class="stack tight">
                    <s-heading>
                      {working.length > 0
                        ? `${ready.length} of ${images(open.length)} ready`
                        : `${images(ready.length)} ready${failed > 0 ? `, ${failed} did not work` : ""}`}
                    </s-heading>
                    {working.length > 0 && (
                      <>
                        <div class="bar">
                          <span style={{ inlineSize: `${(100 * ready.length) / open.length}%` }} />
                        </div>
                        {queue.left.length > 0 ? (
                          <div class="foot note">
                            <s-text>{`${images(queue.left.length)} still in line`}</s-text>
                            <s-button onClick={() => queue.makeNow(queue.left)}>Make now</s-button>
                          </div>
                        ) : (
                          <s-text color="subdued">
                            Keep this page open. If you close it, the rest are still made, only later.
                          </s-text>
                        )}
                      </>
                    )}
                  </div>
                  <div class="cards">
                    {open.map((entry) => (
                      <div class="stack tight" key={entry.handle}>
                        <Compare entry={entry} before={entry.before} wait="" />
                        <div class="row">
                          <span class="grow">
                            {entry.title}
                            {entry.origin === "new" && <s-text color="subdued">New product</s-text>}
                          </span>
                          <s-button
                            variant="tertiary"
                            icon="refresh"
                            accessibilityLabel="Make it again"
                            disabled={isWorking(entry)}
                            onClick={() => run("other", () => queue.again(entry))}
                          />
                          <s-button
                            variant="tertiary"
                            icon="x"
                            accessibilityLabel="Leave this one out"
                            onClick={() => run("other", () => queue.drop([entry]))}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                  <div class="foot stay">
                    <s-text color="subdued">Each image goes to its own product</s-text>
                    <s-button
                      variant="primary"
                      loading={busy.value === "add"}
                      disabled={ready.length === 0}
                      onClick={addAll}
                    >
                      {ready.length > 0 ? `Add ${images(ready.length)}` : "Add images"}
                    </s-button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </s-page>
  );
}
