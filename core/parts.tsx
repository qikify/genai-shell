import { useSignal } from "@preact/signals";
import type { ComponentChildren } from "preact";
import type { Choices } from "./models";

export interface Product {
  id: string;
  title: string;
  photos: string[];
}

export interface Made {
  id: string;
  url: string;
}

export interface Data {
  products: Product[];
  earlier: Made[];
}

export interface Order {
  model: string;
  prompt: string;
  photos: string[];
  choices: Choices;
  trim?: boolean;
}

export interface Row {
  value: string;
  title: string;
  note?: string;
  end?: string;
  image?: string;
  ratio?: string;
}

export const inDraft = () => shopify.route("/imagenhub").includes("/drafts/");

export const credits = (count: number) => (count === 1 ? "1 credit" : `${count} credits`);

export const sized = (url: string, width: number) =>
  url.startsWith("https://cdn.shopify.com/") ? `${url}${url.includes("?") ? "&" : "?"}width=${width}` : url;

export const reason = (error: unknown) => (error instanceof Error ? error.message : String(error));

async function call(name: "generate" | "attach", body: object) {
  const reply = await fetch(shopify.route(`/imagenhub/api/${name}`), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await reply.json().catch(() => ({}));
  if (!reply.ok) throw new Error(data.error ?? `The request failed (${reply.status}).`);
  return data;
}

export async function makeImage(order: Order, sample: string): Promise<Made> {
  if (!inDraft()) return call("generate", order);
  await new Promise((resolve) => setTimeout(resolve, 1500));
  return { id: "", url: sample };
}

export async function addToProduct(image: Made, product: Product) {
  if (!inDraft()) await call("attach", { fileId: image.id, productId: product.id });
}

export const DraftNote = () =>
  inDraft() ? (
    <s-banner tone="info" heading="This is a draft, so it only shows sample images">
      <s-paragraph>
        To make real ones, press Review at the top of Shell, add your ImagenHub key if it asks, then press Apply.
      </s-paragraph>
    </s-banner>
  ) : null;

interface Upload {
  token: string;
  url: string;
  open: boolean;
  saved: Promise<string>;
  settle: (url: string) => void;
  refuse: (error: Error) => void;
}

export function useUploads() {
  const list = useSignal<Upload[]>([]);
  const next = () => list.value.find((entry) => entry.open);
  const close = (upload: Upload, url: string) => {
    list.value = list.value.map((entry) => (entry === upload ? { ...entry, url, open: false } : entry));
  };
  return {
    start() {
      const upload: Upload = {
        token: `upload:${list.value.length + 1}`,
        url: "",
        open: true,
        saved: Promise.resolve(""),
        settle: () => {},
        refuse: () => {},
      };
      upload.saved = new Promise((resolve, reject) => {
        upload.settle = resolve;
        upload.refuse = reject;
      });
      upload.saved.catch(() => {});
      list.value = [...list.value, upload];
      return upload.token;
    },
    busy: () => next() !== undefined,
    done(url: string) {
      const upload = next();
      if (!upload) return false;
      close(upload, url);
      upload.settle(url);
      return true;
    },
    failed(message: string) {
      const upload = next();
      if (!upload) return "";
      close(upload, "");
      upload.refuse(new Error(message));
      return upload.token;
    },
    view(photo: string) {
      return photo.startsWith("upload:")
        ? (list.value.find((entry) => entry.token === photo)?.url ?? "")
        : photo;
    },
    saved(photo: string) {
      return list.value.find((entry) => entry.token === photo)?.saved ?? Promise.resolve(photo);
    },
  };
}

type Uploads = ReturnType<typeof useUploads>;

export function UploadBox({
  uploads,
  onPick,
  onFail,
}: {
  uploads: Uploads;
  onPick: (photo: string) => void;
  onFail: (photo: string, message: string) => void;
}) {
  return (
    <s-file-upload
      label="Upload a photo"
      accept="image/*"
      maxSize="10 MB"
      target="shopify-files-public"
      onChange={(event) => {
        if (event.currentTarget.uploading && !uploads.busy()) onPick(uploads.start());
      }}
      onUpload={(event) => {
        if (!uploads.done(event.url)) onPick(event.url);
      }}
      onError={(event) => onFail(uploads.failed(event.message), event.message)}
    />
  );
}

export function Picture({ url, alt, waiting }: { url: string; alt: string; waiting: string }) {
  return url ? (
    <img class="picture arrive" src={url} alt={alt} />
  ) : (
    <div class="picture center">
      <div class="wait">
        <s-spinner size="large" accessibilityLabel={waiting} />
        <s-text color="subdued">{waiting}</s-text>
      </div>
    </div>
  );
}

export function Photos({
  title,
  photos,
  chosen = [],
  little = false,
  onPick,
}: {
  title: string;
  photos: string[];
  chosen?: string[];
  little?: boolean;
  onPick: (url: string) => void;
}) {
  return (
    <div class="stack tight">
      <s-text>{title}</s-text>
      <div class={little ? "photos little" : "photos"}>
        {photos.map((url, index) => (
          <button
            key={url}
            type="button"
            class="tile"
            aria-label={`${title}, photo ${index + 1}`}
            aria-current={chosen.includes(url) ? "true" : undefined}
            onClick={() => onPick(url)}
          >
            <img src={url} alt="" />
          </button>
        ))}
      </div>
    </div>
  );
}

function Frame({ ratio }: { ratio: string }) {
  const [across, down] = ratio.split(":").map(Number);
  return (
    <span class="frame">
      <span style={{ aspectRatio: `${across} / ${down}` }} data-wide={across >= down ? "true" : "false"} />
    </span>
  );
}

function Rows({
  id,
  rows,
  value,
  head,
  onPick,
}: {
  id: string;
  rows: Row[];
  value: string;
  head?: ComponentChildren;
  onPick: (value: string) => void;
}) {
  const pictured = rows.some((row) => row.image);
  return (
    <s-popover id={id} inlineSize="340px">
      {head && <div class="head">{head}</div>}
      <div class="rows">
        {rows.map((row) => (
          <s-clickable
            key={row.value}
            commandFor={id}
            command="--hide"
            borderRadius="base"
            padding="small-300 small"
            background={row.value === value ? "subdued" : "transparent"}
            onClick={() => onPick(row.value)}
          >
            <span class="row">
              {row.image ? <img src={row.image} alt="" /> : pictured && <span class="blank" />}
              {row.ratio && <Frame ratio={row.ratio} />}
              <span class="grow">
                {row.title}
                {row.note && <s-text color="subdued">{row.note}</s-text>}
              </span>
              {row.end && <s-text color="subdued">{row.end}</s-text>}
            </span>
          </s-clickable>
        ))}
      </div>
    </s-popover>
  );
}

export function SettingRow({
  id,
  label,
  rows,
  value,
  onPick,
}: {
  id: string;
  label: string;
  rows: Row[];
  value: string;
  onPick: (value: string) => void;
}) {
  const current = rows.find((row) => row.value === value);
  return (
    <div class="setting">
      <s-clickable
        commandFor={id}
        borderRadius="base"
        padding="small small-300"
        accessibilityLabel={`${label}: ${current?.title}`}
      >
        <span class="row">
          <span class="grow">
            <s-text color="subdued">{label}</s-text>
          </span>
          {current?.ratio && <Frame ratio={current.ratio} />}
          <span>{current?.title}</span>
          <s-icon type="chevron-down" color="subdued" />
        </span>
      </s-clickable>
      <Rows id={id} rows={rows} value={value} onPick={onPick} />
    </div>
  );
}

export function Picker({
  id,
  label,
  rows,
  value,
  current = rows.find((row) => row.value === value),
  head,
  onPick,
}: {
  id: string;
  label: string;
  rows: Row[];
  value: string;
  current?: Row;
  head?: ComponentChildren;
  onPick: (value: string) => void;
}) {
  return (
    <div class="grow">
      <s-clickable
        commandFor={id}
        border="base"
        borderRadius="base"
        padding="small-300 small"
        accessibilityLabel={current ? `${label}: ${current.title}` : label}
      >
        <span class="row">
          {current?.image && <img src={current.image} alt="" />}
          <span class="grow">{current?.title ?? label}</span>
          {current?.end && <s-text color="subdued">{current.end}</s-text>}
          <s-icon type="chevron-down" />
        </span>
      </s-clickable>
      <Rows id={id} rows={rows} value={value} head={head} onPick={onPick} />
    </div>
  );
}

const rowOf = (product: Product): Row => ({
  value: product.id,
  title: product.title,
  image: product.photos[0],
});

export function ProductPicker({
  products,
  value,
  head,
  onPick,
}: {
  products: Product[];
  value: Product | null;
  head?: ComponentChildren;
  onPick: (product: Product | null) => void;
}) {
  return (
    <Picker
      id="products"
      label="Choose a product"
      value={value?.id ?? ""}
      rows={products.map(rowOf)}
      current={value ? rowOf(value) : undefined}
      head={head}
      onPick={(id) => onPick(products.find((entry) => entry.id === id) ?? null)}
    />
  );
}
