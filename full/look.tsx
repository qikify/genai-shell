import type { ComponentChildren } from "preact";
import { BACKGROUNDS, MODELS, QUALITIES, RESOLUTIONS, SHAPES, START, type Choices } from "./models";
import { credits, Picker, SettingRow, type Row } from "./parts";

export interface Look {
  model: string;
  words: string;
  choices: Choices;
  trim: boolean;
}

export const FIRST_LOOK: Look = { model: MODELS[0].id, words: "", choices: START, trim: false };

export const modelOf = (look: Look) => MODELS.find((entry) => entry.id === look.model) ?? MODELS[0];

export const runOf = (look: Look, withPhoto: boolean) => {
  const model = modelOf(look);
  return withPhoto ? model.edit : (model.make ?? model.edit);
};

export const priceOf = (look: Look, withPhoto = true) => runOf(look, withPhoto).credits(look.choices);

export function LookForm({
  look,
  withPhoto,
  details,
  placeholder,
  children,
  extra,
  onChange,
}: {
  look: Look;
  withPhoto: boolean;
  details?: string;
  placeholder?: string;
  children?: ComponentChildren;
  extra?: ComponentChildren;
  onChange: (look: Look) => void;
}) {
  const model = modelOf(look);
  const run = runOf(look, withPhoto);
  const set = (change: Partial<Choices>) => onChange({ ...look, choices: { ...look.choices, ...change } });
  const price = (change: Partial<Choices>) => credits(run.credits({ ...look.choices, ...change }));
  const rows: Record<keyof Choices, Row[]> = {
    shape: SHAPES.map((entry) => ({ value: entry.value, title: entry.label, ratio: entry.value })),
    resolution: RESOLUTIONS.map((entry) => ({
      value: entry.value,
      title: entry.label,
      end: price({ resolution: entry.value }),
    })),
    quality: QUALITIES.map((entry) => ({
      value: entry.value,
      title: entry.label,
      end: price({ quality: entry.value }),
    })),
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
      <div class="stack tight">
        <s-text>Model</s-text>
        <Picker
          id="model"
          label="Choose a model"
          value={model.id}
          rows={MODELS.map((entry) => ({
            value: entry.id,
            title: entry.label,
            note: entry.note,
            end: credits(priceOf({ ...look, model: entry.id }, withPhoto)),
          }))}
          onPick={(value) => onChange({ ...look, model: value })}
        />
      </div>
      {children}
      {model.prompt ? (
        <s-text-area
          label="Prompt"
          details={details}
          placeholder={placeholder}
          rows={5}
          value={look.words}
          onInput={(event) => onChange({ ...look, words: event.currentTarget.value })}
        />
      ) : (
        <s-checkbox
          label="Crop to the product"
          details="Cuts away the empty space around it"
          checked={look.trim}
          onChange={(event) => onChange({ ...look, trim: event.currentTarget.checked })}
        />
      )}
      {(extra || run.settings.length > 0) && (
        <div class="settings">
          {extra}
          {run.settings.map((name) => (
            <SettingRow
              key={name}
              id={name}
              label={labels[name]}
              value={look.choices[name]}
              rows={rows[name]}
              onPick={(value) => set({ [name]: value })}
            />
          ))}
        </div>
      )}
    </>
  );
}
