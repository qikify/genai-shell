# ImagenHub

This app fixes and makes product photos with ImagenHub. A merchant who knows nothing about ImagenHub picks what is wrong with a photo, and the app already has the best recipe for it. They look at the result, and only then does it go on a product. Read this file before you change the app.

## The idea

- **The merchant names the problem, the app brings the answer.** No recipe asks for a prompt. A question has options and a usual answer, so one press is enough.
- **Their own words come on top.** They are added to the recipe and never replace it.
- **A result that is not right has a next step.** `remediesFor` turns the usual complaints into one press.
- **The price is ImagenHub's price list, step by step.** The page adds up the steps and shows it before the press.

## Where things are

- `problems.ts`: the problems, their questions, their recipes and what to do when a result is not right. Start here.
- `settings.ts`: the one file to change for a store. `TAILOR.md` explains it. `EXTEND.md` is for wishes the app does not cover.
- `start.tsx`: the first screen. `checkup.ts`: the free look at the store's main photos, done in the browser. `examples.tsx`: the before and after pictures in `assets/`.
- `job.tsx`: one problem, from the photos to the result. `picks.tsx`: choosing photos. `results.tsx`: before and after, the remedies, and the button that adds them.
- `page.tsx`: the tabs. `one.tsx`: the photo editor. `looks.tsx`: saved templates and workflows, and ImagenHub's art styles. `history.tsx`: earlier runs. `setup.tsx`: the two steps to the key, and the check of the key after Apply.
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
| `automatic` | Turns the switch for new products on or off | No |
| `arrived` | A new product came in and the switch is on | Yes, 50 a day at most |
| `sweep` | Every hour, does what `check` does while the page is closed | Only to finish what staff started |

## How a photo is made

`recipeOf` gives the steps for one photo, and a prompt when the first step draws. There are two kinds:

- **Cut out**: cut out, resize, center with a margin, background. The product keeps its own pixels. Keep this order: another one leaves the old background in or cuts the margin off.
- **Drawn**: Nano Banana 3 draws a new picture at 2K. When the product should end up alone, the last steps of the first kind follow.

Several steps go to ImagenHub as one request. `templateFor` saves them once as a template named `Imgh pro: ...` in the merchant's account, and each photo then uses it with its own prompt. This matters: a free plan has 20 requests a day, and four steps sent one by one would use four. When the account does not keep the steps, `collect.ts` sends them one by one instead, and the result and the price are the same.

A print file is the exception. `POST /batch/design/clone` and `/batch/design/redesign` take no label, so the shot keeps the id of its `task`. The file is too large for Shopify Files, so staff download it.

## Data

A run is one metaobject of the type `$app:imgh-run`. `work` holds what was asked and `shots` holds up to 200 photos, each with its product, its answer to the question (`part`), its new image and its `state`: `making`, `saving`, `ready`, `added` or `failed`. A failed one also says where to solve it, in `help`. `open` is `yes` while something is still on its way.

One record holds the whole run on purpose. Each call to the store waits, so 100 photos take about 10 calls this way and more than 600 with a record for each photo.

ImagenHub is asked by label, not by id: every request carries `run` and `shot`, and `problem` for the team that reads the numbers. A function that stops half way loses nothing, since `check` finds the images by their labels. Steps that go one by one are labelled `a1`, `a1.1`, `a1.2` and so on, and the run is kept before a next step is sent, so a stop never pays twice.

`imgh` is the `resource_prefix`. If the app has another one, write that in every file that holds `imgh`.

## Rules

- Nothing goes on a product before staff press Add.
- Opening a page never spends credits. Only `start`, `generate` and `arrived` begin something. `check` and `sweep` only finish what was begun.
- Show the price before the press. It comes from `priceOf`, never from a number in the text.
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
