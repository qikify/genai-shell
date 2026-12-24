import Page from "./page";
import type { Data, Product } from "./parts";
import "./page.css";

const STORE = `
  query Store {
    products(first: 50, sortKey: UPDATED_AT, reverse: true) {
      nodes {
        id
        title
        media(first: 12) { nodes { id preview { image { url } } } }
      }
    }
    files(first: 12, sortKey: CREATED_AT, reverse: true, query: "media_type:IMAGE AND filename:imagenhub*") {
      nodes { id ... on MediaImage { image { url } } }
    }
  }
`;

export async function loader(): Promise<Data> {
  const reply = await shopify.query(STORE);
  const products: Product[] = reply.data.value!.products.nodes.map(
    (node: {
      id: string;
      title: string;
      media: { nodes: { preview: { image: { url: string } | null } | null }[] };
    }) => ({
      id: node.id,
      title: node.title,
      photos: node.media.nodes.flatMap((entry) => entry.preview?.image?.url ?? []),
    }),
  );
  const earlier = reply.data.value!.files.nodes.flatMap((node) =>
    "image" in node && node.image ? { id: node.id, url: node.image.url } : [],
  );
  return { products, earlier };
}

export default function ImagenHub({ data }: { data: Data }) {
  return <Page data={data} />;
}
