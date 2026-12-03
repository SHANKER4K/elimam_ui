import { expect, test } from "bun:test";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { config } from "../proxy";

const guarded = (url: string) => unstable_doesMiddlewareMatch({ config, nextConfig: {}, url });

test("public pages and files are not sent to sign-in", () => {
  for (const url of [
    "/quran", "/quran/2", "/hadith", "/themes", "/about", "/robots.txt", "/sitemap.xml",
    "/favicon.ico", "/apple-touch-icon.png", "/google6ef986ece9757b53.html", "/auth/sign-in",
  ]) {
    expect([url, guarded(url)]).toEqual([url, false]);
  }
});

test("private pages still are", () => {
  for (const url of [
    "/", "/search", "/search?q=x", "/favorites", "/notes", "/settings/account",
    "/3f2b8c1e-9a4d-4e7b-8f21-0c5d6a7b8e90",
  ]) {
    expect([url, guarded(url)]).toEqual([url, true]);
  }
});
