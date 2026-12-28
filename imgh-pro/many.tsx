import { useSignal } from "@preact/signals";
import { useEffect, useRef } from "preact/hooks";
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
import { FinishFields } from "./finish";
import { detailsOf, Fields, Gallery, lookIdOf, LookPicture, type Details } from "./looks";
import {
  credits,
  inDraft,
  many,
  Picker,
  Problem,
  reason,
  SettingRow,
  Shown,
  sized,
  UploadBox,
  useUploads,
} from "./parts";
import { Compare, entriesOf, Results } from "./results";
import { decide, setAutomatic, start, trouble } from "./runs";
import { kit as current } from "./use";
import type { Store } from "./view";
import { isBusy, MOST, OWN_WORDS, priceOf, sameWork, shotFor, type Automatic, type Run, type Shot, type Work } from "./work";
import { WordsForm } from "./words";

type Step = "look" | "photos" | "try" | "results";

interface Pick {
  id: string;
  product: string;
  title: string;
  type: string;
  photos: string[];
}

const LABELS: Record<Step, string> = { look: "Look", photos: "Photos", try: "Try", results: "Results" };

const pickOf = (good: Good): Pick => ({ ...good, product: good.id });

function mix(picks: Pick[], tries: number): Pick[] {
  const firsts = picks.filter(
    (pick, index) => picks.findIndex((entry) => entry.type === pick.type) === index,
  );
  return [...new Set([...firsts, ...picks])].slice(0, tries);
}

const isReady = (work: Work | null, details: Details | null) =>
  work !== null &&
  details !== null &&
  details.takesPhoto &&
  (work.kind !== "words" || work.words.trim().length > 2);

function NewProducts({
  rule,
  work,
  onChange,
}: {
  rule: Automatic;
  work: Work | null;
  onChange: (next: Automatic) => void;
}) {
  const used = rule.on && rule.work ? rule.work : work;
  if (!used) return null;
  const price = priceOf(used);
  return (
    <div class="automatic">
      <s-switch
        label="Do the same for new products"
        details={`Each new product gets “${used.name}” by itself and waits here for your yes.${price ? ` About ${credits(price)} each,` : ""} at most 50 a day.`}
        checked={rule.on}
        onChange={(event) => onChange({ on: event.currentTarget.checked, work: used })}
      />
    </div>
  );
}

export default function Many({ store, runs, look }: { store: Store; runs: Run[]; look: Work | null }) {
  const kit = current.value;
  const STEPS: Step[] =
    kit.first === "look" ? ["look", "photos", "try", "results"] : ["photos", "look", "try", "results"];
  const LIMIT = Math.min(kit.most, MOST);
  const uploads = useUploads();
  const entries = entriesOf(runs);
  const step = useSignal<Step>(entries.length > 0 ? "results" : STEPS[0]);
  const work = useSignal<Work | null>(look);
  const details = useSignal<Details | null>(null);
  const picks = useSignal<Pick[]>([]);
  const every = useSignal(false);
  const trial = useSignal("");
  const busy = useSignal<"" | "try" | "all" | "add">("");
  const added = useSignal(0);
  const main = useSignal(kit.mainPhoto);
  const seeded = useRef(false);
  // The price a look showed when it was tapped. It runs by itself only at that price.
  const tapped = useRef<number | null>(null);
  const problem = useSignal("");
  const rule = useSignal<Automatic>(store.automatic);
  const owners = useRef(new Map<string, string[]>());
  const shelf = useGoods(store.shelf, EVERY, (message) => (problem.value = message));

  const chosen = work.value;
  const lookId = chosen ? lookIdOf(chosen) : "";
  useEffect(() => {
    let current = true;
    details.value = null;
    if (!chosen) return;
    const shown = tapped.current;
    tapped.current = null;
    detailsOf(chosen)
      .then((found) => {
        if (!current || !work.value) return;
        details.value = found;
        if (work.value.kind === "template" || work.value.kind === "workflow") {
          const usual = Object.fromEntries(found.fields.map((field) => [field.name, field.value]));
          const price = found.credits ?? work.value.credits;
          work.value = { ...work.value, credits: price, values: { ...usual, ...work.value.values } };
        }
        const filled = found.fields.every((field) => field.value !== "");
        if (shown !== null && shown === priceOf(work.value) && filled && isReady(work.value, found))
          void tryFew();
      })
      .catch((error) => {
        if (current) problem.value = reason(error);
      });
    return () => {
      current = false;
    };
  }, [lookId]);
  useEffect(() => {
    if (look) go("photos", look);
  }, [look]);
  const firsts = shelf.goods.filter(EVERY.match).slice(0, kit.tries);
  useEffect(() => {
    if (seeded.current || firsts.length === 0) return;
    seeded.current = true;
    if (picks.value.length === 0) picks.value = firsts.map(pickOf);
  }, [firsts.length]);

  const sampleOf = (shot: Shot) => {
    const others = (owners.current.get(shot.product) ?? []).filter((photo) => photo !== shot.before);
    return others[others.length - 1] ?? shot.before;
  };

  const picked = picks.value;
  const photosOf = (pick: Pick) => (every.value ? pick.photos : pick.photos.slice(0, 1));
  const total = picked.reduce((sum, pick) => sum + photosOf(pick).length, 0);
  const full = total >= LIMIT;
  const has = (id: string) => picked.some((pick) => pick.id === id);

  const test = runs.find((run) => run.handle === trial.value);
  const sameLook = test !== undefined && chosen !== null && sameWork(test.work, chosen);
  const testing = test?.shots.some(isBusy) ?? false;
  const tries = mix(picked, kit.tries).map((pick) => ({ pick, photo: pick.photos[0] }));
  const shotOf = (pick: Pick, photo: string) =>
    sameLook
      ? test.shots.find(
          (shot) => shot.product === pick.product && shot.before === (uploads.view(photo) || photo),
        )
      : undefined;
  const rest = picked.flatMap((pick) =>
    photosOf(pick)
      .filter((photo) => !shotOf(pick, photo))
      .map((photo) => ({ pick, photo })),
  );
  const addable = (sameLook ? test.shots : []).filter((shot) => shot.state === "ready" && shot.product);
  const spent = (sameLook ? test.shots : []).filter((shot) => shot.credits > 0);
  const known = chosen ? priceOf(chosen) : null;
  const each = spent.length > 0 ? spent.reduce((sum, shot) => sum + shot.credits, 0) / spent.length : known;

  function go(next: Step, with_: Work | null = work.value) {
    problem.value = "";
    trouble.value = "";
    if (next !== "results") added.value = 0;
    work.value = with_;
    step.value = next;
  }
  function pickLook(next: Work) {
    if (chosen && lookIdOf(next) === lookId) return go("try");
    const color = next.kind === "fix" && next.id === "color";
    tapped.current = picked.length > 0 && !color ? priceOf(next) : null;
    go(picked.length > 0 ? "try" : "photos", next);
  }
  const reachable = (next: Step) =>
    next === "results"
      ? entries.length > 0 || added.value > 0
      : next === "try"
        ? picked.length > 0 && chosen !== null
        : next === STEPS[0] || (STEPS[0] === "look" ? chosen !== null : picked.length > 0);

  const toggle = (pick: Pick) => {
    picks.value = has(pick.id) ? picked.filter((entry) => entry.id !== pick.id) : [...picked, pick];
  };
  const { shown } = shelf;
  const allShown = shown.length > 0 && shown.every((good) => has(good.id));
  const toggleShown = () => {
    const others = picked.filter((pick) => !shown.some((good) => good.id === pick.id));
    picks.value = allShown ? others : [...others, ...shown.map(pickOf)].slice(0, LIMIT);
  };

  async function launch(name: "try" | "all", wanted: { pick: Pick; photo: string }[]): Promise<string> {
    problem.value = "";
    busy.value = name;
    try {
      const shots = await Promise.all(
        wanted.map(async ({ pick, photo }, index) => {
          owners.current.set(pick.product, pick.photos);
          return shotFor(`a${index + 1}`, pick.product, pick.title, await uploads.saved(photo));
        }),
      );
      return await start(work.value!, shots, sampleOf);
    } catch (error) {
      problem.value = reason(error);
      return "";
    } finally {
      busy.value = "";
    }
  }

  async function tryFew() {
    const old = test;
    added.value = 0;
    trial.value = await launch("try", tries);
    if (old && trial.value) {
      const keys = old.shots.filter((shot) => shot.state !== "added").map((shot) => shot.key);
      await decide(old, { drop: keys }).catch(() => {});
    }
  }

  async function makeAll() {
    if (rest.length > 0 && !(await launch("all", rest))) return;
    trial.value = "";
    added.value = 0;
    step.value = "results";
  }

  async function addTried() {
    if (!test) return;
    problem.value = "";
    busy.value = "add";
    const count = addable.length;
    try {
      await decide(test, { add: addable.map((shot) => shot.key), first: main.value });
      added.value += count;
    } catch (error) {
      problem.value = reason(error);
    } finally {
      busy.value = "";
    }
  }

  async function change(next: Automatic) {
    const before = rule.value;
    rule.value = next;
    try {
      await setAutomatic(next);
    } catch (error) {
      rule.value = before;
      problem.value = reason(error);
    }
  }

  const groups: Group[] = [
    { ...EVERY, end: store.all },
    { ...EVERY, value: "one", title: "Only one photo", match: (good) => good.photos.length === 1 },
    { ...EVERY, value: "week", title: "Added this week", end: store.week, search: thisWeek() },
    ...store.collections.map(({ id, title, amount }) => ({
      ...EVERY,
      value: id,
      title,
      end: amount,
      search: inCollection(id),
    })),
  ];

  const priceLine = () => {
    if (rest.length === 0) return "";
    if (rest.length > LIMIT) return `${rest.length} photos, ${LIMIT} at most in one go`;
    if (each === null)
      return sameLook
        ? "This look's price is not known yet"
        : `This look's price is not known. You see it after the first ${tries.length}.`;
    if (sameLook) return `About ${credits(each * rest.length)} for the other ${rest.length}`;
    if (total <= tries.length) return `About ${credits(each * tries.length)}`;
    return `About ${credits(each * tries.length)} to try, ${Math.round(each * total)} for all ${total}`;
  };

  return (
    <div class="room">
      <div class="studio">
        <div class="steps" role="list">
          {STEPS.map((name, index) => (
            <button
              key={name}
              type="button"
              class="step"
              aria-current={name === step.value ? "step" : undefined}
              disabled={busy.value !== "" || !reachable(name)}
              onClick={() => go(name)}
            >
              <span class="number">{index + 1}</span>
              {LABELS[name]}
              {name === "results" && entries.length > 0 && <s-text color="subdued">{entries.length}</s-text>}
            </button>
          ))}
        </div>

        <Problem said={problem.value || trouble.value} />

        {step.value === "look" && (
          <div class="stack wide">
            {picked.length > 0 && (
              <div class="foot note">
                <span class="row">
                  {tries.map(({ pick, photo }) => (
                    <Shown key={pick.id} url={sized(uploads.view(photo), 120)} alt={pick.title} kind="mini">
                      <span class="mini" />
                    </Shown>
                  ))}
                  <span>
                    {`Tap a look to try it on ${tries.length === 1 ? "this photo" : `these ${tries.length} photos`}`}
                  </span>
                </span>
                <s-button onClick={() => go("photos")}>Change photos</s-button>
              </div>
            )}
            <Gallery chosen={chosen} tries={tries.length} onPick={pickLook} />
          </div>
        )}

        <div class="stack" hidden={step.value !== "photos"}>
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
              {allShown ? "Choose none" : `Choose all ${shown.length}`}
            </s-button>
          </div>
          <div class="goods" aria-busy={shelf.busy ? "true" : undefined}>
            {picked
              .filter((pick) => !pick.product)
              .map((pick) => (
                <button
                  key={pick.id}
                  type="button"
                  class="good"
                  aria-current="true"
                  onClick={() => toggle(pick)}
                >
                  <span class="shot">
                    {uploads.view(pick.id) ? (
                      <img src={sized(uploads.view(pick.id), 400)} alt="" />
                    ) : (
                      <span class="shot center">
                        <s-spinner accessibilityLabel="Saving your photo" />
                      </span>
                    )}
                    <span class="check" />
                  </span>
                  <span class="grow">Your photo</span>
                </button>
              ))}
            {shown.map((good) => (
              <button
                key={good.id}
                type="button"
                class="good"
                aria-current={has(good.id) ? "true" : undefined}
                disabled={full && !has(good.id)}
                onClick={() => toggle(pickOf(good))}
              >
                <span class="shot">
                  <img src={sized(good.photos[0], 400)} alt="" loading="lazy" />
                  <span class="check" />
                </span>
                <span class="grow">
                  {good.title}
                  <s-text color="subdued">
                    {good.photos.some(madeHere) ? "Has a new image" : many(good.photos.length, "photo")}
                  </s-text>
                </span>
              </button>
            ))}
          </div>
          <More shelf={shelf} />
          <UploadBox
            uploads={uploads}
            label="Or upload a photo that is not on a product yet"
            onPick={(token) =>
              (picks.value = [
                ...picks.value,
                { id: token, product: "", title: "", type: token, photos: [token] },
              ])
            }
            onFail={(token, message) => {
              picks.value = picks.value.filter((pick) => pick.id !== token);
              problem.value = message;
            }}
          />
          {kit.newProducts && rule.value.on && (
            <NewProducts rule={rule.value} work={chosen} onChange={change} />
          )}
          <div class="foot stay">
            <s-text color="subdued">
              {picked.length === 0
                ? "Choose the photos to work on"
                : `${picked.length} chosen${full ? ", the most in one go" : ""}`}
            </s-text>
            <s-button variant="primary" disabled={picked.length === 0} onClick={() => go(chosen ? "try" : "look")}>
              Next
            </s-button>
          </div>
        </div>

        {step.value === "try" && chosen && (
          <div class="form">
            <div class="stack">
              <div class="row">
                <LookPicture
                  name={chosen.name}
                  picture={"picture" in chosen ? chosen.picture : ""}
                  icon={chosen.kind === "words" ? "compose" : undefined}
                />
                <span class="grow">
                  <span class="name">{chosen.name}</span>
                  {known !== null && <s-text color="subdued">{`About ${credits(known)} an image`}</s-text>}
                </span>
                <s-button variant="tertiary" onClick={() => go("look")}>
                  Change
                </s-button>
              </div>
              {details.value === null ? (
                <s-loading-state accessibilityLabel="Reading this look">
                  <s-skeleton blockSize="56px" />
                </s-loading-state>
              ) : (
                <>
                  {"values" in chosen && (
                    <Fields
                      fields={details.value.fields}
                      values={chosen.values}
                      onChange={(values) => (work.value = { ...chosen, values })}
                    />
                  )}
                  {chosen.kind === "match" && (
                    <FinishFields
                      finish={chosen.finish}
                      onChange={(finish) => (work.value = { ...chosen, finish })}
                    />
                  )}
                  {chosen.kind === "fix" && chosen.id === "color" && (
                    <s-color-field
                      label="Background color"
                      value={chosen.color}
                      onChange={(event) =>
                        (work.value = { ...chosen, color: event.currentTarget.value.slice(0, 7) })
                      }
                    />
                  )}
                  {chosen.kind === "words" && (
                    <WordsForm
                      id="many"
                      wish={chosen}
                      withPhoto
                      label="What should the new image show?"
                      placeholder="On a linen tablecloth, soft morning light"
                      details={
                        chosen.asIs
                          ? "Change any word, then try again."
                          : "The product's name is added for you, and the product stays as it is in the photo."
                      }
                      onChange={(wish) =>
                        (work.value = { ...chosen, ...wish, name: chosen.asIs ? chosen.name : OWN_WORDS })
                      }
                    />
                  )}
                  {!details.value.takesPhoto && (
                    <s-banner tone="warning" heading="This look does not take a photo">
                      <s-paragraph>
                        It makes an image from words alone. Choose one that edits a photo.
                      </s-paragraph>
                    </s-banner>
                  )}
                </>
              )}
              {picked.some((pick) => pick.photos.length > 1) && (
                <div class="settings">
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
                </div>
              )}
              {!sameLook ? (
                <div class="foot">
                  <s-text color="subdued">{priceLine()}</s-text>
                  <s-button
                    variant="primary"
                    disabled={!isReady(chosen, details.value)}
                    loading={busy.value === "try"}
                    onClick={tryFew}
                  >
                    {`Try ${tries.length}`}
                  </s-button>
                </div>
              ) : (
                <>
                  {added.value > 0 && (
                    <s-banner
                      tone="success"
                      heading={`${many(added.value, "image")} added to your products`}
                    />
                  )}
                  {addable.length > 0 && (
                    <div class="foot">
                      <s-checkbox
                        label="Make them the main photos"
                        details="The old photos stay on the products"
                        checked={main.value}
                        onChange={(event) => (main.value = event.currentTarget.checked)}
                      />
                      <s-button
                        variant={rest.length === 0 ? "primary" : "secondary"}
                        disabled={testing}
                        loading={busy.value === "add"}
                        onClick={addTried}
                      >
                        {`Add these ${addable.length}`}
                      </s-button>
                    </div>
                  )}
                  <div class="foot">
                    <s-text color="subdued">{priceLine()}</s-text>
                    <span class="buttons">
                      <s-button
                        disabled={testing || busy.value === "all"}
                        loading={busy.value === "try"}
                        onClick={tryFew}
                      >
                        {each === null ? "Try again" : `Try again, about ${credits(each * tries.length)}`}
                      </s-button>
                      {rest.length > 0 ? (
                        <s-button
                          variant="primary"
                          disabled={testing || rest.length > LIMIT || busy.value === "add"}
                          loading={busy.value === "all"}
                          onClick={makeAll}
                        >
                          {`Make the other ${rest.length}`}
                        </s-button>
                      ) : (
                        <s-button onClick={() => go("photos")}>Choose more photos</s-button>
                      )}
                    </span>
                  </div>
                </>
              )}
            </div>
            <div class="stack">
              {sameLook
                ? test.shots.map((shot) => (
                    <div class="stack tight" key={shot.key}>
                      <s-text>{shot.title || "Your photo"}</s-text>
                      <Compare shot={shot} before={shot.before} wait="" />
                    </div>
                  ))
                : tries.map(({ pick, photo }) => (
                    <div class="stack tight" key={pick.id}>
                      <s-text>{pick.title || "Your photo"}</s-text>
                      <Compare before={uploads.view(photo)} wait="Your image shows here" />
                    </div>
                  ))}
              {inDraft() && sameLook && <s-text color="subdued">These are samples</s-text>}
            </div>
          </div>
        )}

        {step.value === "results" &&
          (entries.length > 0 ? (
            <Results
              entries={entries}
              products={shelf.goods}
              sampleOf={sampleOf}
              head={null}
              onAdded={(count) => {
                added.value = count;
                picks.value = [];
              }}
              onProblem={(error) => (problem.value = reason(error))}
            />
          ) : (
            <div class="stack">
              <s-heading>{`${many(added.value, "image")} added to your products`}</s-heading>
              {kit.newProducts && <NewProducts rule={rule.value} work={chosen} onChange={change} />}
              <div class="foot end">
                <s-button variant="primary" onClick={() => go(STEPS[0])}>
                  Make more
                </s-button>
              </div>
            </div>
          ))}
      </div>
    </div>
  );
}
