import { expect, test } from "bun:test";
import { matchPages } from "./palette";

const hrefs = (q: string, signedIn = true) => matchPages(q, signedIn).map((p) => p.href);

test("finds Arabic pages without hamza or tashkeel, and by English alias", () => {
  expect(hrefs("القران")).toEqual(["/quran"]);
  expect(hrefs("الْحَدِيث")).toEqual(["/hadith"]);
  expect(hrefs("Quran")).toEqual(["/quran"]);
});

test("hides account pages when signed out", () => {
  expect(hrefs("", false).some((h) => h.startsWith("/settings"))).toBe(false);
  expect(hrefs("account")).toEqual(["/settings/account"]);
});
