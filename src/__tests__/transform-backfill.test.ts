import { describe, expect, test } from "bun:test";

import {
  computeSurfaceSync,
  type BoardSnapshotUnit,
  type SurfaceSyncAuthority,
  type SurfaceSyncMode,
  type SurfaceSyncResult,
} from "@bounded-systems/surface-sync";

function unit(state: {
  issue: string;
  pr: string;
  remoteBranch: string;
  dir: string;
}): BoardSnapshotUnit {
  return {
    branch: "GH-12",
    ticket: "GH-12",
    status: {
      remote: {
        gh_issue: state.issue,
        beads_issue: "disabled",
        branch: state.remoteBranch,
        pr: state.pr,
        problem: "no",
      },
      local: { branch: "dirty", dir: state.dir, problem: "no" },
    },
    pr: { number: 7 },
    artifacts: { worktree: state.dir === "present", branch: true, pr: true },
    local: { staged: 0, unstaged: 0, untracked: 0, conflicts: 0 },
  };
}

function plan(
  u: BoardSnapshotUnit,
  mode: SurfaceSyncMode,
  authority: SurfaceSyncAuthority,
): SurfaceSyncResult {
  return computeSurfaceSync({
    board: { repo: "owner/repo", units: [u] },
    resolveBufferPath: () => null,
    mode,
    authority,
    scope: "all",
    apply: false,
    mergedOnly: false,
    ticketFilter: undefined,
    parityConfig: {
      features: {
        gh_issue: true,
        beads_issue: false,
        project_item: false,
        merge_state: false,
        ci: false,
      },
    },
    routingConfig: { features: { GH: "gh_issue" } },
  });
}

function types(result: SurfaceSyncResult): string[] {
  return result.actions.map((action) => action.type);
}

describe("computeSurfaceSync — a merged unit is never backfilled", () => {
  test("backfill, authority local, PR completed, remote branch gone, worktree present: nothing planned", () => {
    const result = plan(
      unit({ issue: "completed", pr: "completed", remoteBranch: "missing", dir: "present" }),
      "backfill",
      "local",
    );
    expect(types(result)).toEqual([]);
  });

  test("backfill, authority local, PR completed, remote branch gone, no worktree: nothing planned", () => {
    const result = plan(
      unit({ issue: "completed", pr: "completed", remoteBranch: "missing", dir: "no worktree" }),
      "backfill",
      "local",
    );
    expect(types(result)).toEqual([]);
  });

  test("backfill, authority issue, issue still open after merge, remote branch gone: nothing planned", () => {
    const result = plan(
      unit({ issue: "dirty", pr: "completed", remoteBranch: "missing", dir: "present" }),
      "backfill",
      "issue",
    );
    expect(types(result)).toEqual([]);
  });

  test("full, authority issue, issue still open after merge, no worktree: only the local delete, no create_worktree", () => {
    const result = plan(
      unit({ issue: "dirty", pr: "completed", remoteBranch: "missing", dir: "no worktree" }),
      "full",
      "issue",
    );
    expect(types(result)).toEqual(["delete_local_branch"]);
  });

  test("unchanged: backfill, authority local, PR open, remote branch gone: push_remote_branch still planned", () => {
    const result = plan(
      unit({ issue: "dirty", pr: "dirty", remoteBranch: "missing", dir: "present" }),
      "backfill",
      "local",
    );
    expect(types(result)).toEqual(["push_remote_branch"]);
  });

  test("unchanged: backfill, authority issue, issue open, no PR, remote branch gone: push_remote_branch still planned", () => {
    const result = plan(
      unit({ issue: "dirty", pr: "clean", remoteBranch: "missing", dir: "present" }),
      "backfill",
      "issue",
    );
    expect(types(result)).toEqual(["push_remote_branch"]);
  });
});
