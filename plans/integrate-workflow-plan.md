# Integrate `coding-agent-workflow` into News Summary

## 1. Gap Analysis

### What we already have (no action needed)

| Element | Status |
|---------|--------|
| `AGENTS.md` | ✅ Already present with the same pipeline rules |
| `BACKLOG.md` | ✅ Already present with correct structure |
| `CHANGELOG.md` | ✅ Already present with correct structure |
| `plans/` directory | ✅ Already present |
| `docs/adr/` directory | ✅ Already present |
| `archived-plans/` | ✅ Already present |

### Global skills already available (no project-level copy needed)

| Skill | Location | Notes |
|-------|----------|-------|
| `audit-project-backlog` | `~/.roo/skills/audit-project-backlog/` | Global — already available |
| `updating-backlog` | `~/.roo/skills/updating-backlog/` | Global — already available |
| `working-with-GIT-repositories` | `~/.roo/skills/working-with-GIT-repositories/` | Global — already available |
| `code-review` | `~/.roo/skills/code-review/` | Global — already available |

### What's missing from the workflow

| Element | Source | Action needed |
|---------|--------|---------------|
| `.husky/pre-commit` | `coding-agent-workflow/.husky/pre-commit` | **Copy + adapt** (remove E2E protection, adapt maintenance files) |
| `.husky/pre-push` | `coding-agent-workflow/.husky/pre-push` | **Copy** (no changes needed) |
| `plan-grooming` skill | `coding-agent-workflow/.roo/skills/plan-grooming/` | **Copy** to `.roo/skills/plan-grooming/` |
| `close-backlog-item` skill | `coding-agent-workflow/.roo/skills/close-backlog-item/` | **Copy** to `.roo/skills/close-backlog-item/` |
| `implement-backlog-item` skill | `coding-agent-workflow/.roo/skills/implement-backlog-item/` | **Copy** to `.roo/skills/implement-backlog-item/` |
| `AGENTS.md` project-specific sections | — | **Fill in** `## Build / Test / Lint`, `## Non-Obvious Project Facts`, `## Code Style` |
| `DESIGN.md` | `coding-agent-workflow/DESIGN.md` | **Copy** for reference (informational only) |

### Adaptations needed

1. **`.husky/pre-commit`** — The source hook has E2E spec protection (`e2e/*.spec.ts`). Our project has no E2E tests, so remove that section. Also, our maintenance files should include `CONTEXT.md` instead of `PRODUCT_OVERVIEW.md`.

2. **`AGENTS.md`** — Fill in the three placeholder sections at the bottom:
   - `## Build / Test / Lint` → `npm run typecheck`, `npm test`, `npm run validate`
   - `## Non-Obvious Project Facts` → reference `CONTEXT.md` for domain language
   - `## Code Style` → TypeScript strict mode, Zod schemas, etc.

3. **`close-backlog-item` skill** — References `PRODUCT_OVERVIEW.md` which we don't have. Change to `CONTEXT.md`.

4. **`plan-grooming` skill** — References `PRODUCT_OVERVIEW.md`. Change to `CONTEXT.md`.

5. **`implement-backlog-item` skill** — References `PRODUCT_OVERVIEW.md`. Change to `CONTEXT.md`.

---

## 2. Sync Strategy Options

### Option A: Direct Copy (simplest, recommended)

Copy the files directly into our project tree. Add a comment header noting the source repo. No automated sync mechanism.

**Pros:**
- Simple, no git complexity
- Files are at their natural paths (`.husky/`, `.roo/skills/`)
- Full control to adapt each file

**Cons:**
- No automatic updates if the source repo changes
- Manual diff needed to pull upstream changes

### Option B: Git Subtree

Add the workflow repo as a git subtree into a subdirectory (e.g., `_workflow/`), then symlink or reference files from there.

```bash
git subtree add --prefix _workflow C:/code/coding-agent-workflow master --squash
```

**Pros:**
- Can pull updates: `git subtree pull --prefix _workflow C:/code/coding-agent-workflow master --squash`
- Source history preserved

**Cons:**
- Husky hooks MUST be at `.husky/` — can't live in `_workflow/`
- Skills MUST be at `.roo/skills/<name>/` — can't live in `_workflow/`
- Windows has no native symlinks for these paths
- Would need a setup script to copy from `_workflow/` → actual paths
- Adds complexity for little benefit

### Option C: Git Submodule

Add the workflow repo as a submodule.

```bash
git submodule add C:/code/coding-agent-workflow _workflow
```

**Pros:**
- Pin to a specific commit of the workflow
- Can update independently

**Cons:**
- Same path problem as subtree (hooks and skills need to be at specific paths)
- Submodules add friction for other developers
- Windows symlink issues

### Option D: Hybrid — Copy + Sync Script

Copy files directly, but add a `scripts/sync-workflow.sh` that can re-copy from the source repo and report differences.

**Pros:**
- Best of both worlds: files at natural paths, with a sync mechanism
- Script can be run manually to check for upstream changes
- No git complexity for daily work

**Cons:**
- Still requires manual review of diffs
- Script is Windows-incompatible (bash)

---

## 3. Recommended Approach

**Option A (Direct Copy) + light documentation** — for the initial integration.

Then, if the workflow repo evolves and we want to track changes, we can add a `scripts/sync-workflow.ts` (cross-platform, in TypeScript) that:
1. Clones/pulls the source repo
2. Copies files to the right paths
3. Reports what changed

But for now, a one-time copy with adaptations is the most practical.

---

## 4. Detailed Todo List

### Phase 1: Copy & adapt hooks

- [ ] Create `.husky/` directory
- [ ] Copy `pre-commit` from source, **remove E2E protection section**, adapt maintenance file list to include `CONTEXT.md` instead of `PRODUCT_OVERVIEW.md`
- [ ] Copy `pre-push` from source (no changes needed)
- [ ] Make both hooks executable (`git update-index --chmod=+x`)
- [ ] Add `husky` to `devDependencies` in `package.json`
- [ ] Run `npx husky init` to set up git hooks path
- [ ] Verify hooks work

### Phase 2: Copy & adapt skills

- [ ] Copy `plan-grooming` skill → `.roo/skills/plan-grooming/`
  - [ ] Adapt references from `PRODUCT_OVERVIEW.md` → `CONTEXT.md`
- [ ] Copy `close-backlog-item` skill → `.roo/skills/close-backlog-item/`
  - [ ] Adapt references from `PRODUCT_OVERVIEW.md` → `CONTEXT.md`
- [ ] Copy `implement-backlog-item` skill → `.roo/skills/implement-backlog-item/`
  - [ ] Adapt references from `PRODUCT_OVERVIEW.md` → `CONTEXT.md`

### Phase 3: Update AGENTS.md

- [ ] Fill in `## Build / Test / Lint` section
- [ ] Fill in `## Non-Obvious Project Facts` section
- [ ] Fill in `## Code Style` section
- [ ] Update skill list to reference project-level skills where they exist

### Phase 4: Documentation & cleanup

- [ ] Copy `DESIGN.md` to `docs/` for reference
- [ ] Update `BACKLOG.md` — add this integration task as DONE
- [ ] Update `CHANGELOG.md` — add entry under Unreleased
- [ ] Commit on a feature branch

---

## 5. Files to NOT copy

| Source file | Reason to skip |
|-------------|----------------|
| `e2e/` directory | Our project has no Playwright E2E tests |
| `README.md` | We have our own README.md |
| `.gitignore` | We have our own (similar but project-specific) |
| `e2e-writing` skill | Not relevant (no Playwright in our project) |
