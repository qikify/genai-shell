import { useSignal } from "@preact/signals";
import Bulk from "./bulk";
import type { Entry, Store } from "./queue";
import Single from "./single";

export default function Full({
  store,
  saved,
  refresh,
}: {
  store: Store;
  saved: Entry[];
  refresh: () => Promise<unknown>;
}) {
  const single = useSignal(false);
  return single.value ? (
    <Single data={store} onLeave={() => (single.value = false)} />
  ) : (
    <Bulk store={store} saved={saved} refresh={refresh} onSingle={() => (single.value = true)} />
  );
}
