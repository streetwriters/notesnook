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

const DOM_GLOBALS = [
  "window",
  "document",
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
  "HTMLElement",
  "Element",
  "Node",
  "Event",
  "File",
  "Blob",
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
