import Page from "./page";
import type { Entry, Good, Store } from "./queue";
import type { Automatic, Origin, State } from "./records";
import "./page.css";
import "./bulk.css";

const STORE = `
  query Store {
    products(first: 60, sortKey: CREATED_AT, reverse: true) {
      nodes {
        id
        handle
        title
        productType
        createdAt
        media(first: 8) { nodes { preview { image { url } } } }
        collections(first: 5) { nodes { id title } }
      }
    }
    files(first: 50, sortKey: CREATED_AT, reverse: true, query: "media_type:IMAGE") {
      nodes { id ... on MediaImage { image { url } } }
    }
    shop { automatic: metafield(namespace: "$app", key: "imgh-automatic") { value } }
  }
`;

const QUEUE = `
  query Queue {
    metaobjects(type: "$app:imgh-image", first: 200, reverse: true) {
      nodes {
        id
        handle
        product: field(key: "product") { value }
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

const MADE_HERE = /\/files\/[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-/;

export async function loader() {
  const [store, queue] = await Promise.all([shopify.query(STORE), shopify.query(QUEUE)]);
  return { store, queue };
}

function readStore(value: any): Store {
  const products: Good[] = value.products.nodes.map((node: any) => ({
    id: node.id,
    handle: node.handle,
    title: node.title,
    type: node.productType,
    created: Date.parse(node.createdAt),
    photos: node.media.nodes.flatMap((entry: any) => entry.preview?.image?.url ?? []),
    collections: node.collections.nodes,
  }));
  const files = value.files.nodes.flatMap((node: any) =>
    node.image ? [{ id: node.id, url: node.image.url }] : [],
  );
  const automatic: Automatic = JSON.parse(value.shop.automatic?.value ?? '{"on":false,"look":null}');
  return {
    products,
    earlier: files.filter((image: { url: string }) => MADE_HERE.test(image.url)).slice(0, 12),
    files,
    automatic,
  };
}

function readQueue(value: any): Entry[] {
  return value.metaobjects.nodes.map((node: any) => ({
    id: node.id,
    handle: node.handle,
    product: node.product?.value ?? "",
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
  const queue = data.queue.data.value;
  return store ? <Page store={readStore(store)} saved={queue ? readQueue(queue) : []} /> : null;
}
