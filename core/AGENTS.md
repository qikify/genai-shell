# ImagenHub

This app makes images, edits product photos and removes their background with the ImagenHub API. The result is saved in Files, and staff choose which product to add it to. Read this file before you change the app or build another one that uses ImagenHub.

## Files

- `page.tsx`: the screen. This is the file to change for layout and wording.
- `view.tsx`: loads the products and the images made earlier, then shows `page.tsx`.
- `parts.tsx`: pieces the screen uses, such as the upload box, the pickers, and the calls to the two functions.
- `models.ts`: every model with its settings and credits, for the screen and the function alike.
- `imagenhub.ts`: the calls to ImagenHub and to Files, for every function that makes an image.
- `patient.ts`: waits and tries again when Shopify answers "Throttled". Call the store through it in every function.
- `api/generate/function.ts`: makes one image while the page waits.
- `api/attach/function.ts`: adds a saved image to a product.

If `bulk.tsx` is here, this is the Full template. Read `BULK.md` too: it covers many products at once and new products.

Keep the `client_id` and `resource_prefix` lines in `shopify.app.toml` as they are.

## Calling ImagenHub

Call it only from a backend function, never from a page. A page cannot use the key.

- Address: `https://api.imagenhub.ai/api`, so `allowedHosts` holds `api.imagenhub.ai`.
- Key: `secrets` holds `IMAGENHUB_API_KEY`, sent as `Authorization: Bearer`. Never write a key in a file or ask for it in the chat. The merchant adds it with **Add key** when they review the draft.
- Set `maxDuration` to 120. An image can take over 15 seconds.

`POST /process` makes one image. Every model input is an object with `type` and `content`. A plain value is refused with "The data (null) must match the type".

```json
{
  "model_name": "google/gemini-nano-banana-3/edit",
  "image_urls": { "type": "image", "content": ["https://cdn.shopify.com/..."] },
  "prompt": { "type": "string", "content": "On a white marble table" },
  "aspect_ratio": { "type": "string", "content": "1:1" },
  "sync": true
}
```

`model_name`, `sync` and `metadata` are not model inputs, so they stay plain.

The reply is in `data`: `id`, `status`, `output` and `error`. `status` is `created`, `processing`, `success` or `error`. With `sync` the call waits up to 60 seconds. If it is still not done, read `GET /tasks/{id}` every 3 seconds.

`output` holds links that expire. Save the image to Shopify in the same function with `fileCreate`, wait until it has a URL, and give the page that `cdn.shopify.com` URL.

## The generate function

The page sends `{ model, prompt, photos, choices, trim }`:

- `model`: an `id` from `MODELS`.
- `photos`: up to 6 `cdn.shopify.com` URLs. With none the function runs the model's `make`, with one or more its `edit`.
- `choices`: `shape`, `resolution`, `quality` and `background`. A setting the model does not have is ignored.
- `trim`: only for Remove background. It crops the image to the product.

It answers `{ id, url }` of the image in Files, or `{ error }` with a sentence to show the merchant.

## Adding a model

1. Read its inputs from `GET /models/{name}` and its credits from `GET /models/{name}/pricing`. Both are public and need no key. Do not guess them.
2. Add it to `MODELS`. `make` is the model that works from text alone and `edit` the one that takes photos, whose name mostly ends in `/edit`. Put null in `make` when there is none.
3. In `settings` list only what the model has. `inputs` turns the choices into the model's own input names, and `credits` gives the price for those choices.

Keep to 1K and 2K. Shopify could not save the 4K image we tried.

## In a draft

Calls to ImagenHub and uploads work only after Apply. In a draft the page shows a sample image instead, so the whole screen can be tried. `DraftNote` in `parts.tsx` says so at the top of every form. Keep it there, and never name a button of the app **Review** or **Apply**, since Shell has its own.

An uploaded photo reaches the page only once Shopify has saved it, so the page moves on at once and Make image waits for the upload. Keep the upload box mounted, hidden if needed, until its upload is done.

## Errors to show the merchant

- 401: the key is wrong.
- 403 `insufficient-credits`: the ImagenHub account or the key has no credits left.
- 422: an input is wrong. Show the reply's `message`.
