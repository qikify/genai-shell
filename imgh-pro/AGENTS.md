# ImagenHub

This app makes and fixes product images with ImagenHub. Staff choose photos, choose a look, see the result, and only then does an image go on a product. Read this file before you change the app.

## Where things are

- `choose.tsx`: the first screen, "What do you want to make?". `use.ts`: the use staff chose, kept in the shop metafield `$app:imgh-use` and in a signal. `settings.ts`: the four kits by name.
- `kits/`: a folder for each kit with its `PROMPT.md` (what to ask and what to set) and `settings.ts`. `kits/kit.ts` holds what a kit can set.
- `setup.tsx`: the card in a draft, and the check of the key after Apply. `sidekick.ts`: messages to Sidekick, and the review screen.
- `page.tsx`: the heading, the tabs, and the way back to the first screen. `many.tsx`: many photos in four steps. `one.tsx`: the editor for one photo. `history.tsx`: earlier runs.
- `looks.tsx`: the looks to choose from. `results.tsx`: before and after, and the button that adds them. `words.tsx`: the prompt with its model and settings. `finish.tsx`: background, size and margin. `goods.tsx`: finding products. `parts.tsx`: small pieces and the calls to the functions.
- `runs.ts`: what the page knows about runs. It starts them, asks how they are going, and plays samples in a draft.
- `tools.ts`: the fixes ImagenHub does without redrawing the product, with their inputs and credits. `models.ts`: the models that draw a new image.
- `work.ts`: a look, a photo and a run, for the page and the functions alike.
- `imagenhub.ts`: every call to ImagenHub. `collect.ts`: takes finished images and saves them. `files.ts`: Shopify Files and products. `records.ts`: keeps a run.
- `home.ts`: the app's address, the name of its records, and ImagenHub's site.

Functions in `api/`:

| Function | What it does | Spends credits |
|---|---|---|
| `looks` | Lists templates and workflows, and reads one | No |
| `start` | Keeps a run and sends all its photos to ImagenHub at once | Yes, after a press |
| `check` | Looks at a run, saves what is finished, sends the next step of Make them match | Yes, for a run staff started |
| `use` | Keeps the use staff chose | No |
| `key` | One free read, to see if the key works | No |
| `settle` | Adds images to products, or leaves them out | No |
| `generate` | One image while the page waits | Yes, after a press |
| `attach` | Saves one image in Files, and on a product | No |
| `automatic` | Turns the switch for new products on or off | No |
| `arrived` | A new product came in and the switch is on | Yes, 50 a day at most |
| `sweep` | Every hour, does what `check` does while the page is closed | Yes, for a run staff started |

## Data

A run is one metaobject of the type `$app:imgh-run`. `work` holds the look and `shots` holds up to 200 photos, each with its product, its new image and its `state`: `making`, `saving`, `ready`, `added` or `failed`. `open` is `yes` while something is still on its way.

One record holds the whole run on purpose. Each call to the store waits, so 100 photos take about 10 calls this way and more than 600 with a record for each photo.

ImagenHub is asked by label, not by id: every request carries `run` and `shot`. A function that stops half way loses nothing, since `check` finds the images by their labels.

`imgh` is the `resource_prefix`. If the app has another one, write that in every file that holds `imgh`.

**Make them match** has four steps for each photo, from `finishSteps`. A shot keeps its `step`, and each request carries `shot` as `a1`, `a1.1`, `a1.2` and so on. The run is kept before a next step is sent, so a stop never pays twice.

## Rules

- Nothing goes on a product before staff press Add.
- Opening a page never spends credits. Only `start`, `generate` and `arrived` begin something. `check` and `sweep` only finish what was begun.
- Never write the key in a file or ask for it in the chat. The merchant adds it with Add key when they review the draft.
- Call ImagenHub only from a function. Every input is `{ "type": "...", "content": ... }`, with the type from the model's own schema: `string`, `integer`, `number`, `boolean`, and `image` for photos.
- Keep the order in `finishSteps`: cut out, resize, center, background. Another order leaves the old background in or cuts the margin off.
- `sync` waits up to 60 seconds, so it is only for one image. For several, use `start`.
- An image from the API is gone after 7 days. `check` and `sweep` save it in Files long before that.
- Call the store through `patient` in every function. It waits and tries again when Shopify answers "Throttled".
- A look on an `openai/gpt-image-1` model cannot run any more. `RETIRED` in `imagenhub.ts` marks it in the list.
- `arrived` does nothing while the chosen use has `newProducts: false`, since its switch is not on the screen then.
- Tapping a look runs it only at the price its card showed. With no known price it waits for Try.
- In a draft there is no key, so the page shows samples. Keep `Setup` in it, and never name a button of the app Review or Apply.
- Product photos on a page go through `sized`, so the page loads small copies.

## Changing the app

- **Another look first, another title, another color:** the kit's `settings.ts`.
- **A new fix without redrawing:** add it to `FIXES` in `tools.ts`. Read the inputs from `GET https://api.imagenhub.ai/api/models/imagenhub/image-edits`, which needs no key.
- **A new model:** read its inputs from `GET /models/{name}` and its credits from `GET /models/{name}/pricing`, both public. Add it to `models.ts` and to `models` in the kit. Do not guess.
- **A new look for the merchant:** save it in ImagenHub with `create-template` and add it to `pinned`.

## Checking a change

Run the check, then open every tab in the draft: choose a photo, try, make the rest, add. Samples stand in for images. Say that real images still have to be tried after Apply.
