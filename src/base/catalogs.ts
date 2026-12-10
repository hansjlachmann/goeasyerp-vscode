import { readCatalog, type Entry, type Kind } from "./catalog";

/** The tables and pages of the base source in use, read once for each source and kind. */
export class Catalogs {
  private readonly lists = new Map<string, Promise<Entry[]>>();

  /** @param source Where the base's source is now; undefined until it is downloaded. */
  constructor(private readonly source: () => Promise<string | undefined>) {}

  /** The entries of a kind, with the source folder they are from; undefined without a source. */
  async get(
    kind: Kind,
  ): Promise<{ source: string; entries: Entry[] } | undefined> {
    const source = await this.source();
    if (!source) {
      return undefined;
    }
    const key = `${source}\n${kind}`;
    let list = this.lists.get(key);
    if (!list) {
      list = readCatalog(source, kind).then((entries) => {
        if (entries.length === 0) {
          this.lists.delete(key); // not there yet: look again next time
        }
        return entries;
      });
      this.lists.set(key, list);
    }
    return { source, entries: await list };
  }
}
