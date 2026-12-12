// @ts-check
import eslint from "@eslint/js";
import tseslint from "typescript-eslint";
import sonarjs from "eslint-plugin-sonarjs";

export default tseslint.config(
  // ── Global ignores ────────────────────────────────────────
  { ignores: ["dist/", "node_modules/", "data/", "*.js", "*.cjs", "*.mjs"] },

  // ── Base config: recommended rules ────────────────────────
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  sonarjs.configs.recommended,

  // ── TypeScript-aware rules for src/ ───────────────────────
  {
    files: ["src/**/*.ts"],
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: {
        project: "./tsconfig.json",
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      // ── SOLID / SRP: complexity & size ──────────────────
      complexity: ["error", 8],
      "sonarjs/max-lines-per-function": ["error", { maximum: 50 }],
      "max-params": ["error", 4],

      // ── TypeScript strictness ───────────────────────────
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_" },
      ],
      "@typescript-eslint/consistent-type-imports": [
        "error",
        { prefer: "type-imports" },
      ],

      // ── SonarJS quality rules ───────────────────────────
      "sonarjs/no-duplicate-string": "off", // too noisy for data files
      "sonarjs/cognitive-complexity": ["error", 15],
    },
  },

  // ── Overrides for test files ──────────────────────────────
  {
    files: ["tests/**/*.ts", "**/*.test.ts", "**/*.spec.ts"],
    rules: {
      "sonarjs/max-lines-per-function": "off",
      complexity: "off",
      "sonarjs/cognitive-complexity": "off",
      "sonarjs/no-duplicate-string": "off",
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-unused-vars": "off",
    },
  },

  // ── Overrides for declarative data files ──────────────────
  {
    files: ["src/data/models.ts", "src/data/impact-rules.ts"],
    rules: {
      "sonarjs/max-lines-per-function": "off",
      complexity: "off",
      "sonarjs/cognitive-complexity": "off",
    },
  },
);