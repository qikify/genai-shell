import { useSignal } from "@preact/signals";
import Bulk from "./bulk";
import type { Entry, Store } from "./queue";
import Single from "./single";

export default function Full({ store, saved }: { store: Store; saved: Entry[] }) {
  const single = useSignal(false);
  return single.value ? (
    <Single data={store} onLeave={() => (single.value = false)} />
  ) : (
    <Bulk store={store} saved={saved} onSingle={() => (single.value = true)} />
  );
}
