# Kit 2: Photo editor

The merchant works on one photo at a time. They choose a photo, clean it up or change it in their own words, go back a step when they want, and save it to Files or to a product.

Three tools:

- **Clean it up**: white, colored or clear background, a soft shadow, a set size and an equal margin. The product itself is cut out, not redrawn. 2 to 6 credits.
- **Change it with words**: a new scene, a new color, something removed. A model draws a new image. 4 to 17 credits.
- **Bigger and sharper**: for small supplier photos. 5 credits.

## 1. Ask up to two questions

1. "Where will these photos go?" Offer: my store, a marketplace, ads and social posts. This sets the size and the background.
2. Only when they said my store: "What is behind your products now?" Offer: white, one brand color, clear.

## 2. Set

Change only `kits/editor/settings.ts`, and only these lines. Staff choose the use on the app's first screen, so no other file changes:

| Line | What to write |
|---|---|
| `title` | `Photo editor`, or their own word for it. |
| `size` | My store or a marketplace: `"square"`. Ads and social posts: `"portrait"`. |
| `color` | Their brand color as `#RRGGBB`. Read it from their theme when they said brand color. |
| `margin` | `8` for a store. `5` for a marketplace, so the product fills the frame. |
| `tools` | Take out what they do not want. The first one is open at the start. |
| `mainPhoto` | `true` when the new photo should come first on the product. |

A marketplace has its own rules for size and background. Do not promise that a photo passes them.

## 3. Say at the end

Say what each tool costs, and that Clean it up keeps the product as it is while Change it with words draws a new image, so they should compare it with the original before they save it.

Never ask for the API key. The merchant adds it with Add key when they review the draft.
