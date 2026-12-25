# Project instructions

@context.md
@memory.md

## Commands

- Install: nothing to install. There is no build step and no dependencies.
- Run: `python -m http.server 8000`, then open <http://localhost:8000>.
- Test: there are no automated tests. Check in a browser at phone and desktop widths, with a keyboard, and with reduced motion on.

## Code layout

- `shared/`: `port.js` (all the data, tide and berth checks), `flags.js` (signal flags), `brand.css` (fonts, colours, page transitions).
- `index.html` and `main/`: the main page.
- `fiori-elements/`: Manage Port Calls. `js/extensions.js` holds the extension catalogue, `js/xray.js` the X-ray mode.
- `freestyle/`: Harbour Live. `js/harbour.js` is the geography, `js/voyages.js` the ship movements, `js/scene.js` the WebGL view, `js/flat.js` the fallback.

## Conventions

- Plain HTML, CSS and JavaScript, with relative links. Pages must also work when opened straight from disk, so no ES module imports or `fetch`.
- Both sites read `shared/port.js`. Changing it changes every page.
- Both sites accept a port call in the address, such as `#VM-2412`.
- Exactly one element per page carries `view-transition-name: door`.
- Annotation and extension names in the Fiori elements site must match SAP's documentation for OData V4.
- No SAP logo and no SAP "72" font.

## Rules

- Keep code, dependencies and secrets inside this project folder.
- When a decision is made or a lesson learned, add it to `memory.md`.
- When the goal, stack or status changes, update `context.md`.
