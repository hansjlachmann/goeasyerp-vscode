# Writing an app with snippets and completion

This guide shows how to write the files of a GoEasyERP extension app with the help of the
extension: the snippets that write a whole file, the lists that appear while you type, and the
checks that mark a mistake. It assumes you have a container running and an app open (see the
[README](../README.md)), and that you have run **GoEasyERP: Download Base** once. The lists need
the base application's source it fetches.

## Snippets

A snippet writes the start of a file for you, with your app's prefix and the next free numbers
filled in.

1. Create a file in the right folder of your app (the table below says which).
2. Type the start of the snippet's name, for example `ge-tableext`, and press **Ctrl+Space**.
3. Choose the snippet with **Enter**. The text appears, with the first placeholder selected.
4. Type to replace the selected placeholder, and press **Tab** to go to the next one. **Shift+Tab**
   goes back. **Esc** leaves the placeholders, and you can edit the text freely.

A snippet is only offered in the folder it belongs to, because it is only useful there. If you
type `ge-table` in `tables/`, it is not offered; it belongs in `custom/tables/`.

| Snippet | Folder | Writes | Placeholders, in the order of **Tab** |
|---|---|---|---|
| `ge-table` | `custom/tables/` | A table of your own, with a code, a description and a key | name, caption |
| `ge-list` | `custom/pages/` | A list page | name, table, first column, second column |
| `ge-card` | `custom/pages/` | A card page | name, table, first field, second field |
| `ge-tableext` | `tables/` | A field of any type on a base table (a text or code field also needs `length:`, an option `options:`) | table, name, type, caption |
| `ge-tableext-text` | `tables/` | A text or code field on a base table | table, name, type, length, caption |
| `ge-pageext` | `pages/` | A field after another, a new section, and a button in a menu button | page, field, after, section, field, button, menu button, page number to run |
| `ge-pagefield` | `pages/` | One field in a section of a base card page | page, section, field, after |
| `ge-reportlayout` | `custom/reports/` | The layout of a printed report | number, name, data item, the three columns' fields |
| `ge-menu` | `menus/` | An entry of the main menu | menu file, sub-menu, after, name, page number |
| `ge-texts` | `translations/<language>/` | The captions of a table and its fields | table, caption, field captions |
| `ge-tablelogic-<Table>` | Go files | The triggers of one table: its type, `OnValidate_` for a field you choose (your app's fields first), `OnInsert` and `OnModify`. It also adds the line to `Register` and the import. Offered for every table your app may add logic to and has none for yet, once you have compiled against the base | field |
| `ge-import` | Go files, below the `package` line | An import of a package of the base, with the name apps give it (`gtables` for the records, `fcodeunits` for a button's result …) | package |
| `ge-register` | Go files | The `Register` function | none |
| `ge-tablelogic` | Go files | The triggers of a table | table, name, field |
| `ge-function` | Go files | A function that a page's button runs | table, name, function |
| `ge-subscribe` | Go files | Logic that runs after a sales document is posted | function name |
| `ge-report` | Go files | The code of a printed report | function, type, name, table, key field, calculated field |
| `ge-routine` | Go files | A routine that goes through a table's records | function, name, function that runs, table |
| `ge-pagetriggers` | Go files | The triggers of a page: when it opens, for a new record, and for each record shown | name, page number, table |

`ge-routine` needs a base of 0.1.232 or newer; `ge-report`, `ge-reportlayout` and
`ge-pagetriggers` need 0.1.233. With an older base they are not offered.

The table or page that an extension extends is written by name (`extends_table: Customer`,
`extends: Customer Card`) when the downloaded base is 0.1.219 or newer, and by number before that.
Set `min_version` in `application.yaml` to 0.1.219 or newer when your app uses names.

The numbers of your own objects and fields are not placeholders. A table or page number is the next free number of your app's
number series, and a field number is the next free number of its field series. **GoEasyERP: Next
Free Object No.** and **Next Free Field No.** insert the same numbers anywhere in a file.

### Example: a text field on the Customer table, shown on the Customer Card

An app with the prefix `lp`. Create `tables/18-customer.extend.yaml`, type `ge-tableext-text`,
press **Ctrl+Space** and **Enter**. You get:

```yaml
extends_table: Customer
fields:
  - name: lp_description
    no: 50000
    type: types.Text
    db_name: lp_description
    length: 100
    caption: Description
```

Press **Tab** to go through the placeholders: the table (`Customer`; type another name, and the list
below helps), the field's name, the type (`types.Text` or `types.Code`), the length and the
caption.

Then create `pages/21-customer-card.extend.yaml`, type `ge-pagefield`, and fill in the section
and the field it goes after:

```yaml
extends: Customer Card
layout:
  sections:
    - name: General
      fields:
        - source: lp_description
          after: name
```

Press **F5**. The browser opens, and the field is on the Customer Card.

### Example: a table of your own with a list page and a menu entry

1. `custom/tables/50000-group.yaml`: `ge-table`.
2. `custom/pages/50000-groups.yaml`: `ge-list`. Its `source_table` is the table's name.
3. `menus/admin.extend.yaml`: `ge-menu`. Its `page_id` is the list page's number.
4. **F5**, then open the menu entry you named.

### Example: a printed report

A printed report is two files with the same number: Go code that reads the records, and a layout
that says what is printed where. This needs GoEasyERP 0.1.233 or newer, also as `min_version` in
`application.yaml`.

1. In a Go file, for example `customerlist.go` with your app's `package` line: `ge-report`. It
   writes the number, such as `50000`, and the function `registerCustomerList`.
2. Call that function in `Register`.
3. `custom/reports/50000-customer-list.yaml`: `ge-reportlayout`. The file's name must start with
   the report's number, and the snippet takes the number from it.
4. In `menus/admin.extend.yaml`, an entry that prints it:

   ```yaml
   extends: admin.yaml
   items:
     - in: [Sales, Reports]
       name: Customer List
       run_object: "report:50000"
   ```

5. Run **GoEasyERP: Update Translations**. The layout's `text: TITLE` is the key `TITLE` in
   `translations/<language>/reports.yaml`.
6. **F5**, then open the menu entry.

A routine (`ge-routine`) is run the same way, with `run_object: "codeunit:<number>"`. Its caption
is in `codeunits.yaml`.

## Lists while you type

Where a file refers to something of the base application, the extension offers a list of what
exists. Type a part of a name, or press **Ctrl+Space**, and choose with **Enter**. The list is
filtered as you type, and the number of a table or page counts too: `18` finds the Customer. In
`menus/`, `page_id:` still takes a number, and so does `run_page:` on an action.

| In this file | After this key | The list holds | Writes |
|---|---|---|---|
| `tables/` | `extends_table:` | The tables of the base | The table's name, or its number for a base before 0.1.219 |
| `pages/` | `extends:` | The pages of the base | The page's name, or its number for a base before 0.1.219 and for a name that two pages share |
| `menus/` | `page_id:` | The pages of the base | The page's number |
| `custom/pages/` | `source_table:` | The tables of the base | The table's name |
| a page of your app | `source:` | The fields of the page's table, the base's and those your app added | The field's name |
| a page of your app | `after:` or `before:` on a field | The fields the page already has in that section, or in a list's columns | The field's name |
| a page of your app | `after:` or `before:` on a section | The page's sections | The section's name |
| a page of your app | `after:` or `before:` on an action | The page's actions, or those inside a menu button when the action has `in:` | The action's name |
| a page of your app | `in:` on an action | The page's menu buttons | The button's name |

"A page of your app" is a file in `pages/` that extends a base page, or a page of your own in
`custom/pages/`. For a page of your own, the lists hold what you have written in the file and the
fields of its `source_table`.

In a table file (`tables/*.extend.yaml` and `custom/tables/`), a table relation and a calculated
field have lists too:

| After this key | The list holds |
|---|---|
| `table:` under `table_relation:`, and `source_table:` | The base's tables and your own |
| `field:`, `display_field:`, and `source:` under `lookup_columns:` | The fields of the relation's table |
| `source_field:`, and `field:` under `flow_filters:` | The fields of the calculated field's `source_table` |

Choose the table first: the field lists come from it. They include the fields your app added to
a base table.

Hover over a table or page number, such as the `18` after `extends_table:`, to see its name.

The lists come from the base application's source in your app's `.goeasyerp/` folder, for the
version your app uses, so they work without a connection. They are empty until **Download Base**
has run once.

## Translations

A page shows the text from `translations/<language>/`, not the `caption:` of the definition.
Without one it shows the key, such as `tables.customer.fields.lp_points`.

**GoEasyERP: Update Translations** writes them for you:

1. It reads the app's tables, table extensions, pages, page extensions and menu entries.
2. It creates `translations/en-US/`, `nb-NO/` and `da-DK/` (the languages of the base).
3. It adds each missing text, starting with the `caption:`, or else the name, to `tables.yaml`,
   `pages.yaml` or `common.yaml`. Texts the base application already has are left out.
4. With a base of 0.1.229 or newer, the base then checks the result, and the command adds what is
   still missing: the texts of reports (`reports.yaml`) and routines (`codeunits.yaml`), and each
   message (`messages.yaml`) that your app has in one language but not in another.

Run it again whenever you add something. Your texts and comments stay as they are. Search the
folder for `# translate` to find what is still English. Then press **F5**. If you rename a field,
the old text stays in the file, and **GoEasyERP: Show Output** lists the texts nothing uses.

**Compile** and **F5** make the same check, and warn under **View > Problems** when texts are
missing. The app is published all the same.

## Checks while you write

The extension checks your YAML files against the base application's own description of them. It
covers `application.yaml`, the files in `tables/`, `pages/` and `menus/` that end in
`.extend.yaml`, the tables, pages and report layouts in `custom/`, and the
translations.

- **Ctrl+Space** inside a file offers the keys that are allowed at that place and the values a key
  can have.
- A key that does not exist, or a value of the wrong kind, is underlined. Hover over it to read
  what is wrong, and see **View > Problems** for all of them.

This needs a base of version 0.1.195 or newer, because the descriptions come with the base's
source.

The build leaves out a file with the wrong name for its folder, without an error. The extension
marks such a file in **View > Problems**: a file in `tables/`, `pages/` or `menus/` must end in
`.extend.yaml`, and a file directly in `custom/tables/`, `custom/pages/` or `custom/reports/` in
`.yaml`. From GoEasyERP 0.1.236 the build also refuses a new table, page or report layout whose file
does not start with its number, such as `50000-loyalty-tier.yaml`; the extension warns about it.

## What the audit refuses

**Compile** and **F5** run the base's own audit of your app, the one its build runs. From
GoEasyERP 0.1.238 it also checks, with Go's type information, which names of the base your code
uses: only those the base lists for apps. A refusal shows in the Problems panel as `REFUSED`, with
a rule such as `[api]` and the name. The base's
[EXTENSIONS.md](https://github.com/hansjlachmann/goeasyerp/blob/main/EXTENSIONS.md) lists what an
app may use. When your app needs a name that is not listed, ask for it: the list grows with the
base's releases.

## If something does not appear

| What you see | What to check |
|---|---|
| No GoEasyERP commands in the Command Palette | VS Code may show **Restricted Mode**. The extension does not run in a folder that is not trusted: choose **Manage** in the banner and trust the folder. |
| A snippet is not offered | Is the file in the folder of the snippet (see the table)? Does a file in `tables/`, `pages/` or `menus/` end in `.extend.yaml`? The snippets for reports, routines and page triggers need a newer base: run **Upgrade Local Container** and **Download Base**. |
| A list is empty, or not offered | Run **GoEasyERP: Download Base**. Is the cursor after the key, on the same line? |
| No underlines, no keys offered | The base must be 0.1.195 or newer. Run **Download Base**, then reopen the file. |
| "The app requires base …, but … runs …" | The server in `launch.json` is older than your app needs. Change `server`, or run **Upgrade Local Container**. |
| **F5** takes several minutes | The server compiles itself with your app. The notification shows the step and the time. Make several table changes before you publish. |
| `REFUSED [api]` in the Problems panel | Your code uses a name of the base that apps may not use. See "What the audit refuses". |
| A page shows `tables.….fields.…` as a label | Run **Update Translations**, then publish. |
| Nothing at all | Open **GoEasyERP: Show Output**, and report what it says at the [issue tracker](https://github.com/hansjlachmann/goeasyerp-vscode/issues). |
