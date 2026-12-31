import { useSignal } from "@preact/signals";
import type { ComponentChildren } from "preact";
import { APP, SITE } from "./home";
import type { Help } from "./work";

export interface Product {
  id: string;
  title: string;
  photos: string[];
}

export interface Made {
  id: string;
  url: string;
}

export interface Row {
  value: string;
  title: string;
  note?: string;
  end?: string;
  image?: string;
  ratio?: string;
}

type Call =
  "looks" | "generate" | "attach" | "start" | "check" | "settle" | "automatic" | "look" | "key" | "colors";

export const inDraft = () => shopify.route(APP).includes("/drafts/");

export const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const many = (count: number, one: string) =>
  `${count.toLocaleString("en")} ${one}${count === 1 ? "" : "s"}`;

export const credits = (count: number) => many(Math.round(count), "credit");

export const sized = (url: string, width: number) =>
  url.startsWith("https://cdn.shopify.com/") ? `${url}${url.includes("?") ? "&" : "?"}width=${width}` : url;

class Stopped extends Error {
  constructor(
    message: string,
    readonly help: Help,
  ) {
    super(message);
  }
}

export async function call(name: Call, body: object = {}): Promise<any> {
  const reply = await fetch(shopify.route(`${APP}/api/${name}`), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await reply.json().catch(() => ({}));
  if (!reply.ok)
    throw new Stopped(data.error ?? "That did not work. Try again in a minute.", data.help ?? "");
  return data;
}

export const stopped = (message: string, help: Help = ""): Error => new Stopped(message, help);

const WAYS: Record<Exclude<Help, "">, { label: string; page: string }> = {
  key: { label: "Open my API keys", page: "api-keys" },
  limit: { label: "Raise the key's limit", page: "api-keys" },
  credits: { label: "Add credits", page: "subscription" },
  plan: { label: "See the plans", page: "subscription" },
};

export const Way = ({ help }: { help?: Help }) =>
  help ? (
    <s-button href={`${SITE}/${WAYS[help].page}`} target="_blank">
      {WAYS[help].label}
    </s-button>
  ) : null;

export function Problem({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <s-banner tone="critical" heading="That did not work">
      <div class="stack tight">
        <s-paragraph>{error instanceof Error ? error.message : String(error)}</s-paragraph>
        <span class="buttons">
          <Way help={error instanceof Stopped ? error.help : ""} />
        </span>
      </div>
    </s-banner>
  );
}

// How wide and tall a photo is. A small copy has the same shape.
export async function measure(url: string): Promise<{ wide: number; tall: number }> {
  const image = new (globalThis as any).Image();
  image.src = sized(url, 200);
  await image.decode();
  return { wide: image.naturalWidth, tall: image.naturalHeight };
}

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

export type Uploads = ReturnType<typeof useUploads>;

export function UploadBox({
  uploads,
  label = "Upload a photo",
  onPick,
  onFail,
}: {
  uploads: Uploads;
  label?: string;
  onPick: (photo: string) => void;
  onFail: (photo: string, message: string) => void;
}) {
  return (
    <s-file-upload
      label={label}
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

export function Shown({
  url,
  alt,
  kind,
  children,
  onBroken,
}: {
  url: string;
  alt: string;
  kind: string;
  children?: ComponentChildren;
  onBroken?: (url: string) => void;
}) {
  const broken = useSignal("");
  if (!url || broken.value === url) return <>{children}</>;
  return (
    <img
      class={kind}
      src={url}
      alt={alt}
      loading="lazy"
      onError={() => {
        broken.value = url;
        onBroken?.(url);
      }}
    />
  );
}

export function Picture({
  url,
  alt,
  waiting,
  onBroken,
}: {
  url: string;
  alt: string;
  waiting: string;
  onBroken?: (url: string) => void;
}) {
  return (
    <Shown url={url} alt={alt} kind="picture arrive" onBroken={onBroken}>
      <div class="picture center">
        <div class="wait">
          <s-spinner size="large" accessibilityLabel={waiting} />
          <s-text color="subdued">{waiting}</s-text>
        </div>
      </div>
    </Shown>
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
            <img src={sized(url, 240)} alt="" loading="lazy" />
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
              {row.image ? <img src={sized(row.image, 80)} alt="" /> : pictured && <span class="blank" />}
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
          {current?.image && <img src={sized(current.image, 80)} alt="" />}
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
  id,
  label = "Choose a product",
  products,
  value,
  head,
  onPick,
}: {
  id: string;
  label?: string;
  products: Product[];
  value: Product | null;
  head?: ComponentChildren;
  onPick: (product: Product | null) => void;
}) {
  return (
    <Picker
      id={id}
      label={label}
      value={value?.id ?? ""}
      rows={products.map(rowOf)}
      current={value ? rowOf(value) : undefined}
      head={head}
      onPick={(picked) => onPick(products.find((entry) => entry.id === picked) ?? null)}
    />
  );
}
