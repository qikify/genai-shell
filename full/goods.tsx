import { computed, useSignal } from "@preact/signals";
import { useEffect, useRef } from "preact/hooks";
import { reason, type Product } from "./parts";

export interface Good extends Product {
  handle: string;
  type: string;
}

const GOODS = `
  query Goods($search: String, $after: String) {
    products(first: 60, query: $search, after: $after, sortKey: CREATED_AT, reverse: true) {
      nodes {
        id
        handle
        title
        productType
        media(first: 8) { nodes { preview { image { url } } } }
      }
      pageInfo { hasNextPage endCursor }
    }
  }
`;

export interface Group {
  value: string;
  title: string;
  end?: string;
  search: string;
  match: (good: Good) => boolean;
}

export const EVERY: Group = {
  value: "all",
  title: "All products",
  search: "",
  match: (good) => good.photos.length > 0,
};

const ENOUGH = 24;
const PAGES_AT_ONCE = 5;
const WEEK = 7 * 24 * 60 * 60 * 1000;

export const madeHere = (url: string) => url.includes("/files/imagenhub-");

export const thisWeek = () => `created_at:>=${new Date(Date.now() - WEEK).toISOString().slice(0, 10)}`;

export const inCollection = (id: string) => `collection_id:${id.split("/").pop()}`;

const named = (words: string) => (words.match(/[\p{L}\p{N}]+/gu) ?? []).map((word) => `${word}*`).join(" ");

export const readGoods = (search: string, previous?: GoodsPage) =>
  shopify.query(GOODS, {
    variables: {
      search,
      after: computed(() => (previous && pageInfo(previous)?.endCursor) ?? null),
    },
  });

export interface GoodsPage {
  readonly data: { readonly value: any };
  dispose(this: void): void;
}

const pageInfo = (page: GoodsPage): { hasNextPage: boolean; endCursor: string | null } | undefined =>
  page.data.value?.products.pageInfo;

export const goodsOf = (page: GoodsPage): Good[] =>
  (page.data.value?.products.nodes ?? []).map((node: any) => ({
    id: node.id,
    handle: node.handle,
    title: node.title,
    type: node.productType,
    photos: node.media.nodes.flatMap((entry: any) => entry.preview?.image?.url ?? []),
  }));

interface Shelf {
  search: string;
  pages: GoodsPage[];
}

export function useGoods(first: GoodsPage, start: Group, onProblem: (message: string) => void) {
  const group = useSignal(start);
  const words = useSignal("");
  const typing = useRef(0);
  const shelf = useSignal<Shelf>({ search: "", pages: [] });
  const busy = useSignal(false);
  const turn = useRef(0);

  const pagesOf = ({ search, pages }: Shelf) => (search ? pages : [first, ...pages]);
  const read = (from: Shelf) => [
    ...new Map(
      pagesOf(from).flatMap((page) => goodsOf(page).map((good) => [good.id, good] as const)),
    ).values(),
  ];
  const ended = (from: Shelf) => {
    const last = pagesOf(from).at(-1);
    return last !== undefined && !pageInfo(last)?.hasNextPage;
  };

  function put(next: Shelf) {
    const old = shelf.peek().pages.filter((page) => !next.pages.includes(page));
    shelf.value = next;
    old.forEach((page) => page.dispose());
  }

  const matching = (from: Shelf) => read(from).filter(group.value.match);

  async function fill(from: Shelf, goal: number) {
    const mine = ++turn.current;
    let next = from;
    if (!next.search) put(next);
    onProblem("");
    busy.value = true;
    try {
      for (let i = 0; i < PAGES_AT_ONCE && !ended(next) && matching(next).length < goal; i++) {
        const page = readGoods(next.search, pagesOf(next).at(-1));
        try {
          await page;
        } catch (error) {
          page.dispose();
          if (mine === turn.current) throw error;
        }
        if (mine !== turn.current) return page.dispose();
        next = { ...next, pages: [...next.pages, page] };
        put(next);
      }
    } catch (error) {
      onProblem(reason(error));
    } finally {
      if (mine === turn.current) busy.value = false;
    }
  }

  const find = () => {
    const search = [group.value.search, named(words.value)].filter(Boolean).join(" ");
    void fill({ search, pages: [] }, ENOUGH);
  };

  useEffect(
    () => () => {
      turn.current++;
      clearTimeout(typing.current);
      shelf.peek().pages.forEach((page) => page.dispose());
    },
    [],
  );

  const goods = read(shelf.value);
  return {
    goods,
    shown: goods.filter(group.value.match),
    ended: ended(shelf.value),
    busy: busy.value,
    group: group.value.value,
    words: words.value,
    show(next: Group) {
      group.value = next;
      find();
    },
    type(next: string) {
      words.value = next;
      clearTimeout(typing.current);
      typing.current = setTimeout(find, 300);
    },
    more: () => void fill(shelf.value, matching(shelf.value).length + ENOUGH),
  };
}

type Goods = ReturnType<typeof useGoods>;

export function Find({ shelf }: { shelf: Goods }) {
  return (
    <s-search-field
      label="Search products"
      labelAccessibilityVisibility="exclusive"
      placeholder="Search products"
      value={shelf.words}
      onInput={(event) => shelf.type(event.currentTarget.value)}
    />
  );
}

export function More({ shelf }: { shelf: Goods }) {
  const bare = shelf.goods.filter((good) => good.photos.length === 0).length;
  if (shelf.ended && shelf.shown.length > 0 && bare === 0) return null;
  return (
    <div class="more">
      {!shelf.ended ? (
        <s-button loading={shelf.busy} onClick={shelf.more}>
          Show more
        </s-button>
      ) : (
        <s-text color="subdued">
          {bare > 0
            ? `${bare === 1 ? "1 product" : `${bare} products`} without a photo`
            : "No products found"}
        </s-text>
      )}
    </div>
  );
}
