# The Vamp Live website

This is what [armm29393.github.io/vamp-live-web](https://armm29393.github.io/vamp-live-web/) shows. The app itself, a free player for multitracks on stage, is in [armm29393/vamp-live](https://github.com/armm29393/vamp-live).

There is no build step: what lies in `docs/` is what visitors get. `docs/index.html` is in English and `docs/th/index.html` in Thai.

```sh
node tools/serve.mjs      # shows the website on your computer
node tools/check.mjs      # looks it over, in about 20 seconds
```

Open it through `serve.mjs`, as it has no Thai letters when opened straight from its files.

## Which language opens first

The address without a language is the English page. It takes whoever reads Thai to the Thai one, and also a computer that is in English and in the time zone of Thailand. The app goes by the country there, which a website can't see. A language that somebody pressed is remembered by their browser. The script for this is at the top of `docs/index.html`.

So in Thailand `serve.mjs` shows you the Thai page. Press English for the other one.

## Changing it

Both languages have the same elements in the same order, so change both. Then run `check.mjs`. It compares the languages, follows the links, tries fifteen sizes of window, plays the song at the top and comes by as people from different countries. It needs Node 22 and Chrome.

| File | What it does |
| --- | --- |
| `tools/pictures.sh` | Takes the pictures of the app again, when its screen has changed. The app's repository is expected beside this one |
| `tools/scene` | The laptop at the side of the stage. `draw.sh` paints it again |
| `tools/demo.mjs` | Measures the song at the top and draws its waveform. There is no sound file: `docs/stage.js` makes the song |
| `tools/look.mjs` | Opens a page in a hidden Chrome and takes a picture. The others use it |

## Made by others

Thai is set in Noto Sans Thai, under the [SIL Open Font License](docs/fonts/OFL.txt).

## Licence

© 2026 ARMM. Like the app, the website is under the [GNU General Public License](LICENSE), version 3 or any later version.
