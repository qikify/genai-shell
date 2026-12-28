import { useSignal } from "@preact/signals";
import { useRef } from "preact/hooks";
import { FinishFields } from "./finish";
import { EVERY, Find, More, useGoods } from "./goods";
import {
  call,
  credits,
  inDraft,
  pause,
  Photos,
  Picture,
  Problem,
  ProductPicker,
  reason,
  Shown,
  sized,
  UploadBox,
  useUploads,
  type Product,
} from "./parts";
import type { Tool } from "./kits/kit";
import { finishSteps, priceOfSteps, sharpenSteps, type Finish } from "./tools";
import { kit as current, use } from "./use";
import type { Store } from "./view";
import { modelOf } from "./work";
import { firstWish, wishCredits, WordsForm, type Wish } from "./words";

interface Version {
  photo: string;
  made: string;
  file: string;
  name: string;
}

const TOOLS: Record<Tool, { label: string; note: string }> = {
  finish: {
    label: "Clean it up",
    note: "Background, size, margin and shadow. The product itself is not redrawn.",
  },
  words: {
    label: "Change it with words",
    note: "New scene, new color, remove something. AI draws a new image.",
  },
  sharpen: { label: "Bigger and sharper", note: "For small or soft photos." },
};

const NAMES: Record<Tool, string> = { finish: "Cleaned up", words: "Changed", sharpen: "Sharper" };

export default function One({ store }: { store: Store }) {
  const kit = current.value;
  const uploads = useUploads();
  const versions = useSignal<Version[]>([]);
  const at = useSignal(0);
  const before = useSignal(false);
  const tool = useSignal<Tool>(kit.tools[0]);
  const finish = useSignal<Finish>({ back: "white", color: kit.color, size: kit.size, margin: kit.margin });
  const wish = useSignal<Wish>(firstWish());
  const fresh = useSignal(false);
  const busy = useSignal<"" | "make" | "save">("");
  const product = useSignal<Product | null>(null);
  const first = useSignal(kit.mainPhoto);
  const saved = useSignal("");
  const problem = useSignal("");
  const owners = useRef(new Map<string, Product>());
  const shelf = useGoods(store.shelf, EVERY, (message) => (problem.value = message));

  const now: Version | undefined = versions.value[at.value];
  const shownUrl = (version?: Version) => (version ? uploads.view(version.photo) : "");

  function open(photo: string) {
    versions.value = [{ photo, made: "", file: "", name: "Original" }];
    at.value = 0;
    before.value = false;
    saved.value = "";
    problem.value = "";
    fresh.value = false;
    product.value = owners.current.get(photo) ?? null;
  }

  function close() {
    versions.value = [];
    at.value = 0;
    product.value = null;
    saved.value = "";
    problem.value = "";
  }

  const samples = () => {
    const from = product.value ?? shelf.goods.find((good) => good.photos.length > 1) ?? shelf.goods[0];
    return from?.photos ?? [];
  };

  async function make(name: Tool, body: object) {
    problem.value = "";
    saved.value = "";
    before.value = false;
    busy.value = "make";
    try {
      const photos = now ? [now.made || (await uploads.saved(now.photo))] : [];
      let url = "";
      if (inDraft()) {
        await pause(1600);
        url = samples()[versions.value.length % Math.max(1, samples().length)] ?? shownUrl(now);
      } else {
        url = (await call("generate", { tool: name, photos, use: use.value, ...body })).url;
      }
      const kept = versions.value.slice(0, at.value + 1);
      versions.value = [
        ...kept,
        { photo: url, made: inDraft() ? "" : url, file: "", name: now ? NAMES[name] : "New image" },
      ];
      at.value = kept.length;
      fresh.value = false;
    } catch (error) {
      problem.value = reason(error);
    } finally {
      busy.value = "";
    }
  }

  const keep = (version: Version, more: object = {}) =>
    call("attach", { url: version.made, file: version.file, alt: product.value?.title ?? "", ...more });

  const swap = (version: Version, change: Partial<Version>) =>
    (versions.value = versions.value.map((entry) =>
      entry.made === version.made ? { ...entry, ...change } : entry,
    ));

  async function rescue(version: Version) {
    if (!version.made || version.file) return;
    try {
      const { file, url } = await keep(version);
      swap(version, { file, photo: url });
    } catch (error) {
      problem.value = reason(error);
    }
  }

  async function save() {
    if (!now?.made && !inDraft()) return;
    problem.value = "";
    busy.value = "save";
    try {
      if (inDraft()) await pause(900);
      else {
        const { file, url } = await keep(now!, { product: product.value?.id, first: first.value });
        swap(now!, { file, photo: url });
      }
      saved.value = product.value ? `Added to ${product.value.title}` : "Saved in Files";
    } catch (error) {
      problem.value = reason(error);
    } finally {
      busy.value = "";
    }
  }

  const price =
    tool.value === "finish"
      ? priceOfSteps(finishSteps(finish.value))
      : tool.value === "sharpen"
        ? priceOfSteps(sharpenSteps())
        : wishCredits(wish.value, now !== undefined);
  const missing = (tool.value === "words" || !now) && wish.value.words.trim().length < 3;

  if (!now && !fresh.value) {
    return (
      <div class="room">
        <div class="studio">
          <Problem said={problem.value} />
          <UploadBox
            uploads={uploads}
            label="Upload a photo to work on"
            onPick={open}
            onFail={(_, message) => {
              close();
              problem.value = message;
            }}
          />
          {kit.tools.includes("words") && (
            <div class="foot note">
              <s-text>No photo yet? Describe the image you want.</s-text>
              <s-button icon="compose" onClick={() => (fresh.value = true)}>
                Start from words
              </s-button>
            </div>
          )}
          {store.earlier.length > 0 && (
            <Photos
              title="Images you made"
              little
              photos={store.earlier.map((entry) => entry.url)}
              onPick={open}
            />
          )}
          <Find shelf={shelf} />
          {shelf.shown.map((good) => (
            <Photos
              key={good.id}
              title={good.title}
              photos={good.photos}
              onPick={(photo) => {
                owners.current.set(photo, good);
                open(photo);
              }}
            />
          ))}
          <More shelf={shelf} />
        </div>
      </div>
    );
  }

  return (
    <div class="room">
      <div class="studio">
        <Problem said={problem.value} />
        <div class="form">
          <div class="stack">
            {now && kit.tools.length > 1 && (
              <s-choice-list
                label="What do you want to do?"
                values={[tool.value]}
                onChange={(event) => (tool.value = event.currentTarget.values[0] as Tool)}
              >
                {kit.tools.map((name) => (
                  <s-choice key={name} value={name}>
                    {TOOLS[name].label}
                    <s-text slot="details" color="subdued">
                      {TOOLS[name].note}
                    </s-text>
                  </s-choice>
                ))}
              </s-choice-list>
            )}

            {now && tool.value === "finish" && (
              <FinishFields finish={finish.value} sameSize onChange={(next) => (finish.value = next)} />
            )}

            {(!now || tool.value === "words") && (
              <WordsForm
                id="one"
                wish={
                  now || modelOf(wish.value.model).make
                    ? wish.value
                    : { ...wish.value, model: firstWish().model }
                }
                withPhoto={now !== undefined}
                label={now ? "What should change?" : "What should the image show?"}
                placeholder={
                  now
                    ? "Put it on a wooden table by a window"
                    : "A gift box with a red ribbon on a snowy doorstep"
                }
                onChange={(next) => (wish.value = next)}
              />
            )}

            <div class="foot">
              <s-text color="subdued">{`About ${credits(price)}`}</s-text>
              <s-button
                variant="primary"
                loading={busy.value === "make"}
                disabled={missing}
                onClick={() =>
                  now
                    ? make(tool.value, { finish: finish.value, ...wish.value })
                    : make("words", { ...wish.value })
                }
              >
                Make image
              </s-button>
            </div>
          </div>

          <div class="stack">
            <div class="foot">
              <span class="buttons">
                <s-button
                  variant="tertiary"
                  icon="chevron-left"
                  onClick={() => (now ? close() : (fresh.value = false))}
                >
                  Another photo
                </s-button>
              </span>
              {at.value > 0 && (
                <s-button variant="tertiary" icon="split" onClick={() => (before.value = !before.value)}>
                  {before.value ? "Show the new one" : "Show the original"}
                </s-button>
              )}
            </div>
            {busy.value === "make" ? (
              <Picture url="" alt="" waiting="Making your image" />
            ) : now ? (
              <Picture
                url={sized(shownUrl(before.value ? versions.value[0] : now), 1200)}
                alt={before.value ? "Original" : now.name}
                waiting="Saving your photo"
                onBroken={() => void rescue(now)}
              />
            ) : (
              <div class="picture center">
                <s-text color="subdued">Your image shows here</s-text>
              </div>
            )}
            {inDraft() && at.value > 0 && <s-text color="subdued">This is a sample</s-text>}
            {versions.value.length > 1 && (
              <div class="strip">
                {versions.value.map((version, index) => (
                  <button
                    key={`${index}${version.made}`}
                    type="button"
                    class="tile"
                    aria-label={`Go back to ${version.name}`}
                    aria-current={index === at.value ? "true" : undefined}
                    onClick={() => {
                      at.value = index;
                      before.value = false;
                      saved.value = "";
                    }}
                  >
                    <Shown url={sized(shownUrl(version), 200)} alt="" kind="thumb">
                      <span class="thumb center">
                        <s-icon type="image" />
                      </span>
                    </Shown>
                  </button>
                ))}
              </div>
            )}
            {now && at.value > 0 && busy.value !== "make" && (
              <div class="stack">
                <div class="use">
                  <ProductPicker
                    id="one-product"
                    label="Choose a product, or save it in Files"
                    products={shelf.goods}
                    value={product.value}
                    head={<Find shelf={shelf} />}
                    onPick={(entry) => {
                      product.value = entry;
                      saved.value = "";
                    }}
                  />
                  <s-button loading={busy.value === "save"} disabled={saved.value !== ""} onClick={save}>
                    {product.value ? "Add to product" : "Save in Files"}
                  </s-button>
                </div>
                {product.value && (
                  <s-checkbox
                    label="Make it the main photo"
                    details="The old photos stay on the product"
                    checked={first.value}
                    onChange={(event) => (first.value = event.currentTarget.checked)}
                  />
                )}
                {saved.value && <s-banner tone="success" heading={saved.value} />}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
