import { goodsOf, readGoods, thisWeek, type GoodsPage } from "./goods";
import Page from "./page";
import type { Entry, Store } from "./queue";
import type { Automatic, Origin, State } from "./records";
import "./page.css";
import "./bulk.css";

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
    shop { automatic: metafield(namespace: "$app", key: "imgh-automatic") { value } }
  }
`;

const QUEUE = `
  query Queue($search: String) {
    metaobjects(type: "$app:imgh-image", first: 200, reverse: true, query: $search) {
      nodes {
        id
        handle
        product: field(key: "product") { value reference { ... on Product { title } } }
        before: field(key: "before") { value }
        state: field(key: "state") { value }
        origin: field(key: "origin") { value }
        look: field(key: "look") { value }
        problem: field(key: "problem") { value }
        image: field(key: "image") {
          reference { ... on MediaImage { id image { url } } }
        }
      }
    }
  }
`;

export async function loader() {
  const [store, shelf, newest, open] = await Promise.all([
    shopify.query(STORE, { variables: { week: thisWeek() } }),
    readGoods(""),
    shopify.query(QUEUE, { variables: { search: "" } }),
    shopify.query(QUEUE, { variables: { search: "NOT fields.state:added" } }),
  ]);
  return { store, shelf, newest, open };
}

const amount = (total: any): string =>
  total ? `${total.count.toLocaleString("en")}${total.precision === "AT_LEAST" ? "+" : ""}` : "";

function readStore(value: any, shelf: GoodsPage): Store {
  const automatic: Automatic = JSON.parse(value.shop.automatic?.value ?? '{"on":false,"look":null}');
  return {
    shelf,
    products: goodsOf(shelf),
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
    automatic,
  };
}

function readQueue(value: any): Entry[] {
  return (value?.metaobjects.nodes ?? []).map((node: any) => ({
    id: node.id,
    handle: node.handle,
    product: node.product?.value ?? "",
    title: node.product?.reference?.title ?? "",
    before: node.before?.value ?? "",
    state: (node.state?.value ?? "waiting") as State,
    origin: (node.origin?.value ?? "bulk") as Origin,
    look: node.look?.value ?? "",
    problem: node.problem?.value ?? "",
    image: node.image?.reference?.image
      ? { id: node.image.reference.id, url: node.image.reference.image.url }
      : null,
  }));
}

export default function ImagenHub({ data }: { data: Awaited<ReturnType<typeof loader>> }) {
  const store = data.store.data.value;
  const newest = readQueue(data.newest.data.value);
  const older = readQueue(data.open.data.value).filter(
    (entry) => entry.state !== "added" && !newest.some((other) => other.handle === entry.handle),
  );
  const refresh = () => Promise.all([data.newest.refetch(), data.open.refetch()]);
  return store ? (
    <Page store={readStore(store, data.shelf)} saved={[...newest, ...older]} refresh={refresh} />
  ) : null;
}
