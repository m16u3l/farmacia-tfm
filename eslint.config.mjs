import nextConfig from "eslint-config-next";

const eslintConfig = [
  { ignores: ["coverage/**", "test-results/**", "playwright-report/**", "blob-report/**"] },
  ...nextConfig,
  {
    // src/core es el núcleo de dominio: solo imports relativos, sin frameworks ni BD.
    files: ["src/core/**"],
    rules: {
      "no-restricted-imports": ["error", {
        patterns: [{
          group: ["next", "next/*", "react", "react/*", "pg", "@mui/*", "moment", "@/*"],
          message: "src/core no puede depender de frameworks, BD ni de otras capas.",
        }],
      }],
    },
  },
];

export default eslintConfig;
