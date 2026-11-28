// `@notesnook/app` runs on both clients, so it names no DOM global and imports
// neither a UI toolkit (react-native, react-dom, theme-ui…), a native module
// (@react-native-gpui/*) nor a bundler (vite). Those belong to a client's
// target, behind `@notesnook/ui-kit` and `@platform`.
const RESTRICTED_PACKAGES = [
  "react-native",
  "react-native/*",
  "react-native-*",
  "react-native-*/**",
  "@react-native/*",
  "@react-native-*/**",
  "@react-native-gpui/*",
  "react-dom",
  "react-dom/*",
  "theme-ui",
  "@theme-ui/*",
  "@emotion/*",
  "vite",
  "vite/*",
  "vite-*"
];

// Not listed, because both clients have them: `document` (desktop's build
// rewrites a free `document` to the kit's, see
// desktop/tools/babel-plugin-dom-elements.js), and the `HTMLElement` and
// `Blob` types, which both type-checks know and Hermes provides.
const DOM_GLOBALS = [
  "window",
  "navigator",
  "localStorage",
  "sessionStorage",
  "location",
  "self",
  "parent",
  "screen",
  "indexedDB",
  "alert",
  "confirm",
  "prompt",
  "XMLHttpRequest",
  "Element",
  "Node",
  "Event",
  "File",
  "Worker",
  "requestAnimationFrame",
  "getComputedStyle"
];

module.exports = {
  overrides: [
    {
      files: ["src/**/*.{ts,tsx,js,jsx}"],
      rules: {
        "no-restricted-imports": [
          "error",
          {
            patterns: [
              {
                group: RESTRICTED_PACKAGES,
                message:
                  "@notesnook/app imports only @notesnook/ui-kit, @platform, @notesnook/* and platform-free libraries."
              },
              {
                group: [
                  "**/apps/universal/web/**",
                  "**/apps/universal/desktop/**"
                ],
                message: "@notesnook/app must not import from a client."
              }
            ]
          }
        ],
        "no-restricted-globals": [
          "error",
          ...DOM_GLOBALS.map((name) => ({ name, message: "Use @platform." }))
        ]
      }
    },
    { files: ["**/*.d.ts"], rules: { "no-var": "off" } }
  ]
};
