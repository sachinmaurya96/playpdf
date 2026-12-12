import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import nspell from "nspell";
import { candidates, matchCase, parseFrequencies, rankCandidates, typoCost } from "@/lib/spell-rank";

const dict = nspell({ aff: readFileSync("node_modules/dictionary-en/index.aff", "utf8"), dic: readFileSync("node_modules/dictionary-en/index.dic", "utf8") });
const freq = parseFrequencies(readFileSync("data/spell/en-80k.txt", "utf8"));
const best = (w: string) => rankCandidates(w, candidates(w, freq, dict.suggest(w)).filter((c) => dict.correct(c)), freq)[0];

describe("spelling suggestions (frequency + typo model)", () => {
  it("puts the intended word first for common mistakes", () => {
    const cases: [string, string][] = [
      ["teh", "the"], ["recieve", "receive"], ["becuase", "because"], ["definately", "definitely"], ["wierd", "weird"],
      ["accomodate", "accommodate"], ["untill", "until"], ["goverment", "government"], ["tommorow", "tomorrow"], ["seperate", "separate"],
      ["beleive", "believe"], ["occured", "occurred"], ["wich", "which"], ["writting", "writing"], ["peopel", "people"],
      ["documnet", "document"], ["warrenty", "warranty"], ["excercise", "exercise"], ["thier", "their"], ["knowlege", "knowledge"],
    ];
    const wrong = cases.filter(([bad, good]) => best(bad) !== good).map(([bad, good]) => `${bad}→${best(bad)} (want ${good})`);
    expect(wrong).toEqual([]);
  });
  it("treats neighbouring keys, swaps and doubled letters as cheap mistakes", () => {
    expect(typoCost("thw", "the")).toBeLessThan(typoCost("thz", "the"));
    expect(typoCost("hte", "the")).toBeLessThan(typoCost("tae", "the"));
    expect(typoCost("untill", "until")).toBeLessThan(typoCost("untixl", "until"));
  });
  it("keeps the typed capitalisation", () => {
    expect(matchCase("Teh", "the")).toBe("The");
    expect(matchCase("TEH", "the")).toBe("THE");
    expect(matchCase("teh", "the")).toBe("the");
  });
});
