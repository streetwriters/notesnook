# Imports that bypass `@notesnook/ui-kit`

apps/universal/web takes its UI building blocks from `@notesnook/ui-kit`
(`packages/ui/src/kit/web`), not from the libraries the kit wraps:

| Library | Use instead |
| --- | --- |
| `@theme-ui/components` | `@notesnook/ui-kit` (`Box`, `Flex`, `Button`, `Text`, …: theme-ui's own components) |
| the primitives of `@notesnook/ui` (`Box`, `Flex`, `Button`, `Text`, `Input`, `Label`, `Link`, `Image`, …) | `@notesnook/ui-kit` |
| `react-virtuoso` | `@notesnook/ui-kit` (`Virtuoso`, `GroupedVirtuoso`, `TableVirtuoso` and their types) |
| `react-modal` | `import { Modal } from "@notesnook/ui-kit"` |

The other exports of `@notesnook/ui` (`MenuPresenter`, `PopupPresenter`,
`ScrollContainer`, `MenuItem` types…) have no kit equivalent on the web and
are still imported from `@notesnook/ui`.

## Files that still import the libraries directly

A file goes here when switching it is too large a change to make on its own;
each entry says why and what it needs.

| File | Imports | Why it stays |
| --- | --- | --- |
| _none_ | | Every file was switched (`node apps/universal/desktop/tools/web-kit-proof/index.mjs switch` plus the `@notesnook/ui` primitives). |

Check: `rg '"(@theme-ui/components|react-virtuoso|react-modal)"' apps/universal/web/src`
prints nothing but the files listed above.
