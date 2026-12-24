import { useSignal } from "@preact/signals";
import { useRef } from "preact/hooks";
import { EVERY, Find, More, useGoods } from "./goods";
import { FIRST_LOOK, LookForm, modelOf, priceOf, type Look } from "./look";
import { MODELS, MOST_PHOTOS } from "./models";
import {
  addToProduct,
  credits,
  inDraft,
  makeImage,
  Photos,
  Picture,
  ProductPicker,
  reason,
  UploadBox,
  useUploads,
  type Made,
  type Product,
} from "./parts";
import type { Store } from "./queue";

export default function Single({ data, onLeave }: { data: Store; onLeave: () => void }) {
  const uploads = useUploads();
  const fresh = useSignal<Made[]>([]);
  const unlisted = fresh.value.filter((entry) => !data.earlier.some((old) => old.id === entry.id));
  const earlier = [...unlisted, ...data.earlier].slice(0, 12);
  const photos = useSignal<string[]>([]);
  const look = useSignal<Look>(FIRST_LOOK);

  const before = useSignal("");
  const made = useSignal<Made | null>(null);
  const busy = useSignal<"" | "make" | "attach">("");
  const product = useSignal<Product | null>(null);
  const added = useSignal(false);
  const problem = useSignal("");
  const shelf = useGoods(data.shelf, EVERY, (message) => (problem.value = message));
  const owners = useRef(new Map<string, Product>());

  const model = modelOf(look.value);
  const used = model.prompt ? photos.value : photos.value.slice(0, 1);
  const left = made.value || busy.value === "make" ? before.value : (used[0] ?? "");
  const missing =
    !model.make && used.length === 0
      ? "Add a photo first"
      : model.prompt && look.value.words.trim().length < 3
        ? "Write a prompt first"
        : "";

  function toggle(url: string) {
    if (photos.value.includes(url)) photos.value = photos.value.filter((entry) => entry !== url);
    else if (!model.prompt) photos.value = [url];
    else photos.value = [...photos.value, url].slice(-MOST_PHOTOS);
  }

  function show(entry: Made) {
    before.value = "";
    made.value = entry;
    added.value = false;
  }

  function editAgain() {
    if (!made.value) return;
    photos.value = [made.value.url];
    look.value = { ...look.value, words: "", model: model.prompt ? model.id : MODELS[0].id };
    made.value = null;
  }

  async function make() {
    problem.value = "";
    added.value = false;
    made.value = null;
    before.value = used[0] ?? "";
    busy.value = "make";
    const from =
      owners.current.get(before.value) ?? data.products.find((entry) => entry.photos.includes(before.value));
    if (from) product.value = from;
    const samples = (from ?? data.products.find((entry) => entry.photos.length > 0))?.photos ?? [];
    try {
      made.value = await makeImage(
        {
          model: model.id,
          prompt: model.prompt ? look.value.words.trim() : "",
          photos: await Promise.all(used.map((url) => uploads.saved(url))),
          choices: look.value.choices,
          trim: !model.prompt && look.value.trim,
        },
        (model.prompt ? samples[samples.length - 1] : samples[1]) ?? uploads.view(before.value),
      );
      if (!inDraft()) fresh.value = [made.value, ...fresh.value];
    } catch (error) {
      problem.value = reason(error);
    } finally {
      busy.value = "";
    }
  }

  async function attach() {
    if (!made.value || !product.value) return;
    problem.value = "";
    busy.value = "attach";
    try {
      await addToProduct(made.value, product.value);
      added.value = true;
    } catch (error) {
      problem.value = reason(error);
    } finally {
      busy.value = "";
    }
  }

  return (
    <s-page heading="One image" inlineSize="large">
      <s-button slot="secondary-actions" onClick={onLeave}>
        Many products
      </s-button>
      <div class="room">
        <div class="studio">
          <div class="form">
            <div class="stack">
              <LookForm
                look={look.value}
                withPhoto={used.length > 0}
                details={used.length > 1 ? "Say image 1, image 2 to tell your photos apart" : undefined}
                onChange={(next) => (look.value = next)}
              >
                <div class="stack tight">
                  <span class="row">
                    <s-text>{model.prompt ? "Photos" : "Photo"}</s-text>
                    {model.make && <s-text color="subdued">optional</s-text>}
                  </span>
                  <div class="chosen">
                    {used.map((url, index) => (
                      <button
                        key={url}
                        type="button"
                        class="tile small"
                        aria-label={`Remove photo ${index + 1}`}
                        onClick={() => toggle(url)}
                      >
                        {uploads.view(url) ? (
                          <img src={uploads.view(url)} alt="" />
                        ) : (
                          <span class="add">
                            <s-spinner accessibilityLabel="Saving your photo" />
                          </span>
                        )}
                        {used.length > 1 && <span class="badge">{index + 1}</span>}
                        <span class="cross">
                          <s-icon type="x" />
                        </span>
                      </button>
                    ))}
                    {used.length < (model.prompt ? MOST_PHOTOS : 1) && (
                      <s-clickable
                        commandFor="photos"
                        border="base"
                        borderStyle="dashed"
                        borderRadius="large"
                        accessibilityLabel="Add a photo"
                      >
                        <span class="add">
                          <s-icon type="plus" />
                        </span>
                      </s-clickable>
                    )}
                  </div>
                </div>
              </LookForm>
              <div class="foot">
                <s-text color="subdued">
                  {missing || `About ${credits(priceOf(look.value, used.length > 0))}`}
                </s-text>
                <s-button
                  variant="primary"
                  loading={busy.value === "make"}
                  disabled={missing !== ""}
                  onClick={make}
                >
                  Make image
                </s-button>
              </div>
            </div>

            <div class="stack">
              {problem.value && (
                <s-banner tone="critical" heading="That did not work">
                  <s-paragraph>{problem.value}</s-paragraph>
                </s-banner>
              )}

              <div class={left ? "pair" : undefined}>
                {left && (
                  <div class="stack tight">
                    <s-text>Before</s-text>
                    <Picture url={uploads.view(left)} alt="Before" waiting="Saving your photo" />
                  </div>
                )}
                <div class="stack tight">
                  <s-text>{left ? "After" : "Your image"}</s-text>
                  {made.value || busy.value === "make" ? (
                    <Picture url={made.value?.url ?? ""} alt="Your image" waiting="Making your image" />
                  ) : (
                    <div class="picture center">
                      <s-text color="subdued">Your image shows here</s-text>
                    </div>
                  )}
                </div>
              </div>

              {inDraft() && made.value?.id === "" && (
                <s-text color="subdued">
                  This is a sample. Real images are made once you apply the draft.
                </s-text>
              )}

              {made.value && (
                <div class="use">
                  <ProductPicker
                    products={shelf.goods}
                    value={product.value}
                    head={<Find shelf={shelf} />}
                    onPick={(entry) => (product.value = entry)}
                  />
                  <s-button
                    loading={busy.value === "attach"}
                    disabled={!product.value || added.value}
                    onClick={attach}
                  >
                    {added.value ? "Added" : "Add to product"}
                  </s-button>
                  <s-button variant="tertiary" onClick={editAgain}>
                    Edit this image
                  </s-button>
                </div>
              )}

              {earlier.length > 0 && (
                <Photos
                  title="Images you made"
                  little
                  photos={earlier.map((entry) => entry.url)}
                  onPick={(url) => show(earlier.find((entry) => entry.url === url)!)}
                />
              )}
            </div>
          </div>
        </div>
      </div>

      <s-modal id="photos" heading={model.prompt ? "Choose photos" : "Choose a photo"}>
        <div class="stack">
          <UploadBox
            uploads={uploads}
            onPick={toggle}
            onFail={(url, message) => {
              photos.value = photos.value.filter((entry) => entry !== url);
              problem.value = message;
            }}
          />
          {earlier.length > 0 && (
            <Photos
              title="Images you made"
              photos={earlier.map((entry) => entry.url)}
              chosen={used}
              onPick={toggle}
            />
          )}
          <Find shelf={shelf} />
          {shelf.shown.map((entry) => (
            <Photos
              key={entry.id}
              title={entry.title}
              photos={entry.photos}
              chosen={used}
              onPick={(url) => {
                owners.current.set(url, entry);
                toggle(url);
              }}
            />
          ))}
          <More shelf={shelf} />
        </div>
        <s-button slot="primary-action" variant="primary" commandFor="photos" command="--hide">
          Done
        </s-button>
      </s-modal>
    </s-page>
  );
}
