import { zipSync, type Zippable } from "fflate";
import { uniqueNames } from "@/lib/files";

export interface ZipEntry {
  name: string;
  bytes: Uint8Array;
}

/** Flat ZIP with sanitised, unique names. Already-compressed formats are stored. */
export function makeZip(entries: ZipEntry[]): Uint8Array {
  const names = uniqueNames(entries.map((e) => e.name));
  const files: Zippable = {};
  entries.forEach((e, i) => {
    const stored = /\.(jpe?g|png|zip|pdf)$/i.test(names[i]);
    files[names[i]] = [e.bytes, { level: stored ? 0 : 6 }];
  });
  return zipSync(files, { mtime: new Date("2000-01-01T00:00:00Z") });
}
