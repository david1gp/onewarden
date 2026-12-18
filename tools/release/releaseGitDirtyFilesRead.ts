import { type Result } from "#result"
import { resultCreate } from "../../src/shared/result/resultCreate.js"
import { resultErrorCreate } from "../../src/shared/result/resultErrorCreate.js"

/**
 * Uncommitted changes relevant to a release. `prodctl dirty` ignores docs/,
 * changelogs/, top-level *.md and agent dirs; none of them reach the package.
 * Falls back to the strict raw `git status` when prodctl is missing, too old
 * (exit 1 without output) or fails. Returns "" when clean.
 */
export function releaseGitDirtyFilesRead(gitDirectory: string): Result<string> {
  const op = "releaseGitDirtyFilesRead"
  try {
    const prodctl = Bun.spawnSync([Bun.env.PRODCTL_BIN || "prodctl", "dirty", gitDirectory], {
      stderr: "ignore",
      stdout: "pipe",
    })
    const output = new TextDecoder().decode(prodctl.stdout).trim()
    if (prodctl.exitCode === 0) return resultCreate("")
    if (prodctl.exitCode === 1 && output.length > 0) return resultCreate(output)
  } catch {
    // prodctl is missing: use the strict raw check below.
  }
  try {
    const git = Bun.spawnSync(["git", "-C", gitDirectory, "status", "--porcelain=v1", "--untracked-files=all"], {
      stderr: "pipe",
      stdout: "pipe",
    })
    if (git.exitCode !== 0) return resultErrorCreate(op, "Git status could not be read.")
    return resultCreate(new TextDecoder().decode(git.stdout).trim())
  } catch {
    return resultErrorCreate(op, "Git status could not be read.")
  }
}
