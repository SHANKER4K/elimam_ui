import { expect, test } from "bun:test";
import { sessionFromPath } from "./chat-history";

const id = "3f2b6c1e-9a4d-4c2e-8b1a-0d9e7f6a5b4c";

test("sessionFromPath: / is a new chat, /<uuid> is that session", () => {
  expect(sessionFromPath("/")).toBeNull();
  expect(sessionFromPath(`/${id}`)).toBe(id);
  expect(sessionFromPath(`/${id}/`)).toBe(id);
  expect(sessionFromPath("/quran")).toBeNull();
  expect(sessionFromPath(`/notes/${id}`)).toBeNull();
});
