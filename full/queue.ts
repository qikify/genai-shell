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
const here = signal<Entry[]>([]);
const line: string[] = [];
let running = 0;
let wasDraft = false;
let reread: () => Promise<unknown> = async () => undefined;

export const isWorking = (entry: Entry) => entry.state === "waiting" || entry.state === "making";

const change = (handle: string, next: Partial<Entry>) =>
  (here.value = here.value.map((entry) => (entry.handle === handle ? { ...entry, ...next } : entry)));

const letGo = (handles: string[]) =>
  (here.value = here.value.filter((entry) => !handles.includes(entry.handle)));

const put = (entries: Entry[]) => {
  letGo(entries.map((entry) => entry.handle));
  here.value = [...entries, ...here.value];
};

function merge(saved: Entry[]): Entry[] {
  const mine = new Map(here.value.map((entry) => [entry.handle, entry]));
  const known = saved.map((entry) => {
    const own = mine.get(entry.handle);
    mine.delete(entry.handle);
    return own && entry.state !== "added" ? own : entry;
  });
  return [...mine.values(), ...known];
}

async function catchUp() {
  const settled = here.value.filter((entry) => !isWorking(entry));
  for (let i = 0; i < 15; i++) {
    try {
      await reread();
      here.value = here.value.filter((entry) => !settled.includes(entry));
      return;
    } catch {
      await pause(5000);
    }
  }
}

function makeNext() {
  while (running < AT_ONCE && line.length > 0) {
    const handle = line.shift()!;
    running++;
    change(handle, { state: "making" });
    call("make", { handle })
      .then(({ id, url, error }) => {
        if (id) change(handle, { state: "ready", image: { id, url } });
        else if (error) change(handle, { state: "failed", problem: error });
        else letGo([handle]);
      })
      .catch(() => letGo([handle]))
      .finally(() => {
        running--;
        makeNext();
        if (running === 0) catchUp();
      });
  }
}

function makeNow(entries: Entry[]) {
  put(entries);
  line.push(...entries.map((entry) => entry.handle));
  makeNext();
}

const newHandle = () => crypto.randomUUID().toLowerCase();

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function useQueue(saved: Entry[], store: Store, refresh: () => Promise<unknown>) {
  reread = refresh;
  const draft = inDraft();
  const rule = useSignal<Automatic>(store.automatic);
  const used = useRef(new Map<string, Good>());
  if (wasDraft !== draft) {
    wasDraft = draft;
    here.value = [];
  }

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
    put(entries);
    try {
      await call("start", {
        look,
        items: entries.map(({ handle, product, before, origin }) => ({ handle, product, before, origin })),
      });
    } catch (error) {
      letGo(entries.map((entry) => entry.handle));
      throw error;
    }
    makeNow(entries);
  };

  return {
    entries: merge(draft ? [] : saved),
    automatic: draft ? rule.value : store.automatic,
    left: draft
      ? []
      : saved.filter(
          (entry) =>
            entry.state === "waiting" && !here.value.some((other) => other.handle === entry.handle),
        ),
    makeNow,

    async start(shots: Shot[], look: Look) {
      const entries = shots.map((shot) => fresh(shot, look, "bulk"));
      if (!draft) return send(entries, look);
      put(entries);
      pretend(entries);
    },

    async again(entry: Entry) {
      const next: Entry = { ...entry, state: "waiting", image: null, problem: "" };
      if (!draft) return send([next], JSON.parse(entry.look));
      put([next]);
      pretend([next]);
    },

    async add(entries: Entry[]) {
      if (!draft) {
        for (let from = 0; from < entries.length; from += MOST_AT_ONCE) {
          const some = entries.slice(from, from + MOST_AT_ONCE);
          await call("add", { handles: some.map((entry) => entry.handle) });
          put(some.map((entry) => ({ ...entry, state: "added" })));
        }
        catchUp();
        return;
      }
      await pause(900);
      entries.forEach((entry) => change(entry.handle, { state: "added" }));
    },

    async drop(entries: Entry[]) {
      if (entries.length === 0) return;
      const handles = entries.map((entry) => entry.handle);
      if (!draft) await call("drop", { handles });
      letGo(handles);
    },

    async setAutomatic(next: Automatic) {
      if (!draft) return void (await call("automatic", next));
      rule.value = next;
      const newest = store.products[0];
      if (!next.on || !next.look || !newest?.photos[0]) return;
      await pause(3000);
      const entry = fresh({ product: newest, photo: newest.photos[0] }, next.look, "new");
      put([entry]);
      pretend([entry]);
    },
  };
}

export type Queue = ReturnType<typeof useQueue>;
