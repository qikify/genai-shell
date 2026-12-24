# Many products and new products

The page opens on three steps: choose products, set one look and try it on 3, then review and add. **One image** in the header opens the form for a single image.

## Files

- `page.tsx`: switches between `bulk.tsx` (many products) and `single.tsx` (one image).
- `goods.tsx`: finds products in the store, a page of 60 at a time, with the search field and **Show more**. Both forms use it.
- `look.tsx`: the model, prompt and settings, shared by both.
- `queue.ts`: the images being made. It calls the functions below, or plays samples in a draft.
- `records.ts`: the stored entry, the limits, and `wordsFor`, which writes the prompt for each product.
- `api/start/function.ts`: stores one entry for each photo and starts a run for each.
- `api/work/function.ts`: the run. It makes one image, saves it in Files and marks the entry ready.
- `api/add/function.ts`: adds the ready images to their products.
- `api/drop/function.ts`: forgets an entry. Its image stays in Files.
- `api/automatic/function.ts`: keeps the switch for new products and its look.
- `api/arrived/function.ts`: starts when a product is created. If the switch is on, it waits for the photo and starts `api/work`.

## An entry

Each image is one metaobject of the type `$app:imgh-image`, with `product`, `before`, `image`, `state`, `origin`, `look` and `problem`. `state` goes `waiting`, `making`, `ready`, then `added`, or `failed` with the reason in `problem`. `origin` is `bulk` or `new`. The page refreshes by itself when an entry changes.

`imgh` is the `resource_prefix` in `shopify.app.toml`. An app keeps the prefix it was first applied with, so if yours is another one, write that one in place of `imgh` in every file.

## Rules to keep

- Nothing reaches a product before staff press **Add**. New products wait for that too.
- Make images in `api/work`, never in the page, so they go on after the page is closed. Shell ran 8 at once when we tried.
- `add` and `drop` look an entry up by this app's type and handle. `add` takes only entries in state `ready`.
- `arrived` writes each product into the `imgh-claimed` shop metafield with `compareDigest` before it makes an image. This holds the daily limit when many products arrive together, and stops a repeated event from paying twice.
- The limits are in `records.ts`: `MOST_AT_ONCE` is 100 photos in one go, `MOST_A_DAY` is 50 new products a day.
- An error that a retry cannot fix becomes a `PermanentError`, so no credits go to a second try.
- Ask the store for products through `useGoods`. Its search, the collections and **Added this week** go into the `query` of `products`, so they reach every product. Shopify cannot search by the number of photos, so **Only one photo** reads up to 5 pages at a time and keeps the ones that match.
- Every saved image is named `imagenhub-...` by `saveImage`. **Images you made** and **Has a new image** go by that name.
- Keep the chosen products themselves, not their ids: a chosen product may not be on the list any more after a new search.
- The page reads the 200 newest entries, and up to 200 older ones that are not added yet.
