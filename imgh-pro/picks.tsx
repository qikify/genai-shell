import type { Signal } from "@preact/signals";
import {
  EVERY,
  Find,
  inCollection,
  madeHere,
  More,
  thisWeek,
  type Good,
  type Goods,
  type Group,
} from "./goods";
import { inDraft, many, Picker, sized, UploadBox, type Uploads } from "./parts";
import type { Store } from "./view";

export interface Pick extends Good {
  // Empty for an upload.
  product: string;
}

export const pickOf = (good: Good): Pick => ({ ...good, product: good.id });

const uploaded = (token: string): Pick => ({
  id: token,
  product: "",
  title: "",
  type: token,
  photos: [token],
});

// The first of each kind of product, then the rest: a small try then shows how different products come out.
export function mix(picks: Pick[], tries: number): Pick[] {
  const firsts = picks.filter(
    (pick, index) => picks.findIndex((entry) => entry.type === pick.type) === index,
  );
  return [...new Set([...firsts, ...picks])].slice(0, tries);
}

export function Picks({
  heading,
  note,
  store,
  shelf,
  uploads,
  picks,
  most,
  optional = false,
  onNext,
  onProblem,
}: {
  heading: string;
  note: string;
  store: Store;
  shelf: Goods;
  uploads: Uploads;
  picks: Signal<Pick[]>;
  most: number;
  optional?: boolean;
  onNext: () => void;
  onProblem: (error: unknown) => void;
}) {
  const picked = picks.value;
  const change = (next: Pick[]) => (picks.value = next);
  const { shown } = shelf;
  const has = (id: string) => picked.some((pick) => pick.id === id);
  const full = picked.length >= most;
  const toggle = (pick: Pick) =>
    change(has(pick.id) ? picked.filter((entry) => entry.id !== pick.id) : [...picked, pick]);
  const allShown = shown.length > 0 && shown.every((good) => has(good.id));
  const toggleShown = () => {
    const others = picked.filter((pick) => !shown.some((good) => good.id === pick.id));
    change(allShown ? others : [...others, ...shown.map(pickOf)].slice(0, most));
  };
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

  return (
    <div class="stack">
      <s-heading>{heading}</s-heading>
      {!inDraft() && (
        <UploadBox
          uploads={uploads}
          label="Upload a photo, or choose from your products below"
          onPick={(token) => change([...picks.value, uploaded(token)])}
          onFail={(token, message) => {
            change(picks.value.filter((pick) => pick.id !== token));
            onProblem(message);
          }}
        />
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
          {allShown ? "Choose none" : `Choose all ${shown.length}`}
        </s-button>
      </div>
      <div class="goods" aria-busy={shelf.busy ? "true" : undefined}>
        {picked
          .filter((pick) => !pick.product)
          .map((pick) => (
            <button key={pick.id} type="button" class="good" aria-current="true" onClick={() => toggle(pick)}>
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
                {good.photos.some(madeHere) ? "Has a new photo" : many(good.photos.length, "photo")}
              </s-text>
            </span>
          </button>
        ))}
      </div>
      <More shelf={shelf} />
      <div class="foot stay">
        <s-text color="subdued">
          {picked.length === 0
            ? optional
              ? "Choose one, or go on without"
              : "Choose at least one"
            : [`${picked.length} chosen`, full && "the most in one go", note].filter(Boolean).join(", ")}
        </s-text>
        <s-button variant="primary" disabled={picked.length === 0 && !optional} onClick={onNext}>
          Next
        </s-button>
      </div>
    </div>
  );
}
