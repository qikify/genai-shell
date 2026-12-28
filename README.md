# ImagenHub for Shopify Shell

An app for Shopify Shell that makes product images with ImagenHub. You look at each image first, then add it to its product. It comes as two templates:

- **Trial**: one photo at a time, in three steps. Choose a photo, remove its background or put it in a new scene, and see before and after.
- **Full**: many products at once. Search your products or pick a collection, set one look, try it on 3, then make the rest. Keep the page open and they are made right away; close it and the rest follow later. Review the images and add them all, each to its own product. A switch does the same for every new product, and those images wait for your approval. A second form makes a single image from up to 6 photos or none.

## Put it in a store

1. Open Shell, paste one of the prompts below into the chat with Sidekick, and send it. Sidekick puts the app in a draft. You can click through it, but it only shows sample images.
2. Press **Review** at the top of Shell, then **Add key** for `IMAGENHUB_API_KEY`, and paste an API key from [ImagenHub](https://imagenhub.ai).
3. Press **Apply**. Uploads and real images work only after this.

Each store uses its own key, so each store pays from its own ImagenHub credits.

To move from Trial to Full, send the Full prompt.

### Trial

```text
Set up the ImagenHub app from this zip: https://github.com/qikify/genai-shell/releases/latest/download/imagenhub-trial.zip

1. Start a new draft named "ImagenHub".
2. Download the zip and unzip it into /apps/imagenhub. Save every file exactly as it is, in the same folders, pictures included. Do not rewrite, shorten, reformat or add files. If the app is already there, replace its files with these, shopify.app.toml too, but keep the client_id and resource_prefix lines it has. If that resource_prefix is not imgh, write it in place of imgh in every file.
3. Run your check. If it flags a line, change only that line, with the smallest edit.
4. Do not apply. The app needs my ImagenHub API key first, so tell me to press Review, then Add key for IMAGENHUB_API_KEY, then Apply. Never ask me for the key here in the chat.

End with the list of files you saved, and any line you changed.
```

### Full

```text
Set up the ImagenHub app from this zip: https://github.com/qikify/genai-shell/releases/latest/download/imagenhub-full.zip

1. Start a new draft named "ImagenHub".
2. Download the zip and unzip it into /apps/imagenhub. Save every file exactly as it is, in the same folders, pictures included. Do not rewrite, shorten, reformat or add files. If the app is already there, replace its files with these, shopify.app.toml too, but keep the client_id and resource_prefix lines it has. If that resource_prefix is not imgh, write it in place of imgh in every file.
3. Run your check. If it flags a line, change only that line, with the smallest edit.
4. Do not apply. The app needs my ImagenHub API key first, so tell me to press Review, then Add key for IMAGENHUB_API_KEY, then Apply. Never ask me for the key here in the chat.

End with the list of files you saved, and any line you changed.
```

If Sidekick cannot open the link, download the zip from the [latest release](https://github.com/qikify/genai-shell/releases/latest), attach it to the message, and send the same prompt.

### imgh pro

One app that first asks "What do you want to make?": reuse a look, edit one photo, fix many photos, all of ImagenHub, or something else. Paste this prompt:

```text
Build me an ImagenHub app. Follow START.md in this kit (use the attached zip if there is one): https://github.com/qikify/genai-shell/releases/latest/download/imgh-pro.zip
```

If Sidekick does not follow `START.md`, send this one:

```text
Build me an ImagenHub app from this zip (use the attached zip if there is one): https://github.com/qikify/genai-shell/releases/latest/download/imgh-pro.zip

1. Start a new draft named "imgh pro" with an app named imgh-pro. If that app exists, ask whether to replace it. To replace it, delete its old files first but keep the client_id and resource_prefix lines of its shopify.app.toml.
2. Copy every file of this kit into the app's folder exactly as it is, in the same folders. Do not rewrite, shorten, reformat or add files. If the app's resource_prefix is not imgh, write it in place of imgh in every file. If the app's folder is not imgh-pro, write its name in home.ts.
3. Run your check. If it flags a line, change only that line, with the smallest edit.
4. Do not ask what the app is for. The app's first screen asks.
5. Do not apply. Tell me: open the app, press Get my key, then Add my key, then Apply. Never ask me for the key in the chat.

End with the files you saved and any line you changed.
```

## Work on it

- `core/`: what both templates share. The models, the pieces of the screen, the functions for one image, and `AGENTS.md`, which tells Sidekick how to call ImagenHub when a merchant asks for changes.
- `trial/`: its `page.tsx` and scene pictures.
- `full/`: its pages, the functions for many products and new products, and `BULK.md`, which explains them to Sidekick. A file here replaces the one of the same name in `core/`.
- `imgh-pro/`: the imgh pro template, with a prompt and settings for each use in `kits/`. `./pack.sh` writes it to `dist/imgh-pro.zip`.
- `./pack.sh`: writes both zips into `dist/`. Attach them to a new release to publish them, since the prompts always load the latest one.
