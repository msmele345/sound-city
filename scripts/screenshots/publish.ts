import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { screenshotsBranch } from "./plan";

/**
 * Commits the captures onto origin's screenshots branch, replacing the key's
 * folder and keeping every other key, and pushes it. A temporary index leaves
 * the checkout at `repo` and its branch untouched. Returns the commit, so a
 * PR's links never change when the key is published again.
 */
export function publish(repo: string, key: string, files: readonly { file: string; path: string }[]) {
  const git = (args: string[], options: { env?: NodeJS.ProcessEnv; input?: string } = {}) =>
    execFileSync("git", args, { cwd: repo, encoding: "utf8", ...options }).trim();
  const ref = `refs/heads/${screenshotsBranch}`;
  const parent = git(["ls-remote", "origin", ref]).split(/\s/)[0] || null;
  if (parent) git(["fetch", "-q", "origin", ref]);

  const indexDir = mkdtempSync(join(tmpdir(), "sound-city-shots-index-"));
  const env = { ...process.env, GIT_INDEX_FILE: join(indexDir, "index") };
  try {
    if (parent) git(["read-tree", parent], { env });
    git(["rm", "-r", "--cached", "-q", "--ignore-unmatch", "--", key], { env });
    const blobs = git(["hash-object", "-w", "--", ...files.map(({ file }) => file)]).split("\n");
    const entries = files.map(({ path }, i) => `100644 ${blobs[i]}\t${path}\n`).join("");
    git(["update-index", "--index-info"], { env, input: entries });
    const tree = git(["write-tree"], { env });
    const message = `screenshots: ${key} from ${git(["branch", "--show-current"])} at ${git(["rev-parse", "--short", "HEAD"])}`;
    const commit = git(["commit-tree", tree, ...(parent ? ["-p", parent] : []), "-m", message]);
    git(["push", "-q", "origin", `${commit}:${ref}`]);
    return commit;
  } finally {
    rmSync(indexDir, { recursive: true, force: true });
  }
}
