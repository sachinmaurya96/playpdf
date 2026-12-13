// Line breaking for text boxes, shared by the page view and the PDF export so a paragraph
// breaks in the same places on screen and in the downloaded file.

/** A wrapped line: its text, where it starts in the box's text, and whether a line break (or the end) follows. */
export type WrappedLine = { text: string; start: number; end: boolean };

/** Greedy wrapping at spaces to `width`. The very first line can be narrower (`indent`). */
export function wrapLines(text: string, measure: (s: string) => number, width: number, indent = 0): WrappedLine[] {
  const lines: WrappedLine[] = [];
  let pos = 0;
  for (const para of text.split("\n")) {
    let line = "", start = pos;
    for (const part of para.split(/(\s+)/)) {
      if (!part) continue;
      const next = line + part;
      if (line.trim() && part.trim() && measure(next.trimEnd()) > (lines.length ? width : width - indent)) {
        lines.push({ text: line.trimEnd(), start, end: false });
        line = part;
        start = pos;
      } else line = next;
      pos += part.length;
    }
    lines.push({ text: line.trimEnd(), start, end: true });
    pos += 1;
  }
  return lines;
}

/** Extra space after each space character, so a justified line reaches `room`. */
export function justifyGap(line: WrappedLine, lineWidth: number, room: number): number {
  if (line.end) return 0;
  const spaces = line.text.match(/ /g)?.length ?? 0;
  return spaces ? Math.max(0, (room - lineWidth) / spaces) : 0;
}
