# TODO

## Features

- [ ] Offer your own tables, as well as the base's, after `source_table:` in `custom/pages/`.
- [ ] Offer every field type in the `ge-tableext` snippets.
- [ ] Warn before a password is sent over plain `http`.

## In the base application

- [ ] Accept page names, not only numbers, in `run_page:` and `page_id:`.
- [ ] Split the generated table code into several packages, to make publishing faster. All 272
      tables are one Go package of 20 MB, so a change to one field compiles all of it again.
      Measured with base 0.1.220 on 8 cores: in the container, a build with a table change took
      2m21s, 2m12s of it compiling. The same kind of change compiled in 88s outside the
      container, 54s of that in the table package. How much a split saves is not tested.

## Testing and documentation

- [ ] Test on Windows.
- [ ] Run the checks on Windows and macOS in CI.
- [ ] Update the setup guide on the website to the current version.
