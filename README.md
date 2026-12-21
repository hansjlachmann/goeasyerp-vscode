# GoEasyERP

[GoEasyERP](https://github.com/hansjlachmann/goeasyerp) is a free, open-source Business
Application, an ERP system for small businesses: finance, sales, purchasing, inventory, projects
and fixed assets in one system. It runs in containers, on Docker or Kubernetes, has minimal
hardware requirements, and is published under the MIT open-source licence.

## The extension

Write a GoEasyERP **extension app** in VS Code, compile it with **Ctrl+Shift+B**, and publish it
with **F5** to GoEasyERP running in a local Docker container. The new code is live in the browser
seconds later.

An extension app adds to GoEasyERP without changing it: new tables and pages, fields on the base
application's tables, fields, columns and buttons on its pages, entries in the main menu, texts,
and business logic written in Go.

## Requirements

- Visual Studio Code 1.136 or newer.
- Docker: Docker Desktop on Windows and macOS, Docker Engine with Compose on Linux. Docker Engine
  28 or newer: with an older one, other computers on your network can reach the debugger.
- On Windows: Docker Desktop with **WSL 2**, running Linux containers.
- GoEasyERP 0.1.194 or newer, running as a development server. **Create Local Container** sets
  one up.

You do not need to install Go. The extension provides the version the base application uses,
without administrator rights and without changing a Go installation you already have.

The [Go](https://marketplace.visualstudio.com/items?itemName=golang.go) and
[YAML](https://marketplace.visualstudio.com/items?itemName=redhat.vscode-yaml) extensions are
installed together with this one.

## Getting started

For a guide with screenshots, see
[How to set up the VS Code GoEasyERP extension](https://goeasyerp.org/docs/vscode-extension/).

1. Run **GoEasyERP: Create Local Container**. The first start takes a few minutes.
2. Run **GoEasyERP: New App** and open the app's folder.
3. Add a field to the Customer table and show it on the Customer Card.
4. Press **F5**. The browser opens, and the field is on the Customer Card.

When VS Code asks whether you trust the app's folder, choose **Yes, I trust the authors**. The
extension does not run in a folder that is not trusted.

The first publish takes a few minutes, while the extension downloads Go and the base
application. After that, publishing typically takes about a minute with GoEasyERP 0.1.221 or
newer. It depends on your computer and on what changed.

In the app's folder the extension keeps its downloads in `.goeasyerp/`, writes `go.work`, and,
when it provides Go, sets `go.goroot` in the workspace settings. A new app's `.gitignore` leaves
all three out of your repository.

## Upgrading the local container

To develop against a newer GoEasyERP version, run **GoEasyERP: Upgrade Local Container** and choose
the version. The container keeps its database and its password. The database is upgraded with it
and cannot be moved back, so the older version cannot run on that data again. Your app's files are
not touched.

1. In your app's `go.mod`, set the version of `github.com/hansjlachmann/goeasyerp` to the new
   one. If your app needs the new version, set `min_version` in `application.yaml` too.
2. Run **GoEasyERP: Download Base**.
3. Press **F5** to publish your app to the upgraded container.

**Download Base** follows the server in `launch.json`. If that server is older than your app
requires, the extension says so, fetches the version your app requires, and does not publish to
that server.

To start over with an empty database instead, remove the container and create a new one.

## Commands and keys

| Command or key | Does |
|---|---|
| **Create Local Container** | Sets up GoEasyERP in Docker on your computer and makes its first user. Start, stop, upgrade and remove it with the matching commands. |
| **New App** | Writes a new app with its identity, number series and VS Code settings. |
| **Download Base** | Fetches the base application's source for the server's version, so code completion and go-to-definition know the base and your app's own fields. |
| **Compile** (Ctrl+Shift+B) | Builds and checks the app on your computer, with the same audit as the server's build, and writes its package. Errors appear in the Problems panel. Publishes nothing. |
| **Publish** (F5) | Compiles, publishes to the server of the selected launch configuration, shows the build log and opens the browser. The server compiles itself with your app, which takes a few minutes; the notification shows the step and the time. |
| **Publish without opening** (Ctrl+F5) | The same, without the browser and the debugger. |
| **Restart Server** | Restarts the server of a local container. |
| **Load Production Copy** | Replaces a local container's database with a production dump, made safe. |
| **Unpublish App** | Removes the app from the development server. |
| **Package App** | Writes the app's `.zip`, to upload to an installation. |
| **Update Translations** | Creates the translation files and adds the texts they miss. |
| **Next Free Object No.** / **Field No.** | Inserts the next free number of the app's number series. |
| **Open in Browser** | Opens the server's start page. |
| **Show Output** | Opens the extension's output. |

All commands start with **GoEasyERP:** in the Command Palette. The status bar shows the server of
the selected launch configuration and its state.

## Debugging

With `"debug": true` in its launch configuration, **F5** publishes the app and then attaches
VS Code's Go debugger to the server. Set breakpoints in your app's files or in the base
application's, and step from one into the other. A new app has a configuration for each:
**Local container** and **Local container (DEBUG)**. Pick one under **Run and Debug**.
**Ctrl+F5** never debugs.

- While the debugger is stopped at a breakpoint, the whole server waits, the browser too.
- A debug build runs slower than a production build.
- While the program runs, **F5** publishes again. **Shift+F5** detaches.
- If the server stops answering after VS Code was closed at a breakpoint, run
  **GoEasyERP: Restart Server**.

With `"breakOnError": true` the debugger also stops where an error is made, shows that line and
says the error in the status bar; **F5** continues. It stops on errors the code handles itself
too. The two function breakpoints under **Breakpoints** are how it works. This needs a
GoEasyERP version newer than 0.1.227.

Debugging needs a server on this computer and a GoEasyERP version newer than 0.1.225. To turn it
off for a container, put `GOEASYERP_DEBUG=false` in the container's `.env` file.

## A copy of production

**GoEasyERP: Load Production Copy** loads a dump of a production database (`pg_dump -Fc`) into a
running local container, to look into a problem with real data. It replaces that container's
database. Before the server starts, jobs are put On Hold, users without SUPER are deactivated,
API tokens are revoked, and e-mail and AI agents are switched off.

The copy holds real data: keep the dump outside your app's folder, never copy production's
`prod.env` or its keys, and remove the container and the dump when you are done. Needs
GoEasyERP 0.1.225 or newer.

## Snippets

Type the start of a name in a file of your app and press **Ctrl+Space**. The snippets fill in
your app's prefix and the next free numbers. **Tab** moves to the next placeholder.

| Snippet | In | Writes |
|---|---|---|
| `ge-table` | `custom/tables/` | A table of your own |
| `ge-tableext` | `tables/` | Fields on a base table |
| `ge-tableext-text` | `tables/` | A text or code field on a base table |
| `ge-list`, `ge-card` | `custom/pages/` | A list or card page |
| `ge-pageext` | `pages/` | Fields, a section and a button on a base page |
| `ge-pagefield` | `pages/` | One field on a base card page |
| `ge-reportlayout` | `custom/reports/` | The layout of a printed report |
| `ge-menu` | `menus/` | A main menu entry |
| `ge-texts` | `translations/` | Texts in one language |
| `ge-tablelogic-<Table>` | Go files | The triggers of one table, such as `ge-tablelogic-SalesHeader`, registered in `Register` |
| `ge-import` | Go files | An import of a base package, such as `gtables` for the records |
| `ge-register` | Go files | The `Register` function |
| `ge-tablelogic` | Go files | A table's triggers |
| `ge-function` | Go files | A function for a page's button |
| `ge-subscribe` | Go files | Logic that runs after a sales posting |
| `ge-report` | Go files | The code of a printed report |
| `ge-routine` | Go files | A routine for the menu, a button or the Job Queue |
| `ge-pagetriggers` | Go files | A page's triggers |

`ge-routine` needs GoEasyERP 0.1.232 or newer; `ge-report`, `ge-reportlayout` and
`ge-pagetriggers` need 0.1.233. They are offered when the base you downloaded has them.

For every snippet's placeholders, worked examples, and what each list and check offers, see
[Writing an app with snippets and completion](https://github.com/hansjlachmann/goeasyerp-vscode/blob/main/docs/writing-an-app.md).

## Tables, pages and fields by name

Where a file names a table or page of the base by its number, the extension offers them by name:
type part of the name, and it is written for you. This works for `extends_table:` in `tables/`,
`extends:` in `pages/`, `page_id:` in `menus/`, and for `source_table:` in `custom/pages/`.
`source_table:` always takes the table's name. `extends_table:` and `extends:` take the name from
GoEasyERP 0.1.219 on, and the snippets and lists then write it (`extends_table: Customer`,
`extends: Customer Card`); before that they write the number, and so does `page_id:`. A page name
that two pages share, such as Sales Orders, is written as the number. An app that uses names needs
`min_version` 0.1.219 or newer in its `application.yaml`. Hover over a number to see the name. The lists come
from the base application's source that **Download Base** fetched, for the version your app uses.

On a page, `source:` offers the fields of the page's table, the base's and those your app added.
`after:` and `before:` offer what the page already has: the fields of that section or the list's
columns, the sections, or the actions (those inside a menu button after its `in:`). `in:` offers
the page's menu buttons.

In a table's fields, `table:` under `table_relation:` offers the tables, the base's and your own,
and `field:`, `display_field:` and the lookup columns' `source:` offer the fields of that table.
Calculated fields have the same lists for `source_table:`, `source_field:` and their flow filters.

## Translations

The captions the pages show come from the files in `translations/`, not from the `caption:` in a
definition. Run **GoEasyERP: Update Translations** after you add tables, fields, pages, sections,
actions or menu entries. It creates a folder for each language of the base application and adds
the missing texts to `tables.yaml`, `pages.yaml` and `common.yaml`. It never changes a text that
is there. Texts in other languages than English start in English, marked `# translate`.

With GoEasyERP 0.1.229 or newer it also adds the texts of reports and routines, and each message
your app has in one language only. **Compile** and **F5** then warn under **View > Problems**
about texts that are missing.

## Checked YAML files

While you type, the extension checks your app's YAML files against the base application's own
description of them: **Ctrl+Space** offers the keys and values, and an unknown or misspelled key is
underlined. This covers `application.yaml`, table, page and menu extensions, your own tables and
pages, report layouts, and translations. The descriptions come with the base source that **Download Base**
fetched, so you need GoEasyERP 0.1.195 or newer.

A file with the wrong name for its folder is left out of your app without an error. The extension
warns about it under **View > Problems**: a file in `tables/`, `pages/` or `menus/` must end in
`.extend.yaml`, and a file in `custom/tables/`, `custom/pages/` or `custom/reports/` in `.yaml`.
From GoEasyERP 0.1.236 the file of a new table, page or report layout also starts with its number,
such as `50000-loyalty-tier.yaml`; the extension warns about one that does not.

## launch.json

```json
{
  "version": "0.2.0",
  "configurations": [
    {
      "type": "goeasyerp",
      "request": "launch",
      "name": "Local container",
      "server": "http://localhost:8080",
      "company": "main",
      "user": "ADMIN",
      "startupPageId": 22,
      "openBrowser": true,
      "schemaUpdateMode": "synchronize",
      "debug": false
    }
  ]
}
```

| Setting | Meaning |
|---|---|
| `server` | The address of the development server. |
| `company` | The company to log in to. |
| `user` | The user who publishes. The user needs the SUPER role. |
| `debug` | Whether F5 builds with the debugger and attaches it. Default: `false`. |
| `breakOnError` | With `debug`: also stop where an error is made. Default: `false`. |
| `debugPort` | The port of the server's debugger. Left out: the local container's, else 2345. |
| `startupPageId` | The page the browser opens. |
| `openBrowser` | Whether F5 opens the browser. |
| `schemaUpdateMode` | `synchronize` adds new tables and fields. `recreate` is not available yet. |

Over plain `http` to another computer, the extension asks before it sends the password.

The password is never written to this file. The extension asks for it and keeps it in the secret
storage of VS Code.

**F5 publishes to development servers only.** A production installation takes an app as a
released version, with Install App or Upload App.

## Privacy

- Your app is sent to the server of your launch configuration, and nowhere else.
- Your password goes to that server only. Use `https` for a server on another computer: over
  `http` the password and the app travel unencrypted.
- The extension downloads the base application from GitHub, its container images from the
  registries the base application names, and Go from go.dev. Go may download the modules your app
  and the base application require.
- The extension collects no telemetry. The Go and YAML extensions have their own settings.

## Licence

[MIT](LICENSE)
