import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// Rig colors are data in the rig module, not theme tokens. Interface code must
// not import them or the math that turns them into pixels.
const rigColorImports = {
  group: [
    "**/rig/looks",
    "**/rig/color",
    "**/rig/room",
    "**/rig/cues",
    "**/rig/webgl-renderer",
  ],
  message:
    "Rig colors stay in src/components/dashboard/rig. Interface elements use the warehouse tokens.",
};

const eslintConfig = [
  ...nextVitals,
  ...nextTs,
  {
    files: ["src/**"],
    ignores: ["src/components/dashboard/rig/**"],
    rules: {
      "no-restricted-imports": ["error", { patterns: [rigColorImports] }],
    },
  },
  {
    // The shared warehouse primitives serve public and admin views alike, so
    // they must not reach back into either view layer.
    files: ["src/components/ui/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            rigColorImports,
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
