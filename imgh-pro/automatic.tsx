import { signal } from "@preact/signals";
import { credits } from "./parts";
import { setAutomatic } from "./runs";
import { settings } from "./settings";
import { priceOf, runsAlone, type Automatic, type Work } from "./work";

const rule = signal<Automatic | null>(null);

export function readRule(saved: Automatic): void {
  if (!rule.peek()) rule.value = saved;
}

// Offers the switch for `work`. Without one it only shows a switch that is on, so staff can turn it off.
export function NewProducts({ work, onProblem }: { work?: Work; onProblem: (error: unknown) => void }) {
  const now = rule.value;
  const used = now?.on && now.work ? now.work : work;
  if (!settings.newProducts || !used || !runsAlone(used)) return null;
  const price = priceOf(used);

  async function change(on: boolean) {
    rule.value = { on, work: used ?? null };
    try {
      await setAutomatic(rule.value);
    } catch (error) {
      rule.value = now;
      onProblem(error);
    }
  }

  return (
    <div class="automatic">
      <s-switch
        label="Do the same for new products"
        details={`Each new product gets “${used.name}” by itself and waits here for your yes.${price ? ` About ${credits(price)} each,` : ""} at most 50 a day.`}
        checked={now?.on ?? false}
        onChange={(event) => change(event.currentTarget.checked)}
      />
    </div>
  );
}
