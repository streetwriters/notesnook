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

// `HTMLElement` and `Blob` are not listed: shared code uses them only as types
// (a value `HTMLElement` is imported from the kit), and a listed global would
// flag those type references too.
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

// `document` is not in DOM_GLOBALS: desktop's build rewrites a free `document`
// to the kit's (desktop/tools/babel-plugin-dom-elements.js), and the kit's
// `document` has only the members below (packages/ui/src/kit/desktop/dom.tsx).
// So shared code may use `document` for those three members and nothing else:
// any other member, a computed access, or `document` passed around as a value
// is an error.
const DOCUMENT_MEMBERS = "getElementById|querySelector|activeElement";
const DOCUMENT_RULES = [
  {
    selector:
      "MemberExpression[object.name='document']:not([computed=false][property.name=/^(" +
      DOCUMENT_MEMBERS +
      ")$/])",
    message:
      "Desktop's document has only getElementById, querySelector and activeElement (packages/ui/src/kit/desktop/dom.tsx). Use @platform or the kit."
  },
  {
    selector:
      "Identifier[name='document']:not(MemberExpression > Identifier.object, MemberExpression > Identifier.property, Property[shorthand=false] > Identifier.key, TSPropertySignature > Identifier.key)",
    message:
      "Use document only as document.getElementById, document.querySelector or document.activeElement (packages/ui/src/kit/desktop/dom.tsx)."
  }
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
        ],
        "no-restricted-syntax": [
          "error",
          ...DOCUMENT_RULES.map(({ selector, message }) => ({
            selector,
            message
          }))
        ]
      }
    },
    { files: ["**/*.d.ts"], rules: { "no-var": "off" } }
  ]
};
