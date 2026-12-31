import { signal, useSignal } from "@preact/signals";
import { useEffect } from "preact/hooks";
import { SITE } from "./home";
import { call, credits, inDraft, Problem, Shown } from "./parts";
import { settings } from "./settings";
import { PRODUCT, type Work } from "./work";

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

const ENOUGH = 12;

function shelfOf(question: object) {
  const looks = signal<Look[] | null>(null);
  const problem = signal<unknown>(null);
  let asked = false;
  return {
    looks,
    problem,
    async read(again = false) {
      if (asked && !again) return;
      asked = true;
      problem.value = null;
      looks.value = null;
      try {
        looks.value = (await call("looks", question)).looks;
      } catch (error) {
        problem.value = error;
        looks.value = [];
      }
    },
  };
}

const mine = shelfOf({});
const styles = shelfOf({ styles: true });

export async function detailsOf(work: Work): Promise<Details> {
  if (inDraft() || (work.kind !== "template" && work.kind !== "workflow")) {
    return { takesPhoto: true, credits: null, fields: [] };
  }
  return call("looks", { kind: work.kind, id: work.id });
}

const workOf = (look: Look): Work => ({
  kind: look.kind,
  id: look.id,
  name: look.name,
  picture: look.picture,
  values: {},
  credits: look.credits,
});

const readable = (name: string) => {
  const words = name.replaceAll("_", " ");
  return words[0].toUpperCase() + words.slice(1);
};

export const LookPicture = ({ name, picture }: { name: string; picture: string }) => (
  <Shown url={picture} alt="" kind="look">
    <span class="look blank" aria-hidden="true">
      {name.slice(0, 1).toUpperCase()}
    </span>
  </Shown>
);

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

function Cards({ looks, onPick }: { looks: Look[]; onPick: (work: Work) => void }) {
  return (
    <div class="looks">
      {looks.map((look) => (
        <button
          key={look.id}
          type="button"
          class="scene"
          disabled={look.gone}
          onClick={() => onPick(workOf(look))}
        >
          <LookPicture name={look.name} picture={look.picture} />
          <span class="grow">
            <span class="name">{look.name}</span>
            <s-text color="subdued">
              <span class="about">
                {look.gone ? "Its model was retired. Pick another model for it in ImagenHub." : look.about}
              </span>
            </s-text>
            {!look.gone && look.credits !== null && (
              <s-text color="subdued">{`About ${credits(look.credits)} an image`}</s-text>
            )}
          </span>
        </button>
      ))}
    </div>
  );
}

export function Styles({ onPick }: { onPick: (work: Work) => void }) {
  useEffect(() => void styles.read(), []);
  return (
    <div class="stack">
      <Problem error={styles.problem.value} />
      {styles.looks.value === null ? (
        !styles.problem.value && <Waiting />
      ) : (
        <Cards looks={styles.looks.value} onPick={onPick} />
      )}
      {styles.looks.value?.length === 0 && !styles.problem.value && (
        <s-text color="subdued">ImagenHub has no styles to show right now. Try again later.</s-text>
      )}
    </div>
  );
}

export function Mine({ onPick }: { onPick: (work: Work) => void }) {
  const words = useSignal("");
  const live = !inDraft() && !settings.onlyPinned;
  const read = mine.looks.value;
  useEffect(() => {
    if (live) void mine.read();
  }, []);
  const pinned = settings.pinned.map(
    (entry): Look =>
      read?.find((look) => look.id === entry.id) ?? {
        about: "",
        picture: "",
        gone: false,
        credits: null,
        ...entry,
      },
  );
  const rest = (live ? (read ?? []) : []).filter(
    (look) => !settings.pinned.some((entry) => entry.id === look.id),
  );
  const all = [...pinned, ...rest];
  const wanted = words.value.trim().toLowerCase();
  const waiting = live && read === null;
  const problem = mine.problem.value;

  return (
    <div class="stack">
      <div class="foot">
        <s-text color="subdued">
          Templates and workflows you saved in ImagenHub. Pick one to use it here.
        </s-text>
        {live && (
          <s-button
            variant="tertiary"
            icon="refresh"
            accessibilityLabel="Read my looks again"
            onClick={() => mine.read(true)}
          />
        )}
      </div>
      <Problem error={problem} />
      {all.length > ENOUGH && (
        <s-search-field
          label="Search looks"
          labelAccessibilityVisibility="exclusive"
          placeholder="Search looks"
          value={words.value}
          onInput={(event) => (words.value = event.currentTarget.value)}
        />
      )}
      {all.length > 0 && (
        <Cards looks={all.filter((look) => look.name.toLowerCase().includes(wanted))} onPick={onPick} />
      )}
      {waiting && !problem && <Waiting />}
      {all.length === 0 && !waiting && !problem && (
        <s-empty-state heading={live ? "No looks saved yet" : "Your saved looks show here after Apply"}>
          <s-paragraph>
            A look is a template or workflow saved in ImagenHub: a prompt, a model and its settings, ready to
            use again. You do not need one for the fixes on the first tab.
          </s-paragraph>
          <s-button slot="primary-action" variant="primary" href={`${SITE}/templates`} target="_blank">
            Open ImagenHub
          </s-button>
        </s-empty-state>
      )}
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
