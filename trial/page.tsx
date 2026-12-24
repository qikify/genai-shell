import { useSignal } from "@preact/signals";
import { MODELS, START } from "./models";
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
  type Data,
  type Made,
  type Product,
} from "./parts";

const SCENE_MODEL = "nano-banana-2-lite";
const CUTOUT_MODEL = "remove-background";

const SCENES = [
  {
    label: "Marble table",
    picture: "vfs:./assets/marble.webp",
    prompt:
      "Put the product on a white marble table in soft morning light. Keep the product exactly the same.",
  },
  {
    label: "Shelf with plants",
    picture: "vfs:./assets/shelf.webp",
    prompt:
      "Put the product on a wooden shelf with green plants behind, warm daylight. Keep the product exactly the same.",
  },
  {
    label: "Pastel studio",
    picture: "vfs:./assets/pastel.webp",
    prompt:
      "Put the product on a plain pastel studio backdrop with a soft shadow. Keep the product exactly the same.",
  },
];

type Step = 1 | 2 | 3;

const STEPS: { step: Step; label: string }[] = [
  { step: 1, label: "Photo" },
  { step: 2, label: "What to make" },
  { step: 3, label: "Result" },
];

export default function Trial({ data }: { data: Data }) {
  const { products } = data;
  const uploads = useUploads();
  const step = useSignal<Step>(1);
  const product = useSignal<Product | null>(null);
  const fromProduct = useSignal(false);
  const photo = useSignal("");
  const task = useSignal<"cutout" | "scene">("cutout");
  const scene = useSignal(SCENES[0]);
  const made = useSignal<Made | null>(null);
  const busy = useSignal<"" | "make" | "attach">("");
  const added = useSignal(false);
  const problem = useSignal("");

  const cutout = task.value === "cutout";
  const model = MODELS.find((entry) => entry.id === (cutout ? CUTOUT_MODEL : SCENE_MODEL))!;

  function clear() {
    made.value = null;
    added.value = false;
    problem.value = "";
  }

  function choose(from: Product | null, url: string) {
    clear();
    product.value = from;
    fromProduct.value = from !== null;
    photo.value = url;
    step.value = 2;
  }

  async function make() {
    clear();
    busy.value = "make";
    step.value = 3;
    const others = (product.value?.photos ?? []).filter((url) => url !== photo.value);
    const sample = (cutout ? others[0] : others[others.length - 1]) ?? uploads.view(photo.value);
    try {
      made.value = await makeImage(
        {
          model: model.id,
          prompt: cutout ? "" : scene.value.prompt,
          photos: [await uploads.saved(photo.value)],
          choices: START,
        },
        sample,
      );
    } catch (error) {
      problem.value = reason(error);
      step.value = 2;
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
    <s-page heading="ImagenHub">
      <div class="flow">
        <div class="steps" role="list">
          {STEPS.map((entry) => (
            <button
              key={entry.step}
              type="button"
              class="step"
              aria-current={entry.step === step.value ? "step" : undefined}
              disabled={busy.value !== "" || entry.step >= step.value}
              onClick={() => (step.value = entry.step)}
            >
              <span class="number">{entry.step}</span>
              {entry.label}
            </button>
          ))}
        </div>

        {problem.value && (
          <s-banner tone="critical" heading="That did not work">
            <s-paragraph>{problem.value}</s-paragraph>
          </s-banner>
        )}

        <div class="stack" hidden={step.value !== 1}>
          <s-heading>Which photo do you want to work on?</s-heading>
          <UploadBox
            uploads={uploads}
            onPick={(url) => choose(null, url)}
            onFail={(url, message) => {
              if (url !== photo.value) return;
              problem.value = message;
              step.value = 1;
            }}
          />
          {products
            .filter((entry) => entry.photos.length > 0)
            .map((entry) => (
              <Photos
                key={entry.id}
                title={entry.title}
                photos={entry.photos}
                onPick={(url) => choose(entry, url)}
              />
            ))}
        </div>

        {step.value === 2 && (
          <div class="stack">
            <s-heading>What do you want to make?</s-heading>
            <div class="split">
              <Picture url={uploads.view(photo.value)} alt="Your photo" waiting="Saving your photo" />
              <div class="stack">
                <s-choice-list
                  label="What do you want to make?"
                  labelAccessibilityVisibility="exclusive"
                  values={[task.value]}
                  onChange={(event) => (task.value = event.currentTarget.values[0] as "cutout" | "scene")}
                >
                  <s-choice value="cutout">
                    Remove the background
                    <s-text slot="details" color="subdued">
                      Only the product, on a clear background
                    </s-text>
                  </s-choice>
                  <s-choice value="scene">
                    Put it in a new scene
                    <s-text slot="details" color="subdued">
                      Same product, different place
                    </s-text>
                  </s-choice>
                </s-choice-list>
                {!cutout && (
                  <div class="scenes" role="group" aria-label="Scene">
                    {SCENES.map((entry) => (
                      <button
                        key={entry.label}
                        type="button"
                        class="scene"
                        aria-current={entry.label === scene.value.label ? "true" : undefined}
                        onClick={() => (scene.value = entry)}
                      >
                        <img class="look" src={entry.picture} alt="" />
                        {entry.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
            <div class="foot">
              <s-text color="subdued">Uses {credits(model.edit.credits(START))}</s-text>
              <s-button variant="primary" onClick={make}>
                Make image
              </s-button>
            </div>
          </div>
        )}

        {step.value === 3 && (
          <div class="stack">
            <s-heading>
              {busy.value === "make"
                ? "Making your image"
                : added.value
                  ? `Added to ${product.value?.title}`
                  : "Here is your image"}
            </s-heading>
            <div class="pair">
              <div class="stack tight">
                <s-text color="subdued">Before</s-text>
                <Picture url={uploads.view(photo.value)} alt="Before" waiting="Saving your photo" />
              </div>
              <div class="stack tight">
                <s-text color="subdued">After</s-text>
                <Picture url={made.value?.url ?? ""} alt="After" waiting="Making your image" />
              </div>
            </div>
            {inDraft() && made.value && (
              <s-text color="subdued">
                This is a sample. Real images are made once you apply the draft.
              </s-text>
            )}
            {made.value && !fromProduct.value && !added.value && (
              <ProductPicker
                products={products}
                value={product.value}
                onPick={(entry) => (product.value = entry)}
              />
            )}
            {made.value && !added.value && (
              <div class="foot">
                <s-button disabled={busy.value !== ""} onClick={() => (step.value = 2)}>
                  Try again
                </s-button>
                <s-button
                  variant="primary"
                  loading={busy.value === "attach"}
                  disabled={!product.value}
                  onClick={attach}
                >
                  Add to product
                </s-button>
              </div>
            )}
            {added.value && (
              <div class="foot end">
                <s-button
                  variant="primary"
                  onClick={() => {
                    clear();
                    step.value = 1;
                  }}
                >
                  Make another
                </s-button>
              </div>
            )}
          </div>
        )}
      </div>
    </s-page>
  );
}
