# TODO

## Features

- [x] Offer your own tables, as well as the base's, after `source_table:` in `custom/pages/`.
- [x] Offer every field type in the `ge-tableext` snippets.
- [x] Warn before a password is sent over plain `http`.
- [x] Debug the app's Go code from VS Code: breakpoints, stepping and variables.
- [x] Load a copy of production into a local container. Not yet tried from VS Code.
- [ ] Try `breakOnError` against a base release newer than 0.1.227.
- [x] Support printed reports, page triggers and routines of an app, and the base's check for
      missing texts (base 0.1.229 to 0.1.233).
- [x] Follow the base's stricter checks of 0.1.236 to 0.1.247: the type check in Compile,
      numbered file names, Docker Engine 28.
- [ ] Run Tests: run the app's Go tests from VS Code. The base's instructions for coding agents
      name this command already.
- [ ] Code coverage: show in the editor which lines of Go code have been executed, in the app
      and in the base application (from the downloaded base source; generated code from the
      merged copy). Needs the recording in the base application, below.

## In the base application

- [ ] Accept page names, not only numbers, in `run_page:` and `page_id:`.
- [x] Split the generated table code into several packages, to make publishing faster. Done in
      base 0.1.221, one package for each table. Measured on 4 cores, a field added to Customer:
      41.7 s → 18.8 s (peak memory 2.8 → 1.3 GB).
- [ ] Code coverage: record which Go code is executed while a development server runs. Go can
      build a program for this (`go build -cover`); the server has to write the counts out while
      it runs, and offer them to the extension. Cover the base's own packages as well as the
      apps' (`-coverpkg`), and measure what it costs in build time and speed. Not tried.

## Testing and documentation

- [ ] Test on Windows.
- [x] Run the checks on Windows and macOS in CI. Container tests run on Linux only.
- [ ] Update the setup guide on the website: reports, routines, page triggers, missing texts.
