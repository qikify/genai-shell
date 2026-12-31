import { APP } from "./home";

// Shell's documentation does not say whether these are signals, ids or objects, so take each.
const plain = (value: any) => (value && typeof value === "object" && "value" in value ? value.value : value);

export async function tell(message: string, data?: object): Promise<void> {
  const main = plain(shopify.agents.main);
  await shopify.agents.send(main?.id ?? main, message, data ? { data } : {});
}

export async function openReview(): Promise<void> {
  const draft = plain(shopify.drafts.current);
  const name = draft?.name ?? draft;
  if (typeof name !== "string") throw new Error("No draft is open.");
  await shopify.drafts.review(name);
}

export const NEW_KEY = `Start a draft with the ${APP.slice(1)} app in it and change none of its files. I want to put in another ImagenHub key when I review it.`;

export const guide = (file: "TAILOR" | "EXTEND") =>
  `Open ${file}.md in the ${APP.slice(1)} app and follow it`;
