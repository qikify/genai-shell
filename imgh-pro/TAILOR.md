# Set imgh pro up for this store

For Sidekick. The merchant pressed "Let Sidekick set this app up for my store".

The app works without this. It only saves staff a press or two, so read first, ask at most one question, and change one file: `settings.ts`.

## 1. Read

- The store: what they sell, the shape of their main photos (square, portrait or landscape), and the colors of their theme.
- The ImagenHub connection, only read: `list-templates`, `get-credits`. If it is not connected, go on without it. To connect it: Settings, Connections, Add custom MCP server, `https://api.imagenhub.ai/mcp`.

## 2. Ask one question, only when the answer is not clear from the store

"What should be behind your products?" Offer: white, one of their theme's colors by name, clear.

## 3. Set

Change only these lines of `settings.ts`:

| Line | What to write |
|---|---|
| `look.back` | `"white"`, `"color"` with `look.color`, or `"clear"` for see-through. |
| `look.color` | Their color as `#RRGGBB`, only with `"color"`. |
| `look.shadow` | `"auto"` puts a soft shadow under products that stand, such as bags, shoes and mugs. `"yes"` puts it under every product, `"no"` under none. |
| `look.size` | Leave it at `"square"`: the app then takes the shape that most of their main photos have. Write `"portrait"` or `"landscape"` only when they ask for it. |
| `look.margin` | `8` for a store. `5` when the product should fill the frame. |
| `hidden` | Problems this store cannot have, by their name in `problems.ts`. No print on demand: `["print", "design", "art"]`. |
| `pinned` | Up to six of their own templates, the most used first: `{ kind: "template", id: "...", name: "...", about: "..." }`. Leave out every template whose model name starts with `openai/gpt-image-1`: OpenAI has switched those models off. |
| `mainPhoto` | `true` when a new photo should come first on the product. The old photos stay. |
| `newProducts` | `false` when they do not want the switch for new products. It is off until they turn it on. |

Leave the rest as it is unless the merchant asks for it: `title` is the name on the page, `onlyPinned` shows only the pinned templates in My looks, `models` are the ones offered for their own words, and `most` is how many photos go at once, up to 100.

Once staff change the look in the app, their choice counts and `look` is no longer read.

## 4. Say at the end

What you set and why, in two sentences. Then what fixing the main photo of every product would cost, as a range: products times the lowest and the highest credits on the card, next to the credits they have.

Never ask for the API key. The merchant adds it with Add key when they review the draft.
