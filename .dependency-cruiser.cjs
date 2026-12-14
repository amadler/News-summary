const adapters = ["fetchers", "llm", "sheets", "storage"];
const adapterPath = "^src/(fetchers|llm|sheets|storage)/";

module.exports = {
  forbidden: [
    {
      name: "no-circular",
      severity: "error",
      from: {},
      to: { circular: true },
    },
    {
      name: "domain-not-dependent-on-io",
      severity: "error",
      from: { path: "^src/(data|mapping|filters)/" },
      to: { path: "^src/(fetchers|llm|sheets|storage|jobs)/" },
    },
    {
      name: "only-composition-imports-adapters",
      severity: "error",
      from: {
        path: "^src/",
        pathNot:
          "^src/((core|jobs|fetchers|llm|sheets|storage)/|(bootstrap|index)\\.ts$)",
      },
      to: { path: adapterPath },
    },
    ...adapters.map((adapter) => ({
      name: `${adapter}-does-not-depend-on-other-adapters`,
      severity: "error",
      from: { path: `^src/${adapter}/` },
      to: { path: adapterPath, pathNot: `^src/${adapter}/` },
    })),
  ],
  options: {
    includeOnly: "^(src|schemas)/",
    tsConfig: { fileName: "tsconfig.json" },
    tsPreCompilationDeps: true,
  },
};
