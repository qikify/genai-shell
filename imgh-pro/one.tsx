import { useSignal } from "@preact/signals";
import { useEffect, useRef } from "preact/hooks";
import { isBusy, lookAtAll, seenOf } from "./checkup";
import { FinishFields } from "./finish";
import { EVERY, Find, More, useGoods, type Good } from "./goods";
import { look } from "./look";
import {
  call,
  credits,
  inDraft,
  Photos,
  Picture,
  Problem,
  ProductPicker,
  Shown,
  sized,
  UploadBox,
  useUploads,
  type Product,
} from "./parts";
import { settings } from "./settings";
import { Setup } from "./setup";
import { finishSteps, priceOfSteps, sharpenSteps, standsUp, type Finish } from "./tools";
import type { Store } from "./view";
import { modelOf } from "./work";
import { firstWish, wishCredits, WordsForm, type Wish } from "./words";

type Tool = "finish" | "words" | "sharpen";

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

const ORDER: Tool[] = ["finish", "words", "sharpen"];
const NAMES: Record<Tool, string> = { finish: "Cleaned up", words: "Changed", sharpen: "Sharper" };

export default function One({ store }: { store: Store }) {
  const uploads = useUploads();
  const versions = useSignal<Version[]>([]);
  const at = useSignal(0);
  const before = useSignal(false);
  const tool = useSignal<Tool>("finish");
  const finish = useSignal<Finish>(look.value);
  const wish = useSignal<Wish>(firstWish());
  const fresh = useSignal(false);
  const busy = useSignal<"" | "make" | "save">("");
  const product = useSignal<Product | null>(null);
  const first = useSignal(settings.mainPhoto);
  const saved = useSignal("");
  const setup = useSignal(false);
  const problem = useSignal<unknown>(null);
  const owners = useRef(new Map<string, Good>());
  const shelf = useGoods(store.shelf, EVERY, (error) => (problem.value = error));

  const now: Version | undefined = versions.value[at.value];
  const shownUrl = (version?: Version) => (version ? uploads.view(version.photo) : "");

  function open(photo: string) {
    versions.value = [{ photo, made: "", file: "", name: "Original" }];
    at.value = 0;
    before.value = false;
    saved.value = "";
    problem.value = null;
    fresh.value = false;
    product.value = owners.current.get(photo) ?? null;
  }

  function close() {
    versions.value = [];
    at.value = 0;
    product.value = null;
    saved.value = "";
    problem.value = null;
  }

  async function make(name: Tool, body: object) {
    if (inDraft()) {
      setup.value = true;
      return;
    }
    problem.value = null;
    saved.value = "";
    before.value = false;
    busy.value = "make";
    try {
      const photos = now ? [now.made || (await uploads.saved(now.photo))] : [];
      const { url } = await call("generate", { tool: name, photos, ...body });
      const kept = versions.value.slice(0, at.value + 1);
      versions.value = [...kept, { photo: url, made: url, file: "", name: now ? NAMES[name] : "New image" }];
      at.value = kept.length;
      fresh.value = false;
    } catch (error) {
      problem.value = error;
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
      problem.value = error;
    }
  }

  async function save() {
    if (!now?.made) return;
    problem.value = null;
    busy.value = "save";
    try {
      const { file, url } = await keep(now, { product: product.value?.id, first: first.value });
      swap(now, { file, photo: url });
      saved.value = product.value ? `Added to ${product.value.title}` : "Saved in Files";
    } catch (error) {
      problem.value = error;
    } finally {
      busy.value = "";
    }
  }

  const good = now ? owners.current.get(versions.value[0].photo) : undefined;
  const photo = shownUrl(now);
  useEffect(() => void lookAtAll([photo]), [photo]);
  const found = seenOf(photo);
  const stands = good ? standsUp(good.title, good.type) : true;
  const kind = { stands, busy: found ? isBusy(found) : true, light: found?.light };
  const price =
    tool.value === "finish"
      ? priceOfSteps(finishSteps(finish.value, kind))
      : tool.value === "sharpen"
        ? priceOfSteps(sharpenSteps())
        : wishCredits(wish.value, now !== undefined);
  const missing = (tool.value === "words" || !now) && wish.value.words.trim().length < 3;

  if (!now && !fresh.value) {
    return (
      <div class="room">
        <div class="studio">
          <Problem error={problem.value} />
          {!inDraft() && (
            <UploadBox
              uploads={uploads}
              label="Upload a photo to work on"
              onPick={open}
              onFail={(_, message) => {
                close();
                problem.value = message;
              }}
            />
          )}
          <div class="foot note">
            <s-text>No photo yet? Describe the image you want.</s-text>
            <s-button icon="compose" onClick={() => (fresh.value = true)}>
              Start from words
            </s-button>
          </div>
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
        <Problem error={problem.value} />
        <div class="form">
          <div class="stack">
            {now && (
              <s-choice-list
                name="tool"
                label="What do you want to do?"
                values={[tool.value]}
                onChange={(event) => (tool.value = event.currentTarget.values[0] as Tool)}
              >
                {ORDER.map((name) => (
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
                    ? make(tool.value, { finish: finish.value, ...kind, ...wish.value })
                    : make("words", { ...wish.value })
                }
              >
                Make image
              </s-button>
            </div>
            {setup.value && <Setup heading="Two steps to edit your own photos" />}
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
