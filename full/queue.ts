import { signal, useSignal } from "@preact/signals";
import { useRef } from "preact/hooks";
import type { Good, GoodsPage } from "./goods";
import type { Look } from "./look";
import { inDraft, type Data, type Made } from "./parts";
import { MOST_AT_ONCE, type Automatic, type Origin, type State } from "./records";

export interface Store extends Data {
  shelf: GoodsPage;
  products: Good[];
  all: string;
  week: string;
  collections: { id: string; title: string; amount: string }[];
  automatic: Automatic;
}

export interface Entry {
  id: string;
  handle: string;
  product: string;
  title: string;
  before: string;
  state: State;
  origin: Origin;
  look: string;
  problem: string;
  image: Made | null;
}

export interface Shot {
  product: Good;
  photo: string;
}

async function call(name: "start" | "make" | "add" | "drop" | "automatic", body: object) {
  const reply = await fetch(shopify.route(`/imagenhub/api/${name}`), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await reply.json().catch(() => ({}));
  if (!reply.ok) throw new Error(data.error ?? `The request failed (${reply.status}).`);
  return data;
}

const AT_ONCE = 8;
const line: string[] = [];
const held = signal<string[]>([]);
let running = 0;

const hold = (entries: Entry[]) =>
  (held.value = [...new Set([...held.value, ...entries.map((entry) => entry.handle)])]);

const letGo = (handle: string) => (held.value = held.value.filter((other) => other !== handle));

function makeNext() {
  while (running < AT_ONCE && line.length > 0) {
    const handle = line.shift()!;
    running++;
    call("make", { handle })
      .catch(() => letGo(handle))
      .finally(() => {
        running--;
        makeNext();
      });
  }
}

function makeNow(entries: Entry[]) {
  hold(entries);
  line.push(...entries.map((entry) => entry.handle));
  makeNext();
}

const newHandle = () => crypto.randomUUID().toLowerCase();

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function useQueue(saved: Entry[], store: Store) {
  const draft = inDraft();
  const samples = useSignal<Entry[]>([]);
  const rule = useSignal<Automatic>(store.automatic);
  const used = useRef(new Map<string, Good>());

  const change = (handle: string, next: Partial<Entry>) => {
    samples.value = samples.value.map((entry) => (entry.handle === handle ? { ...entry, ...next } : entry));
  };

  const sampleFor = (entry: Entry): Made => {
    const good = used.current.get(entry.product);
    const other = good?.photos.find((photo) => photo !== entry.before);
    return { id: "", url: other ?? entry.before };
  };

  async function pretend(entries: Entry[]) {
    const line = [...entries];
    await Promise.all(
      Array.from({ length: 8 }, async (_, index) => {
        await pause(index * 90);
        for (let entry = line.shift(); entry; entry = line.shift()) {
          change(entry.handle, { state: "making" });
          await pause(1400 + Math.random() * 1600);
          change(entry.handle, { state: "ready", image: sampleFor(entry) });
        }
      }),
    );
  }

  const fresh = (shot: Shot, look: Look, origin: Origin): Entry => {
    const handle = newHandle();
    used.current.set(shot.product.id, shot.product);
    return {
      id: handle,
      handle,
      product: shot.product.id,
      title: shot.product.title,
      before: shot.photo,
      state: "waiting",
      origin,
      look: JSON.stringify(look),
      problem: "",
      image: null,
    };
  };

  const send = async (entries: Entry[], look: Look) => {
    hold(entries);
    await call("start", {
      look,
      items: entries.map(({ handle, product, before, origin }) => ({ handle, product, before, origin })),
    });
    makeNow(entries);
  };

  return {
    entries: draft ? samples.value : saved,
    automatic: draft ? rule.value : store.automatic,
    left: draft
      ? []
      : saved.filter((entry) => entry.state === "waiting" && !held.value.includes(entry.handle)),
    makeNow,

    async start(shots: Shot[], look: Look) {
      const entries = shots.map((shot) => fresh(shot, look, "bulk"));
      if (!draft) return send(entries, look);
      samples.value = [...entries, ...samples.value];
      pretend(entries);
    },

    async again(entry: Entry) {
      if (!draft) return send([entry], JSON.parse(entry.look));
      change(entry.handle, { state: "waiting", image: null, problem: "" });
      pretend([entry]);
    },

    async add(entries: Entry[]) {
      if (!draft) {
        for (let from = 0; from < entries.length; from += MOST_AT_ONCE) {
          const handles = entries.slice(from, from + MOST_AT_ONCE).map((entry) => entry.handle);
          await call("add", { handles });
        }
        return;
      }
      await pause(900);
      entries.forEach((entry) => change(entry.handle, { state: "added" }));
    },

    async drop(entries: Entry[]) {
      if (entries.length === 0) return;
      if (!draft) return void (await call("drop", { handles: entries.map((entry) => entry.handle) }));
      samples.value = samples.value.filter((entry) => !entries.includes(entry));
    },

    async setAutomatic(next: Automatic) {
      if (!draft) return void (await call("automatic", next));
      rule.value = next;
      const newest = store.products[0];
      if (!next.on || !next.look || !newest?.photos[0]) return;
      await pause(3000);
      const entry = fresh({ product: newest, photo: newest.photos[0] }, next.look, "new");
      samples.value = [entry, ...samples.value];
      pretend([entry]);
    },
  };
}

export type Queue = ReturnType<typeof useQueue>;
