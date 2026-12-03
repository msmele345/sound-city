import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = [
  ...nextVitals,
  ...nextTs,
  {
    // The shared warehouse primitives serve public and admin views alike, so
    // they must not reach back into either view layer.
    files: ["src/components/ui/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                "@/components/*",
                "!@/components/ui",
                "!@/components/ui/**",
                "../*",
              ],
              message:
                "Shared UI primitives may only import from src/components/ui and src/lib.",
            },
          ],
        },
      ],
    },
  },
];

export default eslintConfig;
