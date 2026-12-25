import { readOrder, Refused, type Order } from "./imagenhub";
import type { Look } from "./look";
import { patient } from "./patient";
import { setImage, TYPE, wordsFor, type State } from "./records";

export const PAGE_FIRST = 5 * 60 * 1000;

const ENTRY = `
  query Entry($handle: MetaobjectHandleInput!) {
    metaobjectByHandle(handle: $handle) {
      updatedAt
      state: field(key: "state") { value }
      before: field(key: "before") { value }
      look: field(key: "look") { value }
      product: field(key: "product") {
        reference { ... on Product { id title productType } }
      }
    }
  }
`;

export interface Found {
  state: State;
  age: number;
  order: () => Order;
}

export async function findEntry(handle: string): Promise<Found | null> {
  const { metaobjectByHandle: entry } = await patient(() =>
    shopify.graphql(ENTRY, { handle: { type: TYPE, handle } }),
  );
  const product = entry?.product?.reference;
  if (!product) return null;
  return {
    state: entry.state.value as State,
    age: Date.now() - Date.parse(entry.updatedAt),
    order: () => {
      const look: Look = JSON.parse(entry.look.value);
      return readOrder({
        model: look.model,
        prompt: wordsFor(look, { id: product.id, title: product.title, type: product.productType }),
        photos: [entry.before.value],
        choices: look.choices,
        trim: look.trim,
      });
    },
  };
}

export async function takeEntry(handle: string, entry: Found): Promise<Order> {
  const order = entry.order();
  await setImage(handle, { state: "making" });
  return order;
}

export async function failEntry(handle: string, error: unknown): Promise<string> {
  const message = error instanceof Error ? error.message : String(error);
  await setImage(handle, { state: "failed", problem: message.slice(0, 200) });
  return message;
}

export const mayPass = (error: unknown) =>
  !(error instanceof Refused) || error.status === 502 || error.status === 429;
