// Minimal stand-in for @notesnook/intl so tests don't need a built intl.
export const strings = new Proxy({} as Record<string, () => string>, {
  get: () => () => ""
});
