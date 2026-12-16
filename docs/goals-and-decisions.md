# WBSheet — goals and decisions

Dec 16, 2026 · @Mauricio

## Project goals

One task table is the single source of truth; every chart is a read-only view drawn from it. The model is the OpenProj / Microsoft Project workflow: a sheet holds the work, and the WBS diagram and Gantt chart only render it.

- **Tasks first.** Plan the work breakdown structure before any durations or dependencies, then add scheduling data as a second pass.
- **PlantUML-style WBS syntax.** Tasks can be written and read as PlantUML `@startwbs` text (`*` for the root, `**` for phases, `***` for work packages), so a plan can be typed fast and pasted elsewhere.
- **Rendered views, never edited.** The WBS chart and Gantt chart are generated output only. All edits happen in the table or the text.
- **Light and fast.** A browser app in plain JavaScript with no install, replacing the slow Java tooling of PlantUML for this job.
- **Web and desktop, one codebase.** The app ships both as a website and as a desktop app, built from the same code. The web version is static files (Netlify or Cloudflare Pages from a private repo); the desktop version wraps the same files and adds local file saving. Platform-specific code stays behind a small storage layer (browser, Google Drive, local disk).
- **Grows into a larger tool.** The prototype is the base for a fuller planning app; decisions are recorded here as it grows.

## Prototype scope

The first prototype is a single self-contained HTML page that keeps the plan in the browser.

**In scope**

- Task grid: add, rename, indent, outdent, move and delete tasks with the keyboard; undo and redo
- Three outline modes: **Text** (PlantUML WBS syntax), **Tasks** (WBS only), **Schedule** (adds days and dependencies)
- Automatic WBS numbering (1, 1.1, 1.2 ...) and computed start and finish dates
- Read-only WBS chart and Gantt chart, updated live
- A spreadsheet driver (io.js) opens and saves .xlsx and .csv files, and also opens .ods and exports from Microsoft Project or ProjectLibre. Saved sheets keep the outline stars, durations and dependencies, so they round-trip unchanged. Paste an indented list or PlantUML text; copy out as PlantUML or draw.io XML

**Out of scope for now**

- Costs, resources, baselines and progress tracking
- Editing in the charts (drag on the Gantt, rearranging the tree)
- Multi-user sharing and server storage; the plan lives in one browser
- Tickets under tasks (see Next steps)

## Decision log

All decisions so far were made on 16 Dec 2026, while planning the prototype.

| Date | Decision | Reason |
| --- | --- | --- |
| 16 Dec 2026 | Tickets under tasks go on the roadmap, with a Kanban board as the detailed view of one WBS task | Big tasks need splitting into smaller tickets that are followed day to day on a board |
| 16 Dec 2026 | WBS items use PlantUML WBS syntax (`*`, `**`, `***`) | Familiar, fast to type, and pastes straight into PlantUML |
| 16 Dec 2026 | WBS chart and Gantt chart are render-only | All editing happens in one place, the table; the charts never drift from the data |
| 16 Dec 2026 | Focus development on the task table | The table is the source of truth, so it carries the editing work |
| 16 Dec 2026 | Tasks first, durations and dependencies second | Matches how the plan is actually built: structure, then schedule |
| 16 Dec 2026 | Browser app in JavaScript, not Python | Live feedback while typing; nothing to install |
| 16 Dec 2026 | One sheet is the source of truth, charts are views | Same design as OpenProj and Microsoft Project, which worked well |
| 16 Dec 2026 | draw.io for hand-polished diagrams, via XML export | Editable output when a chart must be tidied for a report |

## Data model and scheduling rules

The plan is one ordered list of tasks; position plus outline level gives the tree, as in Microsoft Project.

| Field | Meaning |
| --- | --- |
| id | Stable internal key; survives renames and moves |
| name | Task text |
| level | Outline depth: 0 = phase (`**` in PlantUML), 1 = work package (`***`), and so on |
| duration | Days, whole numbers; blank = not scheduled yet, 0 = milestone |
| depends on | Task ids, shown to the user as WBS numbers ("1.2, 2.1") |

- WBS numbers are computed from order and level, never stored.
- The project root (`*` in PlantUML) is the project name, not a task row.
- A task starts when all its predecessors finish, and no earlier than its parent's earliest start (forward pass of the critical path method).
- A summary task spans from its earliest child start to its latest child finish; its own duration is computed.
- Circular dependencies are flagged in red and ignored until fixed.
- Dates count working days by default (weekends skipped); this can be turned off.

## Roadmap and open questions

The next big feature is splitting a task into smaller tickets and following those tickets on a Kanban board.

1. **Tickets under tasks.** Any WBS work package can be split into tickets: smaller units with an owner and a status. Each ticket belongs to exactly one task, so the WBS stays clean.
2. **Kanban board.** Each board is a detailed view of one task defined in the WBS: open a work package and its tickets move across status columns To do, Doing, Waiting and Done; Waiting holds tickets blocked on someone or something else, like Trello. The WBS stays the overview; the board is the drill-down. The ticket's status is the only new data. Columns are stored as data, not hard-coded: the project keeps a list of columns, each with an id, a name and a category (not started, active, blocked or done), and a ticket stores the column id. The app ships the four default columns only, but custom columns later need no change to saved plans, and roll-up reads the category, not the name.
3. **Roll-up.** A task's progress comes from its tickets, so the Gantt chart can show how far each work package has got.

**Open questions**

- [ ] When to turn on custom columns per project (the data model already allows them)
- [ ] Do tickets carry their own durations, or only a status?
- [ ] Should this replace Trello for the Kanban board, or sync with it?
- [ ] Where does the plan live once it is shared: a file, a database, or Git?
- [ ] Do we need the backward pass (slack and critical path highlighting)?
