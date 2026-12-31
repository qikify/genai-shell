import { readGoods, thisWeek, type GoodsPage } from "./goods";
import Page from "./page";
import type { Made } from "./parts";
import { readFinish, type Finish } from "./tools";
import { toRun, type Automatic } from "./work";
import "./page.css";
import "./studio.css";

const STORE = `
  query Store($week: String) {
    all: productsCount { count precision }
    week: productsCount(query: $week) { count precision }
    collections(first: 250, sortKey: TITLE) {
      nodes { id title productsCount }
    }
    files(first: 12, sortKey: CREATED_AT, reverse: true, query: "media_type:IMAGE AND filename:imagenhub*") {
      nodes { id ... on MediaImage { image { url } } }
    }
    shop {
      automatic: metafield(namespace: "$app", key: "imgh-automatic") { value }
      look: metafield(namespace: "$app", key: "imgh-look") { value }
    }
  }
`;

const RUNS = `
  query Runs {
    metaobjects(type: "$app:imgh-run", first: 25, reverse: true) {
      nodes {
        handle
        at: field(key: "at") { value }
        origin: field(key: "origin") { value }
        work: field(key: "work") { value }
        shots: field(key: "shots") { value }
      }
    }
  }
`;

export interface Store {
  shelf: GoodsPage;
  all: string;
  week: string;
  collections: { id: string; title: string; amount: string }[];
  earlier: Made[];
  automatic: Automatic;
  look: Finish | null;
}

export async function loader() {
  const [store, shelf, runs] = await Promise.all([
    shopify.query(STORE, { variables: { week: thisWeek() } }),
    readGoods(""),
    shopify.query(RUNS),
  ]);
  return { store, shelf, runs };
}

const amount = (total: any): string =>
  total ? `${total.count.toLocaleString("en")}${total.precision === "AT_LEAST" ? "+" : ""}` : "";

function readStore(value: any, shelf: GoodsPage): Store {
  return {
    shelf,
    all: amount(value.all),
    week: amount(value.week),
    collections: value.collections.nodes
      .filter((node: any) => node.productsCount > 0)
      .map((node: any) => ({
        id: node.id,
        title: node.title,
        amount: node.productsCount.toLocaleString("en"),
      })),
    earlier: value.files.nodes.flatMap((node: any) =>
      node.image ? [{ id: node.id, url: node.image.url }] : [],
    ),
    automatic: JSON.parse(value.shop.automatic?.value ?? '{"on":false,"work":null}'),
    look: value.shop.look?.value ? readFinish(JSON.parse(value.shop.look.value)) : null,
  };
}

export default function ImagenHub({ data }: { data: Awaited<ReturnType<typeof loader>> }) {
  const store = data.store.data.value;
  const saved = (data.runs.data.value?.metaobjects.nodes ?? []).map(toRun);
  if (!store) return null;
  return <Page store={readStore(store, data.shelf)} saved={saved} />;
}
