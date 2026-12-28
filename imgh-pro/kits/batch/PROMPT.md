# Kit 3: Batch runner

The merchant has many products and wants all their photos to match, or all of them in a new look. They choose products or a collection, choose a look, try 3, make the rest, and add them all with one press. A switch does the same for every new product.

## 1. Read their account and their store

- ImagenHub connection, only read: `list-templates`, `get-credits`. Skip templates whose model name starts with `openai/gpt-image-1`, since OpenAI has switched those models off.
- Store: how many products they have, and whether their main photos differ in shape and background.

If ImagenHub is not connected, say how in one line: Settings, Connections, Add custom MCP server, `https://api.imagenhub.ai/mcp`. The app also works without it, but then you cannot save the look below for them.

## 2. Ask up to two questions

1. "What should happen to your photos?" Offer:
   - Make them all match: same size, same margin, same background
   - Put them in a new scene or season
   - Use a look I already have (only when they have one)
2. For the first answer: "Which background and shape?" Offer: white square, a brand color, white with a soft shadow.

## 3. Save the look

The app has **Make them match** as its first choice, with their background, shape and margin from the settings below. Save it as a template too only when they also want it inside ImagenHub.

For **make them all match**, save this template with `create-template`, after a yes. It was tried on five photos of different shapes: each came out 2048 x 2048 with the same margin, for 6 credits a photo.

- `name`: `Matching set`
- `description`: `Same size, centered, same margin, white background`
- `model_id`: the id of `imagenhub/image-edits` in `list-models`
- `default_inputs`:

```json
{ "action": "alignment", "center": true, "remove_background": true, "padding": 0 }
```

- `post_processing`, in this order:

```json
[
  { "model": "imagenhub/image-edits", "params": { "action": "resize", "width": 2048, "height": 2048 } },
  { "model": "imagenhub/image-edits", "params": { "action": "alignment", "center": true, "remove_background": true, "padding": 8 } },
  { "model": "imagenhub/image-edits", "params": { "action": "change_background", "background_color": "#FFFFFF" } }
]
```

Keep the order. Resizing first leaves the old background in, and resizing last cuts the margin off.

- A brand color: change `background_color`, and the description with it.
- A soft shadow: put `{ "action": "add_shadow", "output_mode": "composite" }` in the last step. It is always on white.
- Another shape: change `width` and `height`. The product is never stretched.

For **a new scene or season**, save one of the looks in `kits/looks/PROMPT.md`.

## 4. Set

Change only `kits/batch/settings.ts`, and only these lines. Staff choose the use on the app's first screen, so no other file changes:

| Line | What to write |
|---|---|
| `title` | `Batch runner`, or what they call the job. |
| `pinned` | The look you saved or they picked: `{ kind: "template", id: "...", name: "...", about: "..." }`. |
| `color` | Their background color as `#RRGGBB`. Make them match starts with it. |
| `size` | `"square"`, `"portrait"` or `"landscape"`, for Make them match. |
| `mainPhoto` | `true` when the photos should match on collection pages. The old photos stay on the products. |
| `newProducts` | `false` when they do not want the switch. The switch itself is off until they turn it on. |
| `most` | Leave 100. Lower it when they want a cap on one press. |

## 5. Say at the end

Give the price for their own store: products times credits for one photo, next to the credits they have. When they do not have enough, say so.

Never ask for the API key. The merchant adds it with Add key when they review the draft.
