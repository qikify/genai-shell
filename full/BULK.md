# Many products and new products

The page opens on three steps: choose products, set one look and try it on 3, then see the results and add them. **One image** in the header opens the form for a single image.

## Files

- `page.tsx`: switches between `bulk.tsx` (many products) and `single.tsx` (one image).
- `goods.tsx`: finds products in the store, a page of 60 at a time, with the search field and **Show more**. Both forms use it.
- `look.tsx`: the model, prompt and settings, shared by both.
- `queue.ts`: the images being made. It calls the functions below, or plays samples in a draft.
- `records.ts`: the stored entry, the limits, and `wordsFor`, which writes the prompt for each product.
- `turn.ts`: finds an entry and takes it, shared by the two functions that make images.
- `api/start/function.ts`: stores one entry for each photo and schedules a run for each.
- `api/make/function.ts`: the page calls it once for each entry, 8 at a time. It makes the image, saves it in Files and marks the entry ready.
- `api/work/function.ts`: the run, a backup for when the page was closed. It does the same work on an entry the page has left.
- `api/add/function.ts`: adds the ready images to their products.
- `api/drop/function.ts`: forgets an entry. Its image stays in Files.
- `api/automatic/function.ts`: keeps the switch for new products and its look.
- `api/arrived/function.ts`: starts when a product is created. If the switch is on, it waits for the photo and schedules `api/work`.

## An entry

Each image is one metaobject of the type `$app:imgh-image`, with `product`, `before`, `image`, `state`, `origin`, `look` and `problem`. `state` goes `waiting`, `making`, `ready`, then `added`, or `failed` with the reason in `problem`. `origin` is `bulk` or `new`. The page refreshes by itself when an entry changes.

`imgh` is the `resource_prefix` in `shopify.app.toml`. An app keeps the prefix it was first applied with, so if yours is another one, write that one in place of `imgh` in every file.

## Rules to keep

- Nothing reaches a product before staff press **Add**. New products wait for that too.
- Keep both ways to make an image. The page calls `api/make`, which starts at once. The run in `api/work` goes on after the page is closed, but Shell can hold a run for 15 minutes before it starts.
- Opening the page must never make an image by itself, since that spends credits. For entries left in line, **Results** has the button **Make now**.
- A run leaves an entry alone until 5 minutes after its last change (`PAGE_FIRST`), so the two do not make the same image. Keep `maxDuration` of `api/make` below that.
- Call the store through `patient` (`patient.ts`). With 100 images Shopify answers some calls with "Throttled", and `patient` waits and tries again. Without it, images were paid for and then lost. The page's own refresh can be refused the same way and then waits up to a minute, so `queue.ts` shows progress from the answers of `api/make`, and reads the entries again after its last image.
- `add` and `drop` look an entry up by this app's type and handle. `add` takes only entries in state `ready`.
- `arrived` writes each product into the `imgh-claimed` shop metafield with `compareDigest` before it makes an image. This holds the daily limit when many products arrive together, and stops a repeated event from paying twice.
- The limits are in `records.ts`: `MOST_AT_ONCE` is 100 photos in one go, `MOST_A_DAY` is 50 new products a day.
- An error that a retry cannot fix becomes a `PermanentError`, so no credits go to a second try.
- Ask the store for products through `useGoods`. Its search, the collections and **Added this week** go into the `query` of `products`, so they reach every product. Shopify cannot search by the number of photos, so **Only one photo** reads up to 5 pages at a time and keeps the ones that match.
- Every saved image is named `imagenhub-...` by `saveImage`. **Images you made** and **Has a new image** go by that name.
- Keep the chosen products themselves, not their ids: a chosen product may not be on the list any more after a new search.
- The page reads the 200 newest entries, and up to 200 older ones that are not added yet.
