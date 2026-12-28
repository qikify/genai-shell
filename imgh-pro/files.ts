import { patient } from "./patient";

const SAVE = `
  mutation SaveImages($files: [FileCreateInput!]!) {
    fileCreate(files: $files) {
      files { id }
      userErrors { field message }
    }
  }
`;

const LOOK = `
  query SavedImages($ids: [ID!]!) {
    nodes(ids: $ids) {
      ... on MediaImage { id fileStatus image { url } }
    }
  }
`;

const ATTACH = `
  mutation AttachImages($files: [FileUpdateInput!]!) {
    fileUpdate(files: $files) {
      files { id }
      userErrors { field message }
    }
  }
`;

const FIRST = `
  mutation PutFirst($id: ID!, $moves: [MoveInput!]!) {
    productReorderMedia(id: $id, moves: $moves) {
      mediaUserErrors { field message }
    }
  }
`;

export interface Picture {
  url: string;
  alt: string;
}

export interface Saved {
  state: "waiting" | "ready" | "failed";
  url: string;
}

export interface Link {
  file: string;
  product: string;
}

type Result<T> = { value: T } | { problem: string };

async function each<A, B>(items: A[], work: (item: A) => Promise<B>, atOnce = 5): Promise<B[]> {
  const results: B[] = [];
  const line = items.map((item, index) => ({ item, index }));
  await Promise.all(
    Array.from({ length: atOnce }, async () => {
      for (let next = line.shift(); next; next = line.shift()) results[next.index] = await work(next.item);
    }),
  );
  return results;
}

async function allOrEach<A, B>(items: A[], send: (some: A[]) => Promise<Result<B[]>>): Promise<Result<B>[]> {
  if (items.length === 0) return [];
  const all = await send(items);
  if ("value" in all) return all.value.map((value) => ({ value }));
  if (items.length === 1) return [all];
  return each(items, async (item) => {
    const one = await send([item]);
    return "value" in one ? { value: one.value[0] } : one;
  });
}

const endingOf = (url: string) =>
  new URL(url).pathname.match(/\.(png|jpe?g|webp)$/i)?.[0].toLowerCase() ?? ".png";

export const saveImages = (pictures: Picture[]): Promise<Result<string>[]> =>
  allOrEach(pictures, async (some) => {
    const files = some.map(({ url, alt }) => ({
      originalSource: url,
      contentType: "IMAGE",
      alt: alt.slice(0, 200),
      filename: `imagenhub-${crypto.randomUUID()}${endingOf(url)}`,
    }));
    const { fileCreate } = await patient(() => shopify.graphql(SAVE, { files }));
    const refused = fileCreate.userErrors[0];
    return refused ? { problem: refused.message } : { value: fileCreate.files.map((file: any) => file.id) };
  });

export async function lookAt(ids: string[]): Promise<Map<string, Saved>> {
  if (ids.length === 0) return new Map();
  const { nodes } = await patient(() => shopify.graphql(LOOK, { ids }));
  return new Map(
    nodes
      .filter(Boolean)
      .map((node: any): [string, Saved] => [
        node.id,
        node.image?.url
          ? { state: "ready", url: node.image.url }
          : { state: node.fileStatus === "FAILED" ? "failed" : "waiting", url: "" },
      ]),
  );
}

async function putFirst(links: Link[]) {
  const products = [...new Set(links.map((link) => link.product))];
  await each(products, async (id) => {
    const moves = links
      .filter((link) => link.product === id)
      .map((link, index) => ({ id: link.file, newPosition: String(index) }));
    await patient(() => shopify.graphql(FIRST, { id, moves }));
  });
}

export async function addToProducts(links: Link[], first: boolean): Promise<Result<string>[]> {
  const results = await allOrEach(links, async (some) => {
    const files = some.map(({ file, product }) => ({ id: file, referencesToAdd: [product] }));
    const { fileUpdate } = await patient(() => shopify.graphql(ATTACH, { files }));
    const refused = fileUpdate.userErrors[0];
    return refused ? { problem: refused.message } : { value: some.map((link) => link.file) };
  });
  if (first) await putFirst(links.filter((_, index) => "value" in results[index]));
  return results;
}
