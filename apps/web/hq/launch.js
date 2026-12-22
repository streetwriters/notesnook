// The HQ route serves the current app shell outside the offline navigation cache.
if (location.pathname === "/hq" || location.pathname === "/hq/") {
  history.replaceState(history.state, "", "/");
}
