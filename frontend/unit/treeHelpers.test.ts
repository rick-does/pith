import { test } from "node:test";
import assert from "node:assert/strict";
import { isAbsolute } from "../src/treeHelpers.ts";

test("isAbsolute accepts Windows drive, Unix and UNC paths", () => {
  for (const p of [
    "C:\\docs\\a.md",
    "c:/docs/a.md",
    "Z:\\",
    "/home/user/a.md",
    "/",
    "\\\\server\\share\\a.md",
  ]) assert.equal(isAbsolute(p), true, p);
});

test("isAbsolute rejects relative and drive-relative paths", () => {
  for (const p of [
    "a.md",
    "../a.md",
    "./a.md",
    "sub/a.md",
    "sub\\a.md",
    "..\\a.md",
    "C:a.md",
    "\\a.md",
    "",
  ]) assert.equal(isAbsolute(p), false, p);
});
