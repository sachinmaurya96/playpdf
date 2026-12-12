import webVitals from "eslint-config-next/core-web-vitals";
import typescript from "eslint-config-next/typescript";

const config = [
  ...webVitals,
  ...typescript,
  {
    ignores: ["node_modules/**", ".next/**", "out/**", "public/vendor/**", "test-results/**", "playwright-report/**", "lib/vendor-paths.generated.ts", "next-env.d.ts", "qa-artifacts/**/*-html/**", "qa-artifacts/**/audit-traces/**", "qa-artifacts/**/ai-traces/**"],
  },
];

export default config;
