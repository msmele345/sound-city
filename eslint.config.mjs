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
  {
    // user-event's default delay waits between every keystroke; on the 2-core
    // Vercel build that pause dominated the admin form tests.
    files: ["**/*.test.ts", "**/*.test.tsx"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "CallExpression[callee.object.name='userEvent'][callee.property.name='setup'][arguments.length=0]",
          message: "Use userEvent.setup({ delay: null }) so typing does not pause between keystrokes.",
        },
      ],
    },
  },
];

export default eslintConfig;
