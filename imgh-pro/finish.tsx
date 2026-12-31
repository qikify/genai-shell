import { BACKS, SHADOWS, SIZES, type Back, type Finish, type Shadow, type Size } from "./tools";

export function FinishFields({
  finish,
  sameSize = false,
  onChange,
}: {
  finish: Finish;
  sameSize?: boolean;
  onChange: (finish: Finish) => void;
}) {
  const set = (change: Partial<Finish>) => onChange({ ...finish, ...change });
  return (
    <>
      <s-select
        label="Background"
        details={BACKS.find((entry) => entry.value === finish.back)?.note}
        value={finish.back}
        onChange={(event) => set({ back: event.currentTarget.value as Back })}
      >
        {BACKS.map((entry) => (
          <s-option key={entry.value} value={entry.value}>
            {entry.label}
          </s-option>
        ))}
      </s-select>
      {finish.back === "color" && (
        <s-color-field
          label="Color"
          value={finish.color}
          onChange={(event) => set({ color: event.currentTarget.value.slice(0, 7) })}
        />
      )}
      {finish.back !== "clear" && (
        <s-select
          label="Shadow"
          details={SHADOWS.find((entry) => entry.value === finish.shadow)?.note}
          value={finish.shadow}
          onChange={(event) => set({ shadow: event.currentTarget.value as Shadow })}
        >
          {SHADOWS.map((entry) => (
            <s-option key={entry.value} value={entry.value}>
              {entry.label}
            </s-option>
          ))}
        </s-select>
      )}
      <s-select
        label="Shape"
        value={finish.size}
        onChange={(event) => set({ size: event.currentTarget.value as Size })}
      >
        {sameSize && <s-option value="same">Leave it as it is</s-option>}
        {Object.entries(SIZES).map(([value, { label }]) => (
          <s-option key={value} value={value}>
            {label}
          </s-option>
        ))}
      </s-select>
      {finish.size !== "same" && (
        <s-number-field
          label="Margin around the product"
          suffix="%"
          min={0}
          max={40}
          value={String(finish.margin)}
          onChange={(event) =>
            set({ margin: Math.min(40, Math.max(0, Number(event.currentTarget.value) || 0)) })
          }
        />
      )}
    </>
  );
}
