import { useSignal } from "@preact/signals";
import {
  BACKGROUNDS,
  MODELS,
  MOST_PHOTOS,
  QUALITIES,
  RESOLUTIONS,
  SHAPES,
  START,
  type Choices,
} from "./models";
import {
  addToProduct,
  credits,
  inDraft,
  makeImage,
  Photos,
  Picker,
  Picture,
  ProductPicker,
  reason,
  SettingRow,
  UploadBox,
  useUploads,
  type Data,
  type Made,
  type Product,
} from "./parts";

export default function Full({ data }: { data: Data }) {
  const { products } = data;
  const uploads = useUploads();
  const fresh = useSignal<Made[]>([]);
  const earlier = [...fresh.value, ...data.earlier].slice(0, 12);
  const photos = useSignal<string[]>([]);
  const words = useSignal("");
  const modelId = useSignal(MODELS[0].id);
  const choices = useSignal<Choices>(START);
  const trim = useSignal(false);

  const before = useSignal("");
  const made = useSignal<Made | null>(null);
  const busy = useSignal<"" | "make" | "attach">("");
  const product = useSignal<Product | null>(null);
  const added = useSignal(false);
  const problem = useSignal("");

  const model = MODELS.find((entry) => entry.id === modelId.value) ?? MODELS[0];
  const used = model.prompt ? photos.value : photos.value.slice(0, 1);
  const pick = (entry: typeof model) => (used.length > 0 ? entry.edit : (entry.make ?? entry.edit));
  const run = pick(model);
  const left = made.value || busy.value === "make" ? before.value : (used[0] ?? "");
  const missing =
    !model.make && used.length === 0
      ? "Add a photo first"
      : model.prompt && words.value.trim().length < 3
        ? "Write a prompt first"
        : "";

  const price = (change: Partial<Choices>) => credits(run.credits({ ...choices.value, ...change }));
  const set = <K extends keyof Choices>(name: K, value: Choices[K]) =>
    (choices.value = { ...choices.value, [name]: value });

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
    if (!model.prompt) modelId.value = MODELS[0].id;
    words.value = "";
    made.value = null;
  }

  async function make() {
    problem.value = "";
    added.value = false;
    made.value = null;
    before.value = used[0] ?? "";
    busy.value = "make";
    const from = products.find((entry) => entry.photos.includes(before.value));
    if (from) product.value = from;
    const samples = (from ?? products.find((entry) => entry.photos.length > 0))?.photos ?? [];
    try {
      made.value = await makeImage(
        {
          model: model.id,
          prompt: model.prompt ? words.value.trim() : "",
          photos: await Promise.all(used.map((url) => uploads.saved(url))),
          choices: choices.value,
          trim: !model.prompt && trim.value,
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
    <s-page heading="ImagenHub" inlineSize="large">
      <div class="room">
        <div class="studio">
          <div class="form">
            <div class="stack">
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
                    end: credits(pick(entry).credits(choices.value)),
                  }))}
                  onPick={(value) => (modelId.value = value)}
                />
              </div>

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

              {model.prompt && (
                <s-text-area
                  label="Prompt"
                  details={used.length > 1 ? "Say image 1, image 2 to tell your photos apart" : undefined}
                  rows={5}
                  value={words.value}
                  onInput={(event) => (words.value = event.currentTarget.value)}
                />
              )}
              {!model.prompt && (
                <s-checkbox
                  label="Crop to the product"
                  details="Cuts away the empty space around it"
                  checked={trim.value}
                  onChange={(event) => (trim.value = event.currentTarget.checked)}
                />
              )}
              {run.settings.length > 0 && (
                <div class="settings">
                  {run.settings.includes("shape") && (
                    <SettingRow
                      id="shape"
                      label="Shape"
                      value={choices.value.shape}
                      rows={SHAPES.map((entry) => ({
                        value: entry.value,
                        title: entry.label,
                        ratio: entry.value,
                      }))}
                      onPick={(value) => set("shape", value as Choices["shape"])}
                    />
                  )}
                  {run.settings.includes("resolution") && (
                    <SettingRow
                      id="resolution"
                      label="Resolution"
                      value={choices.value.resolution}
                      rows={RESOLUTIONS.map((entry) => ({
                        value: entry.value,
                        title: entry.label,
                        end: price({ resolution: entry.value }),
                      }))}
                      onPick={(value) => set("resolution", value as Choices["resolution"])}
                    />
                  )}
                  {run.settings.includes("quality") && (
                    <SettingRow
                      id="quality"
                      label={model.qualityLabel ?? "Quality"}
                      value={choices.value.quality}
                      rows={QUALITIES.map((entry) => ({
                        value: entry.value,
                        title: entry.label,
                        end: price({ quality: entry.value }),
                      }))}
                      onPick={(value) => set("quality", value as Choices["quality"])}
                    />
                  )}
                  {run.settings.includes("background") && (
                    <SettingRow
                      id="background"
                      label="Background"
                      value={choices.value.background}
                      rows={BACKGROUNDS.map((entry) => ({
                        value: entry.value,
                        title: entry.label,
                        note: entry.note,
                      }))}
                      onPick={(value) => set("background", value as Choices["background"])}
                    />
                  )}
                </div>
              )}
              <div class="foot">
                <s-text color="subdued">{missing || `About ${credits(run.credits(choices.value))}`}</s-text>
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
                    products={products}
                    value={product.value}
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
          {products
            .filter((entry) => entry.photos.length > 0)
            .map((entry) => (
              <Photos
                key={entry.id}
                title={entry.title}
                photos={entry.photos}
                chosen={used}
                onPick={toggle}
              />
            ))}
        </div>
        <s-button slot="primary-action" variant="primary" commandFor="photos" command="--hide">
          Done
        </s-button>
      </s-modal>
    </s-page>
  );
}
