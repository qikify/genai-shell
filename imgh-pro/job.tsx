import { useSignal } from "@preact/signals";
import { useEffect } from "preact/hooks";
import { NewProducts } from "./automatic";
import { isBusy, lookAtAll, seenOf } from "./checkup";
import { Example } from "./examples";
import { FinishFields } from "./finish";
import { EVERY, useGoods } from "./goods";
import { keepLook, sayLook } from "./look";
import { detailsOf, Fields, LookPicture, Styles, type Details } from "./looks";
import { mix, Picks, type Pick } from "./picks";
import { call, credits, inDraft, many, Problem, SettingRow, Shown, sized, useUploads } from "./parts";
import { draws, isAlone, problemOf, type Asked, type Option, type Solve } from "./problems";
import { Compare, groupByRun, Results, type Entry } from "./results";
import { decide, start, trouble } from "./runs";
import { FREE_A_DAY, freePlan, Setup } from "./setup";
import { settings } from "./settings";
import { standsUp, type Finish } from "./tools";
import type { Store } from "./view";
import {
  isBanner,
  isPrint,
  MOST,
  OWN_WORDS,
  priceOf,
  sameWork,
  shotFor,
  turnsOf,
  type Run,
  type Work,
} from "./work";
import { WordsForm } from "./words";

export interface Job {
  key: number;
  // Null for art, until staff choose a style.
  work: Work | null;
  picks: Pick[];
}

interface Wanted {
  pick: Pick;
  photo: string;
  asked: Asked;
}

// Up to this many are shown right here. More go to Results, and only after a small try.
const FEW = 6;
const TRY = 3;
const MOST_COLORS = 3;
const OWN = "own";

// A banner can do without a product.
const NOTHING: Pick = { id: "nothing", product: "", title: "", type: "", photos: [""] };

const again = (value: string): Option => ({ value, label: value, words: value });

// Staff know before they pay that AI draws a photo instead of only cutting it out.
function sayRedrawn(count: number, all: number) {
  const [them, are] = count === 1 ? ["it", "is"] : ["them", "are"];
  const which = count < all ? `${count} of these` : count === 1 ? "This photo" : "These photos";
  return `${which} ${are} too small to enlarge, so AI draws ${them} again, large and sharp. Compare the details before you add ${them}.`;
}

export default function Doing({
  store,
  runs,
  job,
  onBack,
  onResults,
}: {
  store: Store;
  runs: Run[];
  job: Job;
  onBack: () => void;
  onResults: () => void;
}) {
  const problem = useSignal<unknown>(null);
  const uploads = useUploads();
  const shelf = useGoods(store.shelf, EVERY, (error) => (problem.value = error));
  const work = useSignal(job.work);
  const details = useSignal<Details | null>(null);
  const picks = useSignal(job.picks);
  const banner = job.work !== null && isBanner(job.work);
  const view = useSignal<"job" | "photos">(job.picks.length > 0 || banner ? "job" : "photos");
  const answers = useSignal<string[] | null>(null);
  const colors = useSignal<string[]>([]);
  const own = useSignal("");
  const every = useSignal(false);
  const opened = useSignal(false);
  // The runs started here, and what they were asked for.
  const handles = useSignal<string[]>([]);
  const made = useSignal<Work | null>(null);
  const busy = useSignal(false);
  const added = useSignal(0);
  const setup = useSignal(false);

  const now = work.value;
  const solve = now?.kind === "solve" ? now : null;
  const about = solve ? problemOf(solve.id) : null;
  const art = job.work === null;
  const picked = banner && picks.value.length === 0 ? [NOTHING] : picks.value;
  const bare = picked[0] === NOTHING;
  const most = Math.min(settings.most, MOST);

  const id = now && "id" in now ? now.id : "";
  useEffect(() => {
    let current = true;
    details.value = null;
    if (!now) return;
    detailsOf(now)
      .then((found) => {
        if (!current || !work.value) return;
        details.value = found;
        if (work.value.kind === "template" || work.value.kind === "workflow") {
          const usual = Object.fromEntries(found.fields.map((field) => [field.name, field.value]));
          const price = found.credits ?? work.value.credits;
          work.value = { ...work.value, credits: price, values: { ...usual, ...work.value.values } };
        }
      })
      .catch((error) => {
        if (current) problem.value = error;
      });
    return () => {
      current = false;
    };
  }, [id]);

  // The colors a product is sold in save staff from naming them.
  const asksColor = solve?.id === "color";
  const products = asksColor ? picked.map((pick) => pick.product).filter(Boolean) : [];
  useEffect(() => {
    if (products.length === 0 || inDraft()) return;
    call("colors", { products })
      .then((found) => (colors.value = found.colors))
      .catch(() => {});
  }, [products.join()]);

  // What the recipe has to know besides the photo. A product's own colors come first, and the first of
  // them is most likely the one in the photo.
  const question = about?.question;
  const sold = colors.value.map(again);
  const options = [
    ...sold,
    ...(question?.options ?? []).filter(
      ({ value }) => !sold.some((entry) => entry.value.toLowerCase() === value),
    ),
  ];
  const usual =
    sold.length > 1 ? sold.slice(1, 1 + MOST_COLORS).map(({ value }) => value) : (question?.usual ?? []);
  const chosen = answers.value ?? usual;
  const typed = own.value.trim();
  const parts = question
    ? [
        ...chosen.filter((value) => value !== OWN),
        ...(typed && (question.several || chosen[0] === OWN) ? [typed] : []),
      ]
    : [""];

  const photosOf = (pick: Pick) => (every.value ? pick.photos : pick.photos.slice(0, 1));
  const seen = (photo: string) => seenOf(uploads.view(photo) || photo);
  const wanted: Wanted[] = picked.flatMap((pick) =>
    photosOf(pick).flatMap((photo) => {
      // An upload has no name to go by, and a soft shadow suits most things.
      const stands = pick.product ? standsUp(pick.title, pick.type) : true;
      const found = seen(photo);
      const known = found
        ? { busy: isBusy(found), small: found.small, light: found.light, wide: found.wide, tall: found.tall }
        : { busy: true };
      return parts.map((part) => ({
        pick,
        photo,
        asked: { title: pick.title, part, stands, bare, ...known },
      }));
    }),
  );

  // What a photo needs, and so its price, depends on the photo. The page looks before it says a price.
  const looks = now !== null && !bare && (now.kind === "words" || (solve !== null && !isPrint(solve)));
  const photos = looks ? wanted.map(({ photo }) => uploads.view(photo)).filter(Boolean) : [];
  useEffect(() => void lookAtAll(photos), [photos.join()]);
  const unseen = looks && wanted.some(({ photo }) => seen(photo) === undefined);
  // What does not go on a product by itself.
  const homeOf = (pick: Pick) => (banner ? "" : pick.product);
  const all: Entry[] = runs
    .filter((run) => handles.value.includes(run.handle))
    .flatMap((run) => run.shots.map((shot) => ({ run, shot })));
  const entries = all.filter(({ shot }) => shot.state !== "added");
  const changed = made.value !== null && now !== null && !sameWork(made.value, now);
  const left = changed
    ? wanted
    : wanted.filter(
        ({ pick, photo, asked }) =>
          !all.some(
            ({ shot }) =>
              shot.product === homeOf(pick) &&
              shot.before === (uploads.view(photo) || photo) &&
              (shot.part ?? "") === asked.part,
          ),
      );

  const costOf = (some: Wanted[]) => {
    const prices = some.map(({ asked }) => (now ? priceOf(now, asked) : null));
    return prices.some((price) => price === null)
      ? null
      : prices.reduce<number>((sum, price) => sum + price!, 0);
  };
  const priced = (label: string, some: Wanted[]) => {
    const cost = costOf(some);
    return cost === null ? label : `${label}, ${credits(cost)}`;
  };

  const ready =
    now !== null &&
    details.value?.takesPhoto === true &&
    left.length > 0 &&
    (now.kind !== "words" || now.words.trim().length > 2);

  async function launch(some: Wanted[]) {
    if (!now) return;
    if (inDraft()) {
      setup.value = true;
      return;
    }
    problem.value = null;
    trouble.value = null;
    busy.value = true;
    const old = changed ? groupByRun(entries) : [];
    try {
      const shots = await Promise.all(
        some.map(async ({ pick, photo, asked }, index) =>
          shotFor(`a${index + 1}`, homeOf(pick), await uploads.saved(photo), asked),
        ),
      );
      const handle = await start(now, shots);
      handles.value = [...handles.value, handle];
      made.value = now;
      added.value = 0;
      for (const { run, keys } of old) await decide(run, { drop: keys }).catch(() => {});
      if (some.length > FEW) onResults();
    } catch (error) {
      problem.value = error;
    } finally {
      busy.value = false;
    }
  }

  const change = (next: Partial<Solve>) => solve && (work.value = { ...solve, ...next });
  function setFinish(finish: Finish) {
    change({ finish });
    keepLook(finish).catch((error) => (problem.value = error));
  }
  function more() {
    picks.value = [];
    added.value = 0;
    view.value = "photos";
  }

  const cost = costOf(wanted);
  const few = left.length > FEW && all.length === 0;
  const tries = mix(picked, TRY).flatMap((pick) => left.filter((entry) => entry.pick === pick).slice(0, 1));
  const verb = about?.verb ?? "Make";
  function labelFor(count: number) {
    if (count === 0) return parts.length === 0 ? "Choose at least one first" : "Choose a photo first";
    if (changed) return count === 1 ? "Make it again" : "Make them again";
    if (all.length > 0) return `Do the other ${count}`;
    if (verb === "Make") return `Make ${many(count, about?.thing ?? "photo")}`;
    return count === 1 ? "Fix this photo" : `Fix these ${count}`;
  }
  // The store's background, shape and margin matter where the product ends up alone.
  const onLook = solve !== null && isAlone(solve.id) && solve.id !== "rejected";
  const cuts = solve !== null && !draws(solve);
  const redrawn = cuts && isAlone(solve.id) ? left.filter(({ asked }) => draws(solve, asked)).length : 0;
  const turns = now ? left.reduce((sum, { asked }) => sum + turnsOf(now, asked), 0) : 0;

  return (
    <div class="room">
      <div class="studio">
        <Problem error={problem.value || trouble.value} />
        {/* Stays on the page while hidden: an upload stops when its box goes away. */}
        <div hidden={view.value !== "photos"}>
          <Picks
            heading={about?.which ?? (art ? "Choose a photo of the pet or person" : "Choose the photos")}
            note={cost !== null && wanted.length > 0 ? `about ${credits(cost)}` : ""}
            store={store}
            shelf={shelf}
            uploads={uploads}
            picks={picks}
            most={most}
            optional={banner}
            onNext={() => (view.value = "job")}
            onProblem={(error) => (problem.value = error)}
          />
        </div>
        <div class="form" hidden={view.value !== "job"}>
          <div class="stack">
            {about ? (
              <s-text color="subdued">{about.line}</s-text>
            ) : (
              now &&
              now.kind !== "words" && (
                <div class="row">
                  <LookPicture name={now.name} picture={"picture" in now ? now.picture : ""} />
                  <span class="grow name">{now.name}</span>
                  {art && <s-button onClick={() => (work.value = null)}>Change style</s-button>}
                </div>
              )
            )}

            {banner && solve && (
              <s-text-field
                label="What should it say?"
                placeholder={about?.says}
                value={solve.says ?? ""}
                onInput={(event) => change({ says: event.currentTarget.value })}
              />
            )}

            {bare ? (
              <div class="foot">
                <s-text color="subdued">No product on it</s-text>
                <s-button onClick={() => (view.value = "photos")}>Show a product on it</s-button>
              </div>
            ) : (
              <div class="foot">
                <span class="minis">
                  {picked.slice(0, 4).map((pick) => (
                    <Shown
                      key={pick.id}
                      url={sized(uploads.view(pick.photos[0]), 120)}
                      alt={pick.title}
                      kind="mini"
                    >
                      <span class="mini blank" />
                    </Shown>
                  ))}
                  {picked.length > 4 && <s-text color="subdued">{`+${picked.length - 4}`}</s-text>}
                </span>
                <s-button onClick={() => (view.value = "photos")}>Change photos</s-button>
              </div>
            )}

            {question?.several && (
              <div class="stack tight">
                <s-text>{question.label}</s-text>
                <div class="chips">
                  {options.map(({ value, label: said }) => (
                    <button
                      key={value}
                      type="button"
                      class="chip"
                      aria-pressed={chosen.includes(value) ? "true" : "false"}
                      onClick={() =>
                        (answers.value = chosen.includes(value)
                          ? chosen.filter((entry) => entry !== value)
                          : [...chosen, value])
                      }
                    >
                      {said}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {question && !question.several && (
              <s-select
                label={question.label}
                value={chosen[0]}
                onChange={(event) => (answers.value = [event.currentTarget.value])}
              >
                {options.map(({ value, label: said }) => (
                  <s-option key={value} value={value}>
                    {said}
                  </s-option>
                ))}
                {question.own && <s-option value={OWN}>{question.own}</s-option>}
              </s-select>
            )}
            {question?.own && (question.several || chosen[0] === OWN) && (
              <s-text-field
                label={question.own}
                value={own.value}
                onInput={(event) => (own.value = event.currentTarget.value)}
              />
            )}

            {now && "values" in now && details.value && (
              <Fields
                fields={details.value.fields}
                values={now.values}
                onChange={(values) => (work.value = { ...now, values })}
              />
            )}
            {now?.kind === "words" && (
              <WordsForm
                id="job"
                wish={now}
                withPhoto
                label="What should the new photo show?"
                placeholder="On a linen tablecloth, soft morning light"
                details={
                  now.asIs
                    ? "Change any word, then try again."
                    : "The product's name is added for you, and the product stays as it is in the photo."
                }
                onChange={(wish) => (work.value = { ...now, ...wish, name: now.asIs ? now.name : OWN_WORDS })}
              />
            )}

            {solve && wanted.some(({ asked }) => draws(solve, asked)) && (
              <s-text-field
                label="Anything to add? You can leave this empty"
                placeholder={about?.hint}
                value={solve.more}
                onInput={(event) => change({ more: event.currentTarget.value })}
              />
            )}
            {onLook && solve && (
              <div class="stack">
                <span class="buttons">
                  <s-button
                    variant="tertiary"
                    icon="chevron-down"
                    onClick={() => (opened.value = !opened.value)}
                  >
                    {sayLook(solve.finish)}
                  </s-button>
                </span>
                {opened.value && (
                  <FinishFields finish={solve.finish} sameSize={solve.id !== "match"} onChange={setFinish} />
                )}
              </div>
            )}
            {(!about || about.group === "fix") && picked.some((pick) => pick.photos.length > 1) && (
              <div class="settings">
                <SettingRow
                  id="every"
                  label="Photos"
                  value={every.value ? "every" : "main"}
                  rows={[
                    { value: "main", title: "Main photo of each product" },
                    { value: "every", title: "Every photo of each product" },
                  ]}
                  onPick={(value) => (every.value = value === "every")}
                />
              </div>
            )}
            {details.value?.takesPhoto === false && (
              <s-banner tone="warning" heading="This look does not take a photo">
                <s-paragraph>It makes an image from words alone. Choose one that edits a photo.</s-paragraph>
              </s-banner>
            )}

            <div class="stack near">
              {left.length > most && (
                <s-text color="subdued">{`${left.length} photos, ${most} at most in one go`}</s-text>
              )}
              {redrawn > 0 && <s-text color="subdued">{sayRedrawn(redrawn, left.length)}</s-text>}
              {freePlan.value && turns > FREE_A_DAY && (
                <s-text color="subdued">
                  {`A free ImagenHub plan makes ${FREE_A_DAY} images a day. The rest can follow tomorrow, or with a paid plan.`}
                </s-text>
              )}
              {left.length === 0 && all.length > 0 ? (
                entries.length > 0 &&
                !banner && (
                  <span class="buttons">
                    <s-button onClick={more}>Do more products</s-button>
                  </span>
                )
              ) : few ? (
                <span class="buttons">
                  <s-button
                    variant="primary"
                    loading={busy.value || unseen}
                    disabled={!ready}
                    onClick={() => launch(tries)}
                  >
                    {priced(`Try ${tries.length} first`, tries)}
                  </s-button>
                  <s-button
                    disabled={!ready || busy.value || unseen || left.length > most}
                    onClick={() => launch(left)}
                  >
                    {priced(`${verb} all ${left.length}`, left)}
                  </s-button>
                </span>
              ) : (
                <span class="buttons">
                  <s-button
                    variant="primary"
                    loading={busy.value || unseen}
                    disabled={!ready || left.length > most}
                    onClick={() => launch(left)}
                  >
                    {left.length > 0 ? priced(labelFor(left.length), left) : labelFor(0)}
                  </s-button>
                </span>
              )}
            </div>
            {(setup.value || !now) && (
              <Setup
                heading={`Two steps to ${verb === "Fix" ? "fix your own photos" : "make them from your own photos"}`}
              />
            )}
          </div>

          <div class="stack">
            {added.value > 0 && (
              <s-banner tone="success" heading={`${many(added.value, "photo")} added to your products`} />
            )}
            {inDraft() && (art || solve) ? (
              <div class="stack tight">
                <Example of={solve?.id ?? "art"} large />
                <s-text color="subdued">
                  An example, made with ImagenHub. Yours follow once your key is in.
                </s-text>
              </div>
            ) : !now ? (
              <div class="stack">
                <s-heading>Choose a style</s-heading>
                <Styles onPick={(style) => (work.value = style)} />
              </div>
            ) : entries.length > 0 ? (
              <Results
                entries={entries}
                products={shelf.goods}
                thing={about?.thing}
                onAgain={(handle) => (handles.value = [...handles.value, handle])}
                onAdded={(count) => (added.value += count)}
                onProblem={(error) => (problem.value = error)}
              />
            ) : added.value > 0 ? (
              <>
                <NewProducts work={made.value ?? now} onProblem={(error) => (problem.value = error)} />
                <span class="buttons">
                  <s-button variant="primary" onClick={more}>
                    Do more products
                  </s-button>
                  <s-button onClick={onBack}>Something else</s-button>
                </span>
              </>
            ) : (
              picked
                .flatMap((pick) => photosOf(pick).map((photo) => ({ pick, photo })))
                .slice(0, TRY)
                .map(({ pick, photo }) => (
                  <div class="stack tight" key={`${pick.id}${photo}`}>
                    {!bare && <s-text>{pick.title || "Your photo"}</s-text>}
                    <Compare before={uploads.view(photo)} count={parts.length} thing={about?.thing} />
                  </div>
                ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
