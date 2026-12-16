import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { publish } from "./publish";

const dirs: string[] = [];
const scratch = () => {
  const dir = mkdtempSync(join(tmpdir(), "publish-test-"));
  dirs.push(dir);
  return dir;
};
const git = (cwd: string, ...args: string[]) =>
  execFileSync("git", args, { cwd, encoding: "utf8" }).trim();

/** A checkout on `feat/x` with one commit, whose origin is a bare repo. */
function checkout() {
  const origin = scratch();
  git(origin, "init", "-q", "--bare");
  const repo = scratch();
  git(repo, "init", "-q", "-b", "feat/x");
  git(repo, "config", "user.name", "Test");
  git(repo, "config", "user.email", "test@example.com");
  git(repo, "remote", "add", "origin", origin);
  writeFileSync(join(repo, "app.ts"), "app\n");
  git(repo, "add", "app.ts");
  git(repo, "commit", "-q", "-m", "app");
  return { origin, repo };
}

function capture(repo: string, name: string, body: string) {
  const file = join(repo, name);
  writeFileSync(file, body);
  return file;
}

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("publish", () => {
  it("pushes the captures to the screenshots branch under the key and leaves the checkout alone", () => {
    const { origin, repo } = checkout();
    const file = capture(repo, "shot.png", "one");

    const commit = publish(repo, "track/01", [{ file, path: "track/01/after/a-375.png" }]);

    expect(git(origin, "rev-parse", "screenshots")).toBe(commit);
    expect(git(origin, "ls-tree", "-r", "--name-only", commit)).toBe("track/01/after/a-375.png");
    expect(git(origin, "show", `${commit}:track/01/after/a-375.png`)).toBe("one");
    expect(git(repo, "branch", "--show-current")).toBe("feat/x");
    expect(git(repo, "status", "--porcelain")).toBe("?? shot.png");
  });

  it("replaces the key's folder and keeps other keys and earlier commits", () => {
    const { origin, repo } = checkout();
    const first = publish(repo, "track/01", [
      { file: capture(repo, "a.png", "a1"), path: "track/01/after/a-375.png" },
      { file: capture(repo, "b.png", "b1"), path: "track/01/after/b-375.png" },
    ]);
    publish(repo, "track/02", [{ file: capture(repo, "c.png", "c"), path: "track/02/after/c-375.png" }]);

    const latest = publish(repo, "track/01", [
      { file: capture(repo, "a.png", "a2"), path: "track/01/after/a-375.png" },
    ]);

    expect(git(origin, "ls-tree", "-r", "--name-only", latest).split("\n")).toEqual([
      "track/01/after/a-375.png",
      "track/02/after/c-375.png",
    ]);
    expect(git(origin, "show", `${latest}:track/01/after/a-375.png`)).toBe("a2");
    expect(git(origin, "show", `${first}:track/01/after/b-375.png`)).toBe("b1");
  });
});
