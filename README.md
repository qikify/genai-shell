# ImagenHub for Shopify Shell

An app for Shopify Shell that makes product images with ImagenHub. Look at the result first, then add it to a product. It comes as two templates:

- **Trial**: three steps. Choose a photo, remove its background or put it in a new scene, and see before and after.
- **Full**: one form. Choose a model, add up to 6 photos or none, write a prompt, and set the shape, resolution, quality and background.

## Put it in a store

1. Open Shell, paste one of the prompts below into the chat with Sidekick, and send it. Sidekick puts the app in a draft, where you can click through it and it shows sample images.
2. Press **Review**, then **Add key** for `IMAGENHUB_API_KEY`, and paste an API key from [ImagenHub](https://imagenhub.ai).
3. Press **Apply**. Uploads and real images work only after this.

Each store uses its own key, so each store pays from its own ImagenHub credits.

To move from Trial to Full, send the Full prompt.

### Trial

```text
Set up the ImagenHub app from this zip: https://github.com/qikify/genai-shell/releases/latest/download/imagenhub-trial.zip

1. Start a new draft named "ImagenHub".
2. Download the zip and unzip it into /apps/imagenhub. Save every file exactly as it is, in the same folders, pictures included. Do not rewrite, shorten, reformat or add files. If the app is already there, replace its files with these and keep its shopify.app.toml.
3. Run your check. If it flags a line, change only that line, with the smallest edit.
4. Do not apply. The app needs my ImagenHub API key first, so tell me to press Review, then Add key for IMAGENHUB_API_KEY, then Apply. Never ask me for the key here in the chat.

End with the list of files you saved, and any line you changed.
```

### Full

```text
Set up the ImagenHub app from this zip: https://github.com/qikify/genai-shell/releases/latest/download/imagenhub-full.zip

1. Start a new draft named "ImagenHub".
2. Download the zip and unzip it into /apps/imagenhub. Save every file exactly as it is, in the same folders, pictures included. Do not rewrite, shorten, reformat or add files. If the app is already there, replace its files with these and keep its shopify.app.toml.
3. Run your check. If it flags a line, change only that line, with the smallest edit.
4. Do not apply. The app needs my ImagenHub API key first, so tell me to press Review, then Add key for IMAGENHUB_API_KEY, then Apply. Never ask me for the key here in the chat.

End with the list of files you saved, and any line you changed.
```

If Sidekick cannot open the link, download the zip from the [latest release](https://github.com/qikify/genai-shell/releases/latest), attach it to the message, and send the same prompt.

## Work on it

- `core/`: what both templates share. The models, the pieces of the screen, the two functions, and `AGENTS.md`, which tells Sidekick how to call ImagenHub when a merchant asks for changes.
- `trial/` and `full/`: each template's own `page.tsx`, and Trial's scene pictures.
- `./pack.sh`: writes both zips into `dist/`. Attach them to a new release to publish them, since the prompts always load the latest one.
