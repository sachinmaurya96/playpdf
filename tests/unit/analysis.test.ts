import { describe, expect, it } from "vitest";
import {
  csvCell, dHash, escapeMarkdown, extractKeywords, groupDuplicates, hamming, ibanValid, luhn, mask, scanPrivacy, toJsonExport, toMarkdown,
  type FindingKind, type PageLines,
} from "@/lib/analysis";

const line = (text: string, y: number, height = 10, x = 50) => ({ text, y, height, x });
const page = (n: number, lines: ReturnType<typeof line>[]): PageLines => ({ page: n, width: 600, height: 800, lines });
const ALL = new Set<FindingKind>(["email", "phone", "card", "iban", "us-ssn", "ip", "url", "date"]);

describe("markdown", () => {
  it("detects headings, lists and paragraphs and escapes markup", () => {
    const md = toMarkdown(
      [
        page(1, [
          line("Annual Report", 760, 24),
          line("Overview", 720, 14),
          line("This is the first line of body", 700),
          line("text that continues here.", 688),
          line("A second paragraph with *stars*.", 660),
          line("• First point", 640),
          line("• Second point", 628),
          line("1. Numbered", 616),
        ]),
      ],
      { pageBreaks: false },
    );
    expect(md).toBe(
      "# Annual Report\n\n## Overview\n\nThis is the first line of body text that continues here.\n\nA second paragraph with \\*stars\\*.\n\n- First point\n\n- Second point\n\n1. Numbered\n",
    );
  });
  it("escapes characters that would become markup", () => {
    expect(escapeMarkdown("# not a heading")).toBe("\\# not a heading");
    expect(escapeMarkdown("<script>")).toBe("\\<script\\>");
    expect(escapeMarkdown("1. item")).toBe("1\\. item");
  });
});

describe("keywords", () => {
  it("ranks distinctive terms and phrases with page occurrences", () => {
    const pages = [
      page(1, [line("Solar panels convert sunlight. Solar panels need maintenance.", 700)]),
      page(2, [line("Battery storage complements solar panels at night.", 700)]),
      page(3, [line("Grid connection and battery storage regulations.", 700)]),
    ];
    const k = extractKeywords(pages, 5);
    expect(k[0].term).toBe("solar panels");
    expect(k.find((x) => x.term === "battery storage")?.pages).toEqual([2, 3]);
    expect(k.some((x) => x.term === "the" || x.term === "and")).toBe(false);
  });
  it("handles empty text", () => {
    expect(extractKeywords([page(1, [])])).toEqual([]);
  });
  it("neutralises CSV formula injection", () => {
    expect(csvCell("=SUM(A1)")).toBe("'=SUM(A1)");
    expect(csvCell("a,b")).toBe('"a,b"');
    expect(csvCell("-1")).toBe("'-1");
  });
});

describe("privacy scan", () => {
  it("finds validated patterns and skips look-alikes", () => {
    const f = scanPrivacy(
      [
        page(1, [
          line("Contact jane.doe@example.com or +44 20 7946 0958.", 700),
          line("Card 4111 1111 1111 1111 and fake 4111 1111 1111 1112.", 680),
          line("IBAN GB82 WEST 1234 5698 7654 32, invalid GB00 WEST 1234 5698 7654 32.", 660),
          line("SSN 123-45-6789. Server 192.168.0.1. See https://example.com/x. Born 04/07/1990.", 640),
          line("Invoice 2024 total 1500 units.", 620),
        ]),
      ],
      ALL,
    );
    const kinds = f.map((x) => `${x.kind}:${x.value}`);
    expect(kinds).toContain("email:jane.doe@example.com");
    expect(kinds).toContain("phone:+44 20 7946 0958");
    expect(kinds).toContain("card:4111 1111 1111 1111");
    expect(kinds).not.toContain("card:4111 1111 1111 1112");
    expect(kinds).toContain("iban:GB82 WEST 1234 5698 7654 32");
    expect(kinds.some((k) => k.startsWith("iban:GB00"))).toBe(false);
    expect(kinds).toContain("us-ssn:123-45-6789");
    expect(kinds).toContain("ip:192.168.0.1");
    expect(kinds).toContain("url:https://example.com/x");
    expect(kinds).toContain("date:04/07/1990");
    expect(kinds.some((k) => k.includes("1500"))).toBe(false);
  });
  it("masks values", () => {
    expect(mask("jane@example.com", "email")).toBe("j•••@example.com");
    expect(mask("4111 1111 1111 1111", "card")).toBe("•••• •••• •••• 1111");
  });
  it("validates checksums", () => {
    expect(luhn("4111111111111111")).toBe(true);
    expect(luhn("4111111111111112")).toBe(false);
    expect(ibanValid("DE89 3704 0044 0532 0130 00")).toBe(true);
    expect(ibanValid("DE89 3704 0044 0532 0130 01")).toBe(false);
  });
});

describe("json export", () => {
  it("exports raw lines with rounded coordinates", () => {
    const j = toJsonExport([page(2, [line("Hello", 700.123, 12.345, 50.555)])], 3);
    expect(j.pageCount).toBe(3);
    expect(j.pages[0]).toEqual({ number: 2, width: 600, height: 800, lines: [{ text: "Hello", x: 50.56, y: 700.12, size: 12.35 }] });
  });
});

describe("duplicates", () => {
  const grid = (f: (x: number, y: number) => number) => Array.from({ length: 72 }, (_, i) => f(i % 9, Math.floor(i / 9)));
  it("hashes and compares", () => {
    const a = dHash(grid((x) => x * 20));
    const b = dHash(grid((x) => x * 20 + 1));
    const c = dHash(grid((x, y) => ((x + y) % 2) * 255));
    expect(a).toHaveLength(16);
    expect(hamming(a, b)).toBe(0);
    expect(hamming(a, c)).toBeGreaterThan(10);
  });
  it("groups identical-text pages and visually identical image pages, never different text", () => {
    const h = "0f0f0f0f0f0f0f0f";
    const groups = groupDuplicates([
      { page: 1, hash: h, text: "intro" },
      { page: 2, hash: h, text: "intro" },
      { page: 3, hash: h, text: "different" },
      { page: 4, hash: "ffffffffffffffff", text: "" },
      { page: 5, hash: "fffffffffffffffe", text: "" },
    ]);
    expect(groups).toEqual([
      { pages: [1, 2], match: "identical-text" },
      { pages: [4, 5], match: "visual" },
    ]);
  });
});
