import { useSignal } from "@preact/signals";
import {
  BACKGROUNDS,
  MODELS,
  QUALITIES,
  RESOLUTIONS,
  SHAPES,
  START,
  type Choices,
  type Run as ModelRun,
  type Shape,
} from "./models";
import { credits, Picker, SettingRow, type Row } from "./parts";
import { look } from "./look";
import { settings } from "./settings";
import type { Size } from "./tools";
import { modelOf } from "./work";

export interface Wish {
  model: string;
  words: string;
  choices: Choices;
}

const offered = () => MODELS.filter((entry) => entry.prompt && settings.models.includes(entry.id));

const LIKE: Record<Size, Shape> = { same: "1:1", square: "1:1", portrait: "3:4", landscape: "4:3" };

export const firstWish = (words = ""): Wish => ({
  model: (offered()[0] ?? MODELS[0]).id,
  words,
  choices: { ...START, resolution: "2K", shape: LIKE[look.value.size] },
});

const runOf = (id: string, withPhoto: boolean): ModelRun => {
  const model = modelOf(id);
  return withPhoto ? model.edit : (model.make ?? model.edit);
};

export const wishCredits = (wish: Wish, withPhoto: boolean) =>
  runOf(wish.model, withPhoto).credits(wish.choices);

export function WordsForm({
  id,
  wish,
  withPhoto,
  label,
  details,
  placeholder,
  onChange,
}: {
  id: string;
  wish: Wish;
  withPhoto: boolean;
  label: string;
  details?: string;
  placeholder: string;
  onChange: (wish: Wish) => void;
}) {
  const open = useSignal(false);
  const model = modelOf(wish.model);
  const run = runOf(wish.model, withPhoto);
  const set = (change: Partial<Choices>) => onChange({ ...wish, choices: { ...wish.choices, ...change } });
  const price = (change: Partial<Choices>) => credits(run.credits({ ...wish.choices, ...change }));
  const rows: Record<keyof Choices, Row[]> = {
    shape: SHAPES.map((entry) => ({ value: entry.value, title: entry.label, ratio: entry.value })),
    resolution: RESOLUTIONS.map(({ value, label: title }) => ({
      value,
      title,
      end: price({ resolution: value }),
    })),
    quality: QUALITIES.map(({ value, label: title }) => ({ value, title, end: price({ quality: value }) })),
    background: BACKGROUNDS.map((entry) => ({ value: entry.value, title: entry.label, note: entry.note })),
  };
  const labels: Record<keyof Choices, string> = {
    shape: "Shape",
    resolution: "Resolution",
    quality: model.qualityLabel ?? "Quality",
    background: "Background",
  };
  return (
    <>
      <s-text-area
        label={label}
        details={details}
        placeholder={placeholder}
        rows={4}
        value={wish.words}
        onInput={(event) => onChange({ ...wish, words: event.currentTarget.value })}
      />
      <span class="buttons">
        <s-button variant="tertiary" icon="chevron-down" onClick={() => (open.value = !open.value)}>
          {[model.label, run.settings.includes("resolution") && wish.choices.resolution]
            .filter(Boolean)
            .join(", ")}
        </s-button>
      </span>
      {open.value && (
        <>
          <Picker
            id={`${id}-model`}
            label="Choose a model"
            value={model.id}
            rows={offered()
              .filter((entry) => withPhoto || entry.make)
              .map((entry) => ({
                value: entry.id,
                title: entry.label,
                note: entry.note,
                end: credits(runOf(entry.id, withPhoto).credits(wish.choices)),
              }))}
            onPick={(value) => onChange({ ...wish, model: value })}
          />
          {run.settings.length > 0 && (
            <div class="settings">
              {run.settings.map((name) => (
                <SettingRow
                  key={name}
                  id={`${id}-${name}`}
                  label={labels[name]}
                  value={wish.choices[name]}
                  rows={rows[name]}
                  onPick={(value) => set({ [name]: value })}
                />
              ))}
            </div>
          )}
        </>
      )}
    </>
  );
}
