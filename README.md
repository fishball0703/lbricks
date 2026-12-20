# LBricks

[简体中文](README.zh-CN.md) · **English** · [日本語](README.ja.md)

**Interactive 3D building guides for brick models.**

Find a LEGO® set by number, gather the pieces on the parts list, and see where each piece fits from any angle. Switch between color and line art, replay supported steps, and resume where you left off.

**[Open LBricks](https://fishball0703.github.io/lbricks/)** · [Try Tree House 21318](https://fishball0703.github.io/lbricks/?model=21318-1&lang=en) · [Happy Plants walkthrough](docs/media/walkthrough.mp4?raw=1)

## Featured models

[![The Tree House, showing the canopy, cabins, and staircase](docs/media/tree-house.webp)](https://fishball0703.github.io/lbricks/?model=21318-1&lang=en)

**[Tree House 21318](https://fishball0703.github.io/lbricks/?model=21318-1&lang=en)** · 2,952 guide pieces · 1,397 steps

| [Titanic 10294](https://fishball0703.github.io/lbricks/?model=10294-1&lang=en) | [Colosseum 10276](https://fishball0703.github.io/lbricks/?model=10276-1&lang=en) |
| --- | --- |
| [![The Titanic model, showing the hull, decks, and four funnels](docs/media/titanic.webp)](https://fishball0703.github.io/lbricks/?model=10294-1&lang=en) | [![The Colosseum, showing its rows of arches and stepped seating](docs/media/colosseum.webp)](https://fishball0703.github.io/lbricks/?model=10276-1&lang=en) |
| 9,114 guide pieces · 2,583 steps | 9,060 guide pieces · 3,631 steps |

The full catalog covers **1,451 set numbers and 1,819 community models**. Of those models, 1,364 have step-by-step guides and 455 offer a finished model and parts list. The original [Woodland Cabin](https://fishball0703.github.io/lbricks/?model=little-cabin&lang=en) is a good first build with 47 pieces and 12 steps.

## Getting started

LBricks opens in English by default. Use the header on the catalog or in the building workspace to switch between **简体中文, English, and 日本語**. The browser remembers your language. You can switch mid-build and stay on the same step. Community set and part names may appear as supplied by LDraw.

### 1. Find a set

In the [set catalog](https://fishball0703.github.io/lbricks/?lang=en#models), enter `21318` or **Tree House** in the search box. Press Enter and select **Open building guide**. You can also browse by theme, release year, or part count. Each card shows the number of steps or indicates that a completed model is available to view.

![LBricks home showing the featured Titanic model and the set search box](docs/media/catalog.en.jpg)

### 2. Gather the pieces

Open the model and select **Prepare parts and start**. The 3D view lays out the pieces on the current page, and the list shows each piece’s name, identifier, and required quantity. Try searching for part `3023`. Select a list entry to mark it missing or select it again to clear the mark. When you are ready, select **Start building**.

![Tree House in the English parts workspace with the 3D layout and searchable parts list](docs/media/parts.en.jpg)

### 3. Build step by step

- **Identify the new pieces.** Color mode fades earlier pieces and keeps new pieces in color. Line art marks new pieces in yellow. Labels in the 3D view match the list under **Parts for this step**.
- **Check where pieces fit.** Drag to rotate, and scroll or pinch to zoom. On steps with animation, use pause, slow playback, or replay. Select **View completed model** to compare, then **Back to step** to continue.
- **Move through the guide.** Use the lower-right button to advance or open **All steps** to jump to a step. The browser saves your progress and missing-part marks. Reopen the same model and select **Resume at step N**.

![Tree House completed-model reference alongside the instructions for step 1373](docs/media/step.en.jpg)

<details>
<summary>Desktop shortcuts</summary>

| Key | Action while building |
| --- | --- |
| <kbd>←</kbd> / <kbd>→</kbd> | Previous / next step |
| <kbd>Space</kbd> | Next step |
| <kbd>R</kbd> | Replay the step |
| <kbd>O</kbd> | Open all steps |
| <kbd>?</kbd> | Open help |

</details>

## Work with BrickLink Studio

- **Edit an existing build.** Open [Tree House](https://fishball0703.github.io/lbricks/?model=21318-1&lang=en) or another set, choose a variant and select **Download for Studio**. Open the original LDraw file in Studio with **File → Open**. The cabin uses a simplified base and palette.
- **Bring your own design.** In Studio, use **File → Export As → LDraw**. Drop the `.ldr` or `.mpd` into [Import model](https://fishball0703.github.io/lbricks/?studio=1&lang=en). Files up to 8 MB are processed locally. Some unencrypted `.io` files also work. Missing parts are listed, and prints and colors may differ.
- **Share the guide.** Use **Share guide → Copy link**. For long links, send the `.lbricks` file and open it with **Import model**. Both formats include the model text, author and comments. Share only with permission.

The viewer follows STEP and ROTSTEP boundaries and expands submodels. If steps are missing it estimates a bottom-up order. Check the sequence before a physical build.

## Run locally

Use Node.js 22.22 or later. The repository and the [starter ZIP](https://github.com/fishball0703/lbricks/releases/download/models-v1/LBricks-Start.zip) include a prebuilt edition that runs without installing npm dependencies.

```sh
git clone https://github.com/fishball0703/lbricks.git
cd lbricks
node start.mjs
```

Open [127.0.0.1:4174](http://127.0.0.1:4174/?lang=en). The starter edition includes five sets, among them Tree House and Happy Plants, plus the original cabin. Select **Installed sets only** in the catalog to see them. For the full library, download [library.brk from models-v1](https://github.com/fishball0703/lbricks/releases/download/models-v1/library.brk), put it in `release/`, and restart the server.

## Build and deployment

**Next.js** builds the static site. **Three.js** renders the models in the browser. The app loads community models on demand and saves building progress in the browser. [Build, verify packs, and publish to GitHub Pages (Chinese)](docs/build-and-publish.md)

## Sources and license

LBricks is an independent learning project based on Bygga and LDraw community data. The app code uses the [MIT license](LICENSE). Models and parts retain their source licenses, and derived assembly data uses [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

Thank you to the Bygga developers and the LDraw community’s model authors and part maintainers. [Full credits and licenses](https://fishball0703.github.io/lbricks/ldraw/ATTRIBUTION.html) · [NOTICE](NOTICE)
