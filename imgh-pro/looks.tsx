import { signal, useSignal } from "@preact/signals";
import { useEffect } from "preact/hooks";
import { SITE } from "./home";
import type { Source } from "./kits/kit";
import { START } from "./models";
import { call, credits, inDraft, Problem, reason, Shown } from "./parts";
import { FIXES, type Fix } from "./tools";
import { kit as current } from "./use";
import { MATCH, OWN_WORDS, priceOf, PRODUCT, type Work } from "./work";
import { firstWish } from "./words";

export interface Look {
  kind: "template" | "workflow";
  id: string;
  name: string;
  about: string;
  picture: string;
  gone: boolean;
  credits: number | null;
}

export interface Field {
  name: string;
  value: string;
  options: string[];
}

export interface Details {
  takesPhoto: boolean;
  credits: number | null;
  fields: Field[];
}

const FIX_NAMES = Object.keys(FIXES) as Fix[];
export type Icon = "image" | "paint-bucket" | "eraser" | "expand" | "workflow" | "compose";

const FIX_ICONS: Record<Fix, Icon> = {
  white: "image",
  color: "paint-bucket",
  clear: "eraser",
  sharpen: "expand",
};
const ENOUGH = 12;

const mine = signal<Look[] | null>(null);
const problem = signal("");
let asked = false;

async function readLooks() {
  asked = true;
  problem.value = "";
  mine.value = null;
  try {
    const { looks } = await call("looks");
    mine.value = looks;
  } catch (error) {
    problem.value = reason(error);
    mine.value = [];
  }
}

export async function detailsOf(work: Work): Promise<Details> {
  if (inDraft() || (work.kind !== "template" && work.kind !== "workflow")) {
    return { takesPhoto: true, credits: null, fields: [] };
  }
  return call("looks", { kind: work.kind, id: work.id });
}

export const workOf = (look: Look): Work => ({
  kind: look.kind,
  id: look.id,
  name: look.name,
  picture: look.picture,
  values: {},
  credits: look.credits,
});

export const fixOf = (id: Fix): Work => ({
  kind: "fix",
  id,
  name: FIXES[id].name,
  color: current.value.color,
});

export function matchWork(): Work {
  const { color, margin, size } = current.value;
  const back = color.toUpperCase() === "#FFFFFF" ? "white" : "color";
  return {
    kind: "match",
    name: MATCH,
    finish: { back, color, margin, size: size === "same" ? "square" : size },
  };
}

export const wordsWork = (): Work => ({ kind: "words", name: OWN_WORDS, ...firstWish() });

const starter = (name: string, words: string): Work => ({
  kind: "words",
  name,
  model: "nano-banana-3",
  words,
  choices: START,
  asIs: true,
});

// The words are those of kits/looks/PROMPT.md.
const STARTERS: { icon: Icon; about: string; work: Work }[] = [
  {
    icon: "image",
    about: "Valentine's Day to start with. Write any season.",
    work: starter(
      "Season photos",
      "Place the product in a Valentine's Day setting that suits it, as a photo for an online store. Keep the product exactly as it is in the photo: same shape, colors, material, text and details.",
    ),
  },
  {
    icon: "expand",
    about: "The same table and light for all of them",
    work: starter(
      "One scene for every product",
      "Place the product on a light oak table by a window, soft morning light, a plain wall behind. Same camera height and distance every time, the product in the middle. Keep the product exactly as it is in the photo: same shape, colors, material, text and details.",
    ),
  },
  {
    icon: "paint-bucket",
    about: "Takes the print and puts it on a white mug",
    work: starter(
      "One design on another product",
      "Take the printed design from the product in the photo and print it on a plain white ceramic mug. Copy the design exactly: same drawing, colors, letters and layout. Show only the new product on a light background, as a photo for an online store.",
    ),
  },
];

export function lookIdOf(work: Work): string {
  if (work.kind === "words") return work.asIs ? `words:${work.name}` : "words";
  return `${work.kind}:${"id" in work ? work.id : ""}`;
}

export function priceFor(work: Work, tries: number): string {
  const price = priceOf(work);
  if (price === null) return "Price not known yet";
  return tries > 0 ? `About ${credits(price * tries)} for ${tries}` : `About ${credits(price)} an image`;
}

const readable = (name: string) => {
  const words = name.replaceAll("_", " ");
  return words[0].toUpperCase() + words.slice(1);
};

export function LookPicture({ name, picture, icon }: { name: string; picture: string; icon?: Icon }) {
  return (
    <Shown url={picture} alt="" kind="look">
      <span class="look blank" aria-hidden="true">
        {icon ? <s-icon type={icon} /> : name.slice(0, 1).toUpperCase()}
      </span>
    </Shown>
  );
}

function Card({
  name,
  about,
  price,
  picture,
  icon,
  on,
  off,
  onPick,
}: {
  name: string;
  about: string;
  price?: string;
  picture: string;
  icon?: Icon;
  on: boolean;
  off?: boolean;
  onPick: () => void;
}) {
  return (
    <button
      type="button"
      class="scene"
      aria-current={on ? "true" : undefined}
      disabled={off}
      onClick={onPick}
    >
      <LookPicture name={name} picture={picture} icon={icon} />
      <span class="grow">
        <span class="name">{name}</span>
        {about && (
          <s-text color="subdued">
            <span class="about">{about}</span>
          </s-text>
        )}
        {price && <s-text color="subdued">{price}</s-text>}
      </span>
    </button>
  );
}

const Waiting = () => (
  <div class="looks">
    {Array.from({ length: 6 }, (_, index) => (
      <div class="scene" key={index}>
        <s-skeleton blockSize="110px" />
        <s-skeleton inlineSize="70%" />
      </div>
    ))}
  </div>
);

interface Choice {
  chosen: Work | null;
  tries: number;
  onPick: (work: Work) => void;
}

const Starters = ({ chosen, tries, onPick }: Choice) => (
  <div class="stack">
    <s-heading>Looks to start with</s-heading>
    <div class="looks fixes">
      {STARTERS.map(({ icon, about, work }) => (
        <Card
          key={work.name}
          name={work.name}
          about={about}
          price={priceFor(work, tries)}
          picture=""
          icon={icon}
          on={chosen?.name === work.name}
          onPick={() => onPick(work)}
        />
      ))}
    </div>
  </div>
);

function Mine({ chosen, tries, onPick }: Choice) {
  const kit = current.value;
  const words = useSignal("");
  const live = !inDraft() && !kit.onlyPinned;
  useEffect(() => {
    if (live && !asked) void readLooks();
  }, []);
  const pinned = kit.pinned.map(
    (entry): Look =>
      mine.value?.find((look) => look.id === entry.id) ?? {
        about: "",
        picture: "",
        gone: false,
        credits: null,
        ...entry,
      },
  );
  const rest = (live ? (mine.value ?? []) : []).filter(
    (look) => !kit.pinned.some((entry) => entry.id === look.id),
  );
  const all = [...pinned, ...rest];
  const wanted = words.value.trim().toLowerCase();
  const shown = all.filter((look) => look.name.toLowerCase().includes(wanted));
  const chosenId = chosen && "id" in chosen ? chosen.id : "";

  return (
    <div class="stack">
      <div class="foot">
        <s-heading>Your looks in ImagenHub</s-heading>
        {live && (
          <s-button
            variant="tertiary"
            icon="refresh"
            accessibilityLabel="Read my looks again"
            onClick={readLooks}
          />
        )}
      </div>
      <Problem said={problem.value} />
      {all.length > ENOUGH && (
        <s-search-field
          label="Search looks"
          labelAccessibilityVisibility="exclusive"
          placeholder="Search looks"
          value={words.value}
          onInput={(event) => (words.value = event.currentTarget.value)}
        />
      )}
      {shown.length > 0 && (
        <div class="looks">
          {shown.map((look) => (
            <Card
              key={look.id}
              name={look.name}
              about={
                look.gone ? "Its model was retired. Pick another model for it in ImagenHub." : look.about
              }
              price={look.gone ? "" : priceFor(workOf(look), tries)}
              picture={look.picture}
              icon={look.kind === "workflow" ? "workflow" : undefined}
              on={look.id === chosenId}
              off={look.gone}
              onPick={() => onPick(workOf(look))}
            />
          ))}
        </div>
      )}
      {live && mine.value === null && !problem.value && <Waiting />}
      {all.length === 0 && !(live && mine.value === null) && !problem.value && (
        <s-empty-state heading={live ? "No looks saved yet" : "Your saved looks show here after Apply"}>
          <s-paragraph>
            A look is a template or workflow saved in ImagenHub: a prompt, a model and its settings, ready to
            use again. Save one there, or ask Sidekick to save one for you.
          </s-paragraph>
          <s-button slot="primary-action" variant="primary" href={`${SITE}/templates`} target="_blank">
            Open ImagenHub
          </s-button>
        </s-empty-state>
      )}
    </div>
  );
}

export function Gallery({ chosen, tries, onPick }: Choice) {
  const kit = current.value;
  const has = (source: Source) => kit.sources.includes(source);
  const match = matchWork();
  return (
    <div class="stack wide">
      {has("fixes") && (
        <div class="stack">
          <s-heading>Quick fixes</s-heading>
          <div class="looks fixes">
            <Card
              name={match.name}
              about="Same size, margin and background for every photo"
              price={priceFor(match, tries)}
              picture=""
              icon="image"
              on={chosen?.kind === "match"}
              onPick={() => onPick(match)}
            />
            {FIX_NAMES.map((id) => (
              <Card
                key={id}
                name={FIXES[id].name}
                about={FIXES[id].about}
                price={priceFor(fixOf(id), tries)}
                picture=""
                icon={FIX_ICONS[id]}
                on={chosen?.kind === "fix" && chosen.id === id}
                onPick={() => onPick(fixOf(id))}
              />
            ))}
            {has("words") && (
              <Card
                name="Say it in your own words"
                about="A new scene or style from one sentence"
                price={priceFor(wordsWork(), tries)}
                picture=""
                icon="compose"
                on={chosen?.kind === "words" && !chosen.asIs}
                onPick={() => onPick(wordsWork())}
              />
            )}
          </div>
        </div>
      )}
      {has("mine") && kit.first === "look" && <Starters chosen={chosen} tries={tries} onPick={onPick} />}
      {has("mine") && <Mine chosen={chosen} tries={tries} onPick={onPick} />}
    </div>
  );
}

export function Fields({
  fields,
  values,
  onChange,
}: {
  fields: Field[];
  values: Record<string, string>;
  onChange: (values: Record<string, string>) => void;
}) {
  if (fields.length === 0) return null;
  const set = (name: string, value: string) => onChange({ ...values, [name]: value });
  const free = fields.some((field) => field.options.length === 0);
  return (
    <div class="stack">
      {fields.map((field) =>
        field.options.length > 0 ? (
          <s-select
            key={field.name}
            label={readable(field.name)}
            value={values[field.name] ?? field.value}
            onChange={(event) => set(field.name, event.currentTarget.value)}
          >
            {field.options.map((option) => (
              <s-option key={option} value={option}>
                {option}
              </s-option>
            ))}
          </s-select>
        ) : (
          <s-text-field
            key={field.name}
            label={readable(field.name)}
            value={values[field.name] ?? field.value}
            onInput={(event) => set(field.name, event.currentTarget.value)}
          />
        ),
      )}
      {free && <s-text color="subdued">{`Write ${PRODUCT} where each product's own name should go.`}</s-text>}
    </div>
  );
}
