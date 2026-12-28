# Kit 4: All of ImagenHub

One app for a team that makes images every week. Three tabs:

- **Many photos**: a look on up to 100 photos in one go, with quick fixes, their own looks, or their own words.
- **One photo**: clean up, change with words, make sharper, or start from words alone.
- **History**: every run with its look, its images and its cost, and a button to use it again.

## 1. Read their account

ImagenHub connection, only read: `list-templates`, `list-workflows`, `get-credits`. Skip templates whose model name starts with `openai/gpt-image-1`, since OpenAI has switched those models off. If it is not connected, say how in one line: Settings, Connections, Add custom MCP server, `https://api.imagenhub.ai/mcp`.

## 2. Ask one question

"Which of these will your team do first?" Offer: many photos, one photo. The answer decides the tab that opens first.

## 3. Set

Change only `kits/all/settings.ts`, and only these lines. Staff choose the use on the app's first screen, so no other file changes:

| Line | What to write |
|---|---|
| `tabs` | The tab they do first goes first: `["many", "one", "history"]` or `["one", "many", "history"]`. |
| `pinned` | Up to six of their looks, the most used first. |
| `first` | `"look"` when they start from a style, `"photos"` when they start from products. |
| `color` | Their brand color as `#RRGGBB`, from their theme. |
| `newProducts` | `false` when they do not want the switch for new products. |

If they have no looks yet, offer to save **Matching set** from `kits/batch/PROMPT.md` and one look from `kits/looks/PROMPT.md`, after a yes.

## 4. Say at the end

One sentence for each tab, and the credits they have now.

Never ask for the API key. The merchant adds it with Add key when they review the draft.
