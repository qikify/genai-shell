# Kit 1: Reuse a look

The merchant has a style that works and wants it on more products. A look is a template or a workflow saved in ImagenHub. The app opens on their looks, takes product photos or uploads, tries 3, makes the rest, and adds each image to its product after a yes.

## 1. Read their account

Use the ImagenHub connection and only read: `list-templates` (100 a page), `list-workflows`, `get-credits`.

Leave out every template whose model name starts with `openai/gpt-image-1`. OpenAI has switched those models off, so these fail each time.

If ImagenHub is not connected, say how in one line: Settings, Connections, Add custom MCP server, `https://api.imagenhub.ai/mcp`. Go on without it if they prefer. The app reads their looks by itself after Apply.

## 2. Ask one question

- **They have looks:** "Which looks do you want in this app?" Offer up to three that fit what they sell, by name, and "All of them".
- **They have none:** "What should your new photos look like?" Offer the three below. Save the one they pick with `create-template`, after a yes. Saving is free. Running it costs credits.

Do not ask about models, sizes or prices. The app shows those.

## 3. Set

Change only `kits/looks/settings.ts`, and only these lines. Staff choose the use on the app's first screen, so no other file changes:

| Line | What to write |
|---|---|
| `title` | What they call the job, such as `Valentine photos`. Under 30 letters. |
| `pinned` | The looks they picked, first ones first: `{ kind: "template", id: "...", name: "...", about: "..." }`. Take `id` and `name` from the account. These show in the draft too. |
| `onlyPinned` | `true` when they picked by name, `false` for all of them. |
| `mainPhoto` | `true` only when they want the new image to be the product's main photo. |
| `tabs` | Add `"one"` when they also want to fix a single photo. |

## Looks to save when they have none

The app shows these three by itself, with words the merchant can change. Save one in ImagenHub when they want their own words to stay.

Find the model's id by its name with `list-models`. Write their own words in place of the brackets. The connection cannot save a `{{variable}}`, so save one look for each season or scene.

**Season photos**, `google/gemini-nano-banana-3/edit`, about 11 credits an image:

```json
{
  "prompt": "Place the product in a [Valentine's Day] setting that suits it, as a photo for an online store. Keep the product exactly as it is in the photo: same shape, colors, material, text and details.",
  "aspect_ratio": "1:1",
  "image_size": "1K"
}
```

**One scene for every product**, same model and price:

```json
{
  "prompt": "Place the product on [a light oak table by a window, soft morning light, a plain wall behind]. Same camera height and distance every time, the product in the middle. Keep the product exactly as it is in the photo: same shape, colors, material, text and details.",
  "aspect_ratio": "1:1",
  "image_size": "1K"
}
```

**One design on another product**, for print on demand, same model and price:

```json
{
  "prompt": "Take the printed design from the product in the photo and print it on [a plain white ceramic mug]. Copy the design exactly: same drawing, colors, letters and layout. Show only the new product on a light background, as a photo for an online store.",
  "aspect_ratio": "1:1",
  "image_size": "1K"
}
```

## 4. Say at the end

Name the looks that are in the app and the three steps to make real images. Tell them the API key must come from the same ImagenHub account as the connection, or their looks will not open.

Never ask for the API key. The merchant adds it with Add key when they review the draft.
