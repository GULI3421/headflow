import { defineConfig, globalIgnores } from "eslint/config";
import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import nextTypeScript from "eslint-config-next/typescript";

export default defineConfig([
  ...nextCoreWebVitals,
  ...nextTypeScript,
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "server/dist/**",
    "src/App.jsx",
    "src/main.jsx",
  ]),
  {
    files: [
      "app/admin/calculator-estimates-panel.tsx",
      "app/admin/orders-panel.tsx",
      "app/admin/page.tsx",
      "components/header.tsx",
      "components/theme-switcher.tsx",
      "components/use-client-mounted.ts",
    ],
    rules: {
      "react-hooks/set-state-in-effect": "off",
    },
  },
  {
    files: ["app/admin/page.tsx"],
    rules: {
      "react-hooks/immutability": "off",
    },
  },
  {
    files: ["app/admin/page.tsx", "app/cart/page.tsx", "app/product/**/*.tsx", "components/product-grid.tsx"],
    rules: {
      "@next/next/no-img-element": "off",
    },
  },
]);
