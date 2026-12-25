import type { Look } from "./look";
import { MODELS } from "./models";
import { patient } from "./patient";

export const TYPE = "$app:imgh-image";
export const MOST_AT_ONCE = 100;
export const MOST_A_DAY = 50;

export type State = "waiting" | "making" | "ready" | "failed" | "added";
export type Origin = "bulk" | "new";

export interface Automatic {
  on: boolean;
  look: Look | null;
}

export interface Subject {
  id: string;
  title: string;
  type: string;
}

const EXACTLY = "Keep the product exactly as it is in the photo: same shape, colours, material and details.";

export function wordsFor(look: Look, product: Subject): string {
  const model = MODELS.find((entry) => entry.id === look.model);
  if (!model?.prompt) return "";
  const what = `The product is ${product.title}${product.type ? `, type ${product.type}` : ""}.`;
  const wish =
    look.words.trim() || "Show this product in a real setting that suits it, as a photo for an online store.";
  return `${wish} ${what} ${EXACTLY}`;
}

const SET = `
  mutation SetImage($handle: MetaobjectHandleInput!, $metaobject: MetaobjectUpsertInput!) {
    metaobjectUpsert(handle: $handle, metaobject: $metaobject) {
      metaobject { id }
      userErrors { field message }
    }
  }
`;

export async function setImage(handle: string, fields: Record<string, string>): Promise<string> {
  const { metaobjectUpsert } = await patient(() =>
    shopify.graphql(SET, {
      handle: { type: TYPE, handle },
      metaobject: { fields: Object.entries(fields).map(([key, value]) => ({ key, value })) },
    }),
  );
  const refused = metaobjectUpsert.userErrors[0];
  if (refused) throw new Error(refused.message);
  return metaobjectUpsert.metaobject!.id;
}
