# WBSheet

A lightweight planning tool built around one idea: **a single task table is the source of truth, and every chart is a read-only view of it.**

You write the work breakdown structure first, in PlantUML-style syntax or in the task grid. Then you add durations and dependencies, and the app works out the dates. The WBS chart and the Gantt chart are drawn from that same list.

```
* Website relaunch
** Discovery
*** Stakeholder interviews
*** Content audit
** Design
*** Wireframes
```

## Status

Early prototype. It is plain HTML, CSS and JavaScript, with no build step. Its one library (SheetJS) and its font (Figtree) are bundled, so it works offline. Plans are kept in the browser's local storage; save to .xlsx or .csv for a copy you own.

## Run it

Open `src/index.html` in a browser. To serve it locally instead:

```sh
cd src
python3 -m http.server 8000
# then open http://localhost:8000
```

## Download

Each tagged version has a zip on the [Releases](https://github.com/mauriciodev/wbsheet/releases) page. Unzip it and open `index.html`; nothing needs installing. To make a release, push a tag:

```sh
git tag v0.1.0
git push origin v0.1.0
```

In GitHub Desktop, create the tag before you push: in History, right-click the newest unpushed commit, choose Create Tag…, then click Push origin. Desktop sends the tag along with the commit, but a tag added to a commit that is already pushed stays local. Don't use "Draft a new release" on github.com: the workflow makes the release itself, and fails if one already exists for the tag.

## Features

- **Three outline modes:** Text (PlantUML WBS syntax), Tasks (WBS only) and Schedule (adds days and "after" dependencies)
- Automatic WBS numbering (1, 1.1, 1.2 …)
- Forward-pass scheduling, with summary tasks rolled up and circular dependencies flagged
- Optional working-days calendar that skips weekends
- Read-only WBS tree chart and Gantt chart, updated live
- Keyboard editing: Enter adds a task, Tab and Shift+Tab indent and outdent, Alt+↑/↓ moves a task, plus undo and redo
- **Spreadsheet driver** (`js/io.js`): open and save `.xlsx` and `.csv` files, and open `.ods` or exports from Microsoft Project or ProjectLibre. Columns are matched by header name, and saved sheets keep the outline stars, durations and dependencies, so files round-trip unchanged. `.xlsx` support uses [SheetJS](https://sheetjs.com) 0.20.3, bundled in `js/vendor/` and loaded on first use.
- Paste an indented list or PlantUML text, copy out as PlantUML or draw.io XML (in draw.io, choose Extras › Edit Diagram and paste), or open the WBS chart straight in draw.io (app.diagrams.net) in a new tab

## Project layout

```
src/
  index.html        page structure
  css/style.css     styles (light and dark)
  js/io.js          spreadsheet driver: table layout, CSV and XLSX read/write, file save
  js/app.js         data model, scheduling, rendering, editing
  js/vendor/        SheetJS 0.20.3 (Apache 2.0, see SHEETJS-LICENSE)
  fonts/            Figtree variable font (SIL OFL, see FIGTREE-OFL.txt)
docs/
  goals-and-decisions.md   goals, scope, decision log, data model, roadmap
```

## Deploying

The `src` folder is a static site, published to GitHub Pages at <https://mauriciodev.github.io/wbsheet/>. The workflow in `.github/workflows/pages.yml` deploys it on every push to `main`. To set it up once, open the repository's Settings › Pages and set Source to "GitHub Actions".

Netlify or Cloudflare Pages can also deploy it: set the publish directory to `src` and leave the build command empty.

## Roadmap

See [docs/goals-and-decisions.md](docs/goals-and-decisions.md). The main items are:

- Tickets under WBS tasks, with a Kanban board for each task (To do, Doing, Waiting, Done)
- A storage layer for the browser, Google Drive and local disk
- A desktop app built from the same code as the web app
