# Quality Pipeline Setup Plan

## Overview

Configure a deterministic code quality and SOLID architecture pipeline for the Morning Radar project using Husky, ESLint, dependency-cruiser, knip, validate-branch-name, lint-staged, and smoke tests.

## Current State

- **Husky v9.1.7** already installed; hooks exist but are minimal
- **No ESLint** config present
- **No dependency-cruiser** config present
- **No knip** config present
- **No validate-branch-name** config present
- **No lint-staged** config present
- **Vitest v3.0.5** already installed and working
- Pipeline runner: `src/core/pipeline-runner.ts` (no `src/jobs/` directory exists)
- No `src/mapping/` directory exists

## Files to Create

| # | File | Purpose |
|---|------|---------|
| 1 | `eslint.config.mjs` | ESLint flat config v9 with SRP rules |
| 2 | `.dependency-cruiser.cjs` | Layer isolation rules (DIP enforcement) |
| 3 | `knip.json` | Dead code detection config |
| 4 | `.validate-branch-namerc.json` | Branch naming convention |
| 5 | `tests/smoke/pipeline.smoke.test.ts` | Integration smoke test |
| 6 | `.husky/pre-commit` (update) | Pre-commit hook chain |
| 7 | `.husky/pre-push` (update) | Pre-push hook chain |

## Files to Modify

| # | File | Change |
|---|------|--------|
| 1 | `package.json` | Add devDependencies + scripts |
| 2 | `.gitignore` | Add knip output, depcruise cache |

## Detailed Steps

### Step 1: Install devDependencies

```bash
npm install --save-dev \
  eslint@^9 \
  @eslint/js@^9 \
  typescript-eslint@^8 \
  eslint-plugin-max-lines-per-function \
  dependency-cruiser@^1 \
  knip@^5 \
  validate-branch-name@^1 \
  lint-staged@^15
```

**Note:** `eslint-plugin-max-lines-per-function` provides the `max-lines-per-function` rule. If unavailable, fall back to `max-depth` + `max-statements` from complexity rules.

### Step 2: ESLint Config (`eslint.config.mjs`)

Flat config v9 targeting `src/**/*.ts` with:
- `complexity: ["error", 8]`
- `max-lines-per-function: ["error", { max: 50, skipBlankLines: true, skipComments: true }]`
- `max-params: ["error", 4]`
- `@typescript-eslint/no-explicit-any: "error"`
- `@typescript-eslint/consistent-type-imports: "error"`
- Overrides for test files (`tests/**/*.ts`, `**/*.test.ts`, `**/*.spec.ts`) and declarative data files (`src/data/models.ts`, `src/data/impact-rules.ts`) disabling `max-lines-per-function` and `complexity`

### Step 3: dependency-cruiser (`.dependency-cruiser.cjs`)

Rules:
1. **No circular dependencies** → `error`
2. **Domain isolation**: `src/data/` and `src/mapping/` cannot import from `src/fetchers/`, `src/llm/`, `src/sheets/`, `src/storage/`, `src/jobs/`
3. **Adapter isolation**: `src/fetchers/`, `src/llm/`, `src/sheets/`, `src/storage/` cannot import each other; only from `src/data/` and `src/config/`
4. **Only `src/jobs/` and `src/index.ts`** can wire all layers together

### Step 4: knip (`knip.json`)

- Entry points from `package.json` scripts
- Test file discovery
- Detect unused files, exports, dependencies

### Step 5: validate-branch-name (`.validate-branch-namerc.json`)

- Pattern: `^(feat|feature|fix|refactor|chore|docs)\/[a-z0-9-]+$`
- Block commits on `main` and `master`

### Step 6: Smoke Test (`tests/smoke/pipeline.smoke.test.ts`)

Integration test that:
1. Creates in-memory SQLite (`:memory:`) with all pipeline tables
2. Creates a mock fetcher returning test `RawNewsItem[]`
3. Creates a mock LLM classifier returning a valid `EventClassification`
4. Disables Google Sheets (passes `null`)
5. Runs `runSchemaPipeline` from `src/core/pipeline-runner.ts`
6. Verifies `radar_signals` table has data
7. Verifies zero errors in `PipelineContext.errors`
8. Verifies no network calls were made

**Note:** Since `src/jobs/morning-radar.job.ts` does not exist, the smoke test targets the existing `runSchemaPipeline` in `src/core/pipeline-runner.ts`.

### Step 7: Scripts in `package.json`

```json
{
  "lint": "eslint src/",
  "arch:check": "depcruise --config .dependency-cruiser.cjs",
  "deadcode": "knip",
  "test:smoke": "vitest run tests/smoke/"
}
```

### Step 8: Husky Hooks

**`.husky/pre-commit`:**
1. `npx validate-branch-name`
2. `npx lint-staged` (runs `eslint` on staged `.ts` files)
3. `npm run deadcode`

**`.husky/pre-push`:**
1. `npm run arch:check`
2. `npm run typecheck`
3. `npm test`
4. `npm run test:smoke`

### Step 9: Refactor Existing Code

After configuring all tools, run each check and fix violations:

- **ESLint**: Fix `no-explicit-any` violations, `complexity` > 8, functions > 50 lines, `max-params` > 4
- **dependency-cruiser**: Fix any circular deps or layer violations
- **knip**: Remove unused files/exports/deps
- **typecheck**: Ensure `tsc --noEmit` passes
- **tests**: Ensure all existing tests pass

## Architecture Diagram

```mermaid
flowchart TD
    subgraph "Pre-commit Hook"
        A[validate-branch-name] --> B[lint-staged: eslint]
        B --> C[knip: deadcode]
    end

    subgraph "Pre-push Hook"
        D[depcruise: arch:check] --> E[tsc --noEmit: typecheck]
        E --> F[vitest: unit tests]
        F --> G[vitest: smoke test]
    end

    subgraph "Layer Architecture depcruise enforces"
        H[src/data/] --> I[src/config/]
        H --> J[src/filters/]
        H --> K[src/usage/]
        L[src/fetchers/] --> H
        L --> I
        M[src/llm/] --> H
        M --> I
        N[src/sheets/] --> H
        N --> I
        O[src/storage/] --> H
        O --> I
        P[src/core/] --> H
        P --> I
        P --> J
        P --> K
        P --> L
        P --> M
        P --> N
        P --> O
        Q[src/index.ts] --> P
    end
```

## Dependency Graph

```mermaid
flowchart LR
    subgraph devDeps
        A[eslint] --> B[@eslint/js]
        A --> C[typescript-eslint]
        A --> D[eslint-plugin-max-lines-per-function]
        E[dependency-cruiser]
        F[knip]
        G[validate-branch-name]
        H[lint-staged]
    end
    I[husky] --> J[.husky/pre-commit]
    I --> K[.husky/pre-push]
    J --> G
    J --> H
    J --> F
    K --> E
    K --> L[tsc]
    K --> M[vitest]
```

## Risk Assessment

| Risk | Impact | Mitigation |
|------|--------|------------|
| `eslint-plugin-max-lines-per-function` may not exist | Medium | Fall back to `max-depth` + `max-statements` or use `sonarjs/max-lines-per-function` |
| Existing code has many `any` violations | High | Refactor iteratively; use `no-explicit-any: warn` initially if `error` is too strict |
| dependency-cruiser may flag false positives | Medium | Add `allow` rules for legitimate cross-layer imports |
| `src/jobs/` doesn't exist for smoke test | Low | Test `src/core/pipeline-runner.ts` instead |
| `src/mapping/` doesn't exist for depcruise rules | Low | Rules are future-proof; no effect until directory is created |
