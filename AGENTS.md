# AGENTS.md

This file defines the **implementation pipeline** and **available skills** for this project.

Agents MUST follow the pipeline when implementing backlog items. Do not skip steps.

Source: [coding-agent-workflow](https://github.com/user/coding-agent-workflow) (adapted for News Summary)


## KRYTYCZNE REGUŁY ARCHITEKTURY
Przed napisaniem lub modyfikacją jakiegokolwiek kodu w `src/` lub `tests/`, ZAWSZE przeczytaj plik `ARCHITECTURE.md`.
Wszystkie wygenerowane zmiany muszą bezwzględnie spełniać limity z `ARCHITECTURE.md` (maks. 50 linii na funkcję, złożoność <= 8, maks. 4 parametry, izolacja warstw, brak `any`, brak martwego kodu), ponieważ są one deterministycznie blokowane przez hooki Husky.

---

## Implementation Pipeline

When asked to implement a backlog item (e.g. "implement P42" or "implement plan from /plans/foo.md"), follow this sequence:

```
Preflight -> [Groom] -> Implement -> Code Review -> Merge (HITL) -> Close
```

### Step 0: Preflight (ALWAYS)
1. Identify the backlog item (P##) or plan file
2. **Determine the default branch**: run `git symbolic-ref refs/remotes/origin/HEAD` or use `master` as fallback
3. **Check current branch** — if on the default branch (master/main), STOP and create a branch: `git checkout -b feature/PXX-short-description`
4. If branch already exists, use it (resuming work)
5. **HINL: Dirty Working Tree** — if the working tree is not clean at task start: STOP, do not modify files, do not stash, do not reset, report to user.
6. Load relevant skills from the list below

### Step 1: Groom (if plan exists in /plans/)
Use skill: **plan-grooming**
- Read the plan from /plans/
- Check if BACKLOG.md entry already exists — do NOT duplicate
- Check consistency with other plans and ADRs — report conflicts, do not block
- Create/update BACKLOG.md entry with link to plan
- Mark plan as ## Groomed: YYYY-MM-DD

### Step 2: Implement
Use skill: **implement-backlog-item**
- Work exclusively on the feature branch
- Implement + tests
- Commit with descriptive message
- You MAY push the feature branch (not the default branch)

### Step 3: Code Review
Use skill: **code-review**
- Review changes against project standards and spec
- Fix any issues found

### Step 4: Merge (HITL — Human In The Loop)
1. Present summary of changes to the user
2. Wait for user decision:
   - User says "merge" → `git checkout $DEFAULT_BRANCH && git merge feature/PXX --no-ff`
   - User says "I'll merge manually" → stop here
3. Do NOT push the default branch

### Step 5: Close (after merge)
Use skill: **close-backlog-item**
- Verify: npm run typecheck, npm test
- Mark BACKLOG.md as DONE
- Archive plan to zip (max 1 per month)
- Add entry to CHANGELOG.md under ## Unreleased
- Perform a local maintenance commit on the default branch (limited files only)
- Do NOT push the default branch

---

## Available Skills

### Core Pipeline Skills (MUST use)
| Skill                      | When to use                                     |
| -------------------------- | ----------------------------------------------- |
| **plan-grooming**          | When a plan in /plans/ needs a BACKLOG.md entry |
| **implement-backlog-item** | When implementing a backlog item                |
| **code-review**            | After implementation, before merge              |
| **close-backlog-item**     | After merge, to close the item properly         |

### Supporting Skills (use when needed)
| Skill                             | When to use                                       |
| --------------------------------- | ------------------------------------------------- |
| **working-with-git-repositories** | All git operations (branch, commit, merge, push)  |
| **updating-backlog**              | Creating or updating BACKLOG.md entries           |
| **audit-project-backlog**         | Periodic cleanup and consistency audit            |
| **create-schema**                 | Creating a new research schema for the pipeline   |
| **e2e-writing**                   | Writing Playwright E2E tests (not currently used) |

---

## Critical Rules

0. **HINL: Dirty Working Tree** — if the working tree is not clean at task start: STOP, do not modify files, do not stash, do not reset, report to user.

1. **ALWAYS work on a feature branch** — never implement on the default branch
2. **You MAY push feature/fix/hotfix branches** — never push the default branch
3. **ALWAYS run typecheck + tests** before marking anything as DONE
4. **Maintenance commit on the default branch** is ONLY allowed via close-backlog-item after merge, and ONLY for: BACKLOG.md, CHANGELOG.md, README.md, CONTEXT.md, plans/* removal, archived-plans_*.zip
5. **ALWAYS present a checklist summary** before attempt_completion
6. **NEVER modify ADRs or plans** outside Architect mode — they are read-only
7. **Keep BACKLOG.md entries concise** — link to plans instead of duplicating

---

## Non-Obvious Project Facts

- **Schema-Agnostic Pipeline**: The core is a generic pipeline framework (`src/core/`). Each research topic is a `SchemaDefinition` in `schemas/`. Run with `npm run morning <schema-name>`.
- **CONTEXT.md** contains the ubiquitous language / domain model. Read it before making design decisions.
- **ADRs** in `docs/adr/` record architecture decisions. Read relevant ones before implementation.
- **Two domains**: (1) Morning Radar — financial news aggregation, (2) Job Scraper — job listing aggregation via HttpFetcherEngine + mappers.
- **SQLite per schema**: Each schema gets its own database in `./data/{schema-name}.db`.
- **Ollama local LLM**: Default LLM is local Ollama (`mistral:latest`). No API costs.
- **Google Sheets output**: Pipeline can write results to Google Sheets tabs (Events, AssetMap, MorningBrief).

---

## Build / Test / Lint

| Command                          | Purpose                                 |
| -------------------------------- | --------------------------------------- |
| `npm run typecheck`              | TypeScript type checking (tsc --noEmit) |
| `npm test`                       | Run all tests (vitest)                  |
| `npm run validate <schema-name>` | Validate a schema definition            |
| `npm run list-schemas`           | List all available schemas              |
| `npm run morning <schema-name>`  | Run the full pipeline for a schema      |
| `npm run build`                  | Compile TypeScript to dist/             |

---

## Code Style

- **Language**: TypeScript (strict mode), ES2022 target, NodeNext module resolution
- **Validation**: Zod schemas for runtime validation of all data structures
- **Immutability**: Prefer `readonly` arrays and `Readonly<T>` where applicable
- **Error handling**: Pipeline continues despite individual step failures. Errors are logged, not silently swallowed.
- **Naming**: camelCase for variables/functions, PascalCase for types/classes, kebab-case for files
- **Testing**: Vitest for unit/integration tests. Tests live in `tests/` mirroring `src/` structure.
- **No E2E tests**: This project has no Playwright or browser-based tests.
