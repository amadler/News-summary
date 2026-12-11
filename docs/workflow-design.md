# DESIGN.md — Intent & Workflow

This document captures the design decisions, intent, and workflow behind the coding-agent-workflow template.
Created 2026-12-01 during a grilling session between the user and the AI agent.
Last updated: 2026-12-01 (after code review fixes).

---

## 1. The Problem

The user works with AI coding agents (Zoo) on a project (Guitar Neck UI). The workflow involves:

1. Writing plans in /plans/
2. Creating entries in BACKLOG.md
3. Implementing via AI agent on feature branches
4. Code review
5. Merge to master
6. Archiving completed plans
7. Updating CHANGELOG.md

### Pain points identified:

- Agent skips steps — the coding agent often forgets to close BACKLOG items, archive plans, or update CHANGELOG
- No branch enforcement — agents sometimes implement directly on master instead of creating a feature branch
- Plan accumulation — /plans/ directory grows with completed plans, creating a confusing picture
- BACKLOG.md bloat — 1248 lines, hard to navigate
- No systematic grooming — plans go from /plans/ directly to implementation without consistency checks
- Missing skills in AGENTS.md — only 3 skills were listed, so agents didn't know about existing skills
- Batch implementation causes merge conflicts — delegate-backlog-coding ran multiple items in parallel

---

## 2. Design Decisions

### 2.1 Pipeline over ad-hoc
Define a fixed 6-step pipeline in AGENTS.md that agents MUST follow.

### 2.2 Two new skills
plan-grooming (before implementation) and close-backlog-item (after merge). Separate concerns.

### 2.3 Rename delegate-backlog-coding to implement-backlog-item
Single-item-only operation to avoid merge conflicts.

### 2.4 Mandatory feature branch
Pipeline starts with branch check. If on default branch, STOP and create a branch.

### 2.5 Push allowed for feature branches
Agent MAY push feature/fix/hotfix branches. NEVER push default branch.

### 2.6 Maintenance commit on default branch
After merge, close-backlog-item may do a local maintenance commit on the default branch with limited files:
BACKLOG.md, CHANGELOG.md, README.md, PRODUCT_OVERVIEW.md, plans/* removal, archived-plans_*.zip.
No push after maintenance commit. Includes staged review before commit.

### 2.7 Husky pre-commit + pre-push
pre-commit: blocks default branch except maintenance files. Enforces feature/*|fix/*|hotfix/* naming.
pre-push: blocks push to default branch entirely. Enforces feature/*|fix/*|hotfix/* naming.

### 2.8 Archive frequency: 30 days
Max one archive per 30-day period.

### 2.9 CHANGELOG: Unreleased section
New entries go under ## Unreleased. User manually converts to version at release.

### 2.10 Merge: local only, no push
Agent merges locally (git merge --no-ff). User pushes after manual testing.

### 2.11 Template repo for reusability
coding-agent-workflow as standalone template. Copy to any project.

### 2.12 Skills in .roo/skills/ (project-level)
Version-controlled with project. Copy to other projects as needed.

### 2.13 No duplication between AGENTS.md and skills
AGENTS.md = pipeline + invariants. Skills = procedure. Hooks = technical enforcement.

### 2.14 Dynamic DEFAULT_BRANCH detection
All git commands use $DEFAULT_BRANCH detected from remote HEAD, not hardcoded master/main.
Fallback to "master" if detection fails. Works with master, main, develop, trunk, etc.

### 2.15 HINL: Dirty Working Tree
If working tree is not clean at task start: STOP, do not modify files, do not stash, do not reset, report to user.

---

## 3. Complete Workflow

### Step 0: Preflight (ALWAYS)
1. Identify the backlog item (P##) or plan file
2. Determine the default branch: git symbolic-ref refs/remotes/origin/HEAD or fallback "master"
3. Check current branch — if on default branch, STOP and create: git checkout -b feature/PXX-name
4. If branch already exists, use it (resuming work)
5. HINL: if working tree is dirty, STOP and report
6. Load relevant skills

### Step 1: Groom (if plan exists in /plans/)
Skill: plan-grooming
1. Read the plan from /plans/
2. Check if BACKLOG.md entry already exists — do NOT duplicate
3. Check consistency with other plans and ADRs — report conflicts, do not block
4. Create/update BACKLOG.md entry with link to plan
5. Mark plan as ## Groomed: YYYY-MM-DD

### Step 2: Implement
Skill: implement-backlog-item
1. Work exclusively on the feature branch
2. Implement + tests
3. Commit with descriptive message
4. MAY push feature branch

### Step 3: Code Review
Skill: code-review
1. Review changes against project standards and spec
2. Fix any issues found

### Step 4: Merge (HITL)
1. Present summary of changes to the user
2. Wait for user decision: merge (local only, no push) or manual merge
3. Do NOT push default branch

### Step 5: Close (after merge)
Skill: close-backlog-item
1. Verify: npm run build, npm test
2. Mark BACKLOG.md as DONE
3. Archive plan to zip (max 1 per month)
4. Add entry to CHANGELOG.md under ## Unreleased
5. Staged review + local maintenance commit on default branch (no push)

---

## 4. Skills Overview

| Skill | Status | Purpose |
|-------|--------|---------|
| plan-grooming | NEW | Process plans from /plans/ into BACKLOG.md |
| close-backlog-item | NEW | Close completed items: verify, archive, CHANGELOG, maintenance commit |
| implement-backlog-item | RENAMED | Implement a single backlog item (was delegate-backlog-coding) |
| working-with-GIT-repositories | COPIED | Git workflow: branch, commit, merge, push rules |
| updating-backlog | COPIED | Create, update, complete backlog items |
| code-review | COPIED | Review changes against standards and spec |
| audit-project-backlog | MODIFIED | Periodic cleanup (archive: 30 days instead of 7) |

---

## 5. File Structure

coding-agent-workflow/
├── AGENTS.md                    # Pipeline definition + invariants
├── README.md                    # Quick start guide
├── DESIGN.md                    # This file — intent and design decisions
├── .gitignore
├── .husky/
│   ├── pre-commit              # Blocks default branch except maintenance files
│   └── pre-push                # Blocks push to default branch entirely
└── .roo/
    └── skills/
        ├── plan-grooming/SKILL.md
        ├── close-backlog-item/SKILL.md
        ├── implement-backlog-item/SKILL.md
        ├── working-with-GIT-repositories/SKILL.md
        ├── updating-backlog/SKILL.md
        ├── code-review/SKILL.md
        └── audit-project-backlog/SKILL.md

---

## 6. Git Rules Summary

| Action | default branch | feature/* | fix/* | hotfix/* |
|--------|----------------|-----------|-------|----------|
| Implement | NEVER | ALWAYS | ALWAYS | ALWAYS |
| Commit | Maintenance only | Yes | Yes | Yes |
| Push | NEVER | Yes | Yes | Yes |
| Receive feature merge | Yes | N/A | N/A | N/A |

Maintenance commit on default branch: ONLY BACKLOG.md, CHANGELOG.md, README.md, PRODUCT_OVERVIEW.md, plans/*, archived-plans_*.zip.

Default branch is detected dynamically: git symbolic-ref refs/remotes/origin/HEAD (fallback: master).

---

## 7. Hook Behavior

### pre-commit
- On default branch: allows ONLY maintenance files (BACKLOG.md, CHANGELOG.md, README.md, PRODUCT_OVERVIEW.md, plans/*, archived-plans_*.zip)
- On feature/*|fix/*|hotfix/*: allows all files
- On other branches: BLOCKS with exit 1

### pre-push
- Pushing default branch: BLOCKS with exit 1
- Pushing feature/*|fix/*|hotfix/*: allows
- Pushing other branches: BLOCKS with exit 1

Both hooks detect the default branch dynamically.

---

## 8. Known Limitations

- No enforcement beyond skill instructions + git hooks
- No CI/CD integration
- No automatic versioning
- No PR workflow
- Skills are instructions, not executable code
- plans/* in maintenance commit is broad (allows edits, not just deletion)
