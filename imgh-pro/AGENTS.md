# ImagenHub

This app fixes and makes product photos with ImagenHub. A merchant who knows nothing about ImagenHub picks what is wrong with a photo, and the app already has the best recipe for it. They look at the result, and only then does it go on a product. Read this file before you change the app.

## The idea

- **The merchant names the problem, the app brings the answer.** No recipe asks for a prompt. A question has options and a usual answer, so one press is enough.
- **Each photo gets its own way.** The page looks at a photo before it says a price: is the background plain, is it too small. The merchant does not have to know the difference.
- **Their own words come on top.** They are added to the recipe and never replace it.
- **A result that is not right has a next step.** `remediesFor` turns the usual complaints into one press.
- **The price is ImagenHub's price list, step by step.** The page adds up the steps and shows it before the press.

## Where things are

- `problems.ts`: the problems, their questions, their recipes and what to do when a result is not right. Start here.
- `settings.ts`: the one file to change for a store. `TAILOR.md` explains it. `EXTEND.md` is for wishes the app does not cover.
- `start.tsx`: the first screen. `checkup.ts`: the free look at photos, done in the browser. It finds what is wrong with the store's main photos, and it tells each recipe what kind of photo it gets. `examples.tsx`: the before and after pictures in `assets/`.
- `job.tsx`: one problem, from the photos to the result. `picks.tsx`: choosing photos. `results.tsx`: before and after, the remedies, and the button that adds them.
- `page.tsx`: the tabs. `one.tsx`: the photo editor. `looks.tsx`: saved templates and workflows, and ImagenHub's art styles. `history.tsx`: earlier runs. `account.tsx`: what was used in the last 7 days, and the way to another key. `setup.tsx`: the two steps to the key, and the check of the key after Apply.
- `look.ts` and `finish.tsx`: the store's background, shape and margin. `automatic.tsx`: the switch for new products. `words.tsx`: a prompt with its model and settings. `goods.tsx`: finding products. `parts.tsx`: small pieces and the calls to the functions. `sidekick.ts`: messages to Sidekick, and the review screen.
- `runs.ts`: what the page knows about runs. It starts them and asks how they are going.
- `tools.ts`: every step with its inputs and credits. `models.ts`: the models a prompt can use.
- `work.ts`: a piece of work, a photo and a run, for the page and the functions alike.
- `imagenhub.ts`: every call to ImagenHub. `collect.ts`: takes finished images and saves them. `files.ts`: Shopify Files and products. `records.ts`: keeps a run.
- `home.ts`: the app's address, the name of its records, and ImagenHub's site.

Functions in `api/`:

| Function | What it does | Spends credits |
|---|---|---|
| `start` | Keeps a run and sends all its photos to ImagenHub at once | Yes, after a press |
| `check` | Looks at a run and saves what is finished | Only to finish what staff started |
| `settle` | Adds images to products, or leaves them out | No |
| `generate` | One image for the photo editor, while the page waits | Yes, after a press |
| `attach` | Saves that image in Files, and on a product | No |
| `looks` | Lists templates, workflows and art styles, and reads one | No |
| `colors` | The colors some products are sold in | No |
| `look` | Keeps the store's background, shape and margin | No |
| `key` | One free read, to see if the key works | No |
| `used` | What the account made and spent in the last 7 days | No |
| `automatic` | Turns the switch for new products on or off | No |
| `arrived` | A new product came in and the switch is on | Yes, 50 a day at most |
| `sweep` | Every hour, does what `check` does while the page is closed | Only to finish what staff started |

## How a photo is made

`recipeOf` gives the steps for one photo, and a prompt when the first step draws. What it needs to know about the photo is in `Asked`: `stands` (it gets a shadow), `busy` (the background is not one plain color), `small` (under 800 pixels) and `light` (up to 1.1 megapixels, which ImagenHub cuts out for 1 credit and not 2).

| The photo | What happens | Why |
|---|---|---|
| Plain background | Center on nothing, resize, center with a margin, background | Cheapest. The product keeps its own pixels. |
| Busy background | Cut out, resize, white, center with a margin, background | Centering alone keeps the table or shelf under a product. The cut-out does not, but it leaves faint dots all over, so it goes on white before it is centered. |
| Too small | Nano Banana 3 draws it again at 2K, then center and background | Enlarging a small photo to 2048 pixels makes a blur. |

Keep these orders. Others leave the old background in, or put the product small in a corner.

- **A shadow on a color** takes three requests. ImagenHub sets a shadow on white only, so the shadow is made apart, gets the color, and the product goes on top. `on` and `behind` in a `Step` say which earlier picture it needs.
- **For marketplaces** nothing follows after a drawing. Google wants pictures made by AI to carry a label inside the file. Nano Banana puts it in, and the photo editor's steps take it out.
- **Words in a picture** are for GPT Image 2.6 Flare. It charges for the size of the photo too, so `slim` sends a copy of 1024 pixels, which is what its price list is for.
- **A season** is one scene told in full, so every product of a set gets the same one.

`checkup.ts` finds out about the photo from a copy of 800 pixels. When the photo may be larger than that, it asks Shopify for one line of it, 1 pixel high: the line only comes back that wide when the photo is. A photo it cannot read counts as busy, since that way works for every photo.

Several steps go to ImagenHub as one request. `templateFor` saves them once as a template named `Imgh pro: ...` in the merchant's account, and each photo then uses it with its own prompt. This matters: a free plan has 20 requests a day, and four steps sent one by one would use four. When the account does not keep the steps, `collect.ts` sends them one by one instead, and the result and the price are the same. `endOf` in `tools.ts` says where a request has to end.

A print file is the exception. `POST /batch/design/clone` and `/batch/design/redesign` take no label, so the shot keeps the id of its `task`. The file is too large for Shopify Files, so staff download it. The same goes for any other picture that Files does not take: it is `ready` without a `file`.

## Data

A run is one metaobject of the type `$app:imgh-run`. `work` holds what was asked and `shots` holds up to 200 photos, each with its product, its answer to the question (`part`), its new image and its `state`: `making`, `saving`, `ready`, `added` or `failed`. A failed one also says where to solve it, in `help`. `open` is `yes` while something is still on its way.

One record holds the whole run on purpose. Each call to the store waits, so 100 photos take about 10 calls this way and more than 600 with a record for each photo.

ImagenHub is asked by label, not by id: every request carries `run` and `shot`, and `problem` for the team that reads the numbers. A function that stops half way loses nothing, since `check` finds the images by their labels. When a photo takes more than one request, the next ones are labelled with their step: `a1`, `a1.3`, `a1.5`. The run is kept before a next step is sent, so a stop never pays twice. Pictures that a later step needs are in `kept`.

`imgh` is the `resource_prefix`. If the app has another one, write that in every file that holds `imgh`.

## Rules

- Nothing goes on a product before staff press Add.
- Opening a page never spends credits. Only `start`, `generate` and `arrived` begin something. `check` and `sweep` only finish what was begun.
- Show the price before the press. It comes from `priceOf`, never from a number in the text, and only after the page has looked at the photo.
- Never write the key in a file or ask for it in the chat. The merchant adds it with Add key when they review the draft.
- Call ImagenHub only from a function. Every input is `{ "type": "...", "content": ... }`, with the type from the model's own schema: `string`, `integer`, `number`, `boolean`, and `image` for photos. Only the inputs saved in a template are plain values.
- An image from the API is gone after 7 days. `check` and `sweep` save it in Files long before that.
- Call the store through `patient` in every function. It waits and tries again when Shopify answers "Throttled".
- The page reads products with `shopify.query`, which does not have every field of the Admin API. Fields that are not in `goods.tsx` belong in a function, as in `colors`.
- A template on an `openai/gpt-image-1` model cannot run any more. `RETIRED` in `imagenhub.ts` marks it.
- `arrived` only runs work that needs no answer from staff. `runsAlone` in `work.ts` decides.
- The upload box stays on the page while an upload runs, so `picks.tsx` is hidden and not removed.
- In a draft there is no key and no upload, so the page shows the examples. Keep `Setup` in it, and never name a button of the app Review or Apply.
- Product photos on a page go through `sized`, so the page loads small copies.
- A problem is written as the merchant would say it. No model names, no settings and no prompt in it.

## Checking a change

Run the check, then open the draft: the first screen, one problem from each group, choosing photos, and the photo editor. The main button of a problem opens the two steps to the key there. Say that real photos still have to be tried after Apply.
