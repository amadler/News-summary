/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    // ── Rule 1: No circular dependencies ──────────────────────
    {
      name: "no-circular",
      comment: "Circular dependencies are not allowed",
      severity: "error",
      from: {},
      to: { circular: true },
    },

    // ── Rule 2: Domain isolation ──────────────────────────────
    // src/data/ and src/mapping/ must NOT import from adapters
    {
      name: "domain-not-dependent-on-adapters",
      comment:
        "Domain layer (src/data/, src/mapping/) must not import from adapters (fetchers, llm, sheets, storage, jobs)",
      severity: "error",
      from: { path: ["^src/data/", "^src/mapping/"] },
      to: {
        path: [
          "^src/fetchers/",
          "^src/llm/",
          "^src/sheets/",
          "^src/storage/",
          "^src/jobs/",
        ],
      },
    },

    // ── Rule 3: Adapter isolation ─────────────────────────────
    // Adapters must not import each other; only from data/ and config/
    {
      name: "adapters-not-dependent-on-other-adapters",
      comment:
        "Adapters (fetchers, llm, sheets, storage) must not import each other. Only src/data/ and src/config/ are allowed.",
      severity: "error",
      from: {
        path: [
          "^src/fetchers/",
          "^src/llm/",
          "^src/sheets/",
          "^src/storage/",
        ],
      },
      to: {
        path: [
          "^src/fetchers/",
          "^src/llm/",
          "^src/sheets/",
          "^src/storage/",
        ],
      },
    },

    // ── Rule 4: Only src/jobs/ and src/index.ts wire layers ───
    {
      name: "only-jobs-and-index-wire-layers",
      comment:
        "Only src/jobs/ and src/index.ts may import across all layers. Other modules must use specific allowed paths.",
      severity: "error",
      from: {
        pathNot: ["^src/jobs/", "^src/index\\.ts$"],
      },
      to: {
        path: [
          "^src/fetchers/",
          "^src/llm/",
          "^src/sheets/",
          "^src/storage/",
        ],
      },
    },
  ],
  options: {
    // Which files to consider — only src/ for architecture rules
    includeOnly: "^src/",
    // Exclude test files from architecture checks
    exclude: {
      path: ["node_modules", "dist", "data", "tests"],
    },
    // Prefer long paths for better matching
    doNotFollow: {
      path: "node_modules",
    },
    // Follow only .ts files
    extensions: [".ts"],
    // Presymlink the dependency graph
    preserveSymlinks: false,
  },
};