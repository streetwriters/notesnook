export const MOBILE_VIEWPORT_QUERY =
  "(max-width: 480px), (pointer: coarse) and (max-width: 1100px) and (max-height: 500px)";

/** Fit the app to the visible area when browser bars or the keyboard move. */
export function setupMobileViewport() {
  const viewport = window.visualViewport;
  const root = document.getElementById("root");
  if (!viewport || !root || !window.matchMedia) return;

  const mobile = window.matchMedia(MOBILE_VIEWPORT_QUERY);
  let frame = 0;
  let previousHeight = "";
  let previousTop = "";

  function update() {
    frame = 0;
    // visualViewport segue tastiera e barre mobili. Durante lo zoom lasciamo
    // al browser il controllo delle dimensioni per non spostare l'intestazione.
    // Keep native pinch zoom available without resizing the layout to the zoom.
    if (
      !mobile.matches ||
      !viewport ||
      Math.abs(viewport.scale - 1) > 0.01 ||
      viewport.height <= 0
    ) {
      root!.removeAttribute("data-visual-viewport");
      document.documentElement.style.removeProperty("--app-viewport-height");
      document.documentElement.style.removeProperty("--app-viewport-top");
      previousHeight = previousTop = "";
      return;
    }
    const height = Math.round(viewport.height) + "px";
    // Durante il rimbalzo della pagina Safari può riportare un offset negativo.
    const top = Math.max(0, Math.round(viewport.offsetTop)) + "px";
    if (height !== previousHeight) {
      document.documentElement.style.setProperty(
        "--app-viewport-height",
        height
      );
      previousHeight = height;
    }
    if (top !== previousTop) {
      document.documentElement.style.setProperty("--app-viewport-top", top);
      previousTop = top;
    }
    root!.setAttribute("data-visual-viewport", "");
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(update);
  }

  update();
  viewport.addEventListener("resize", schedule, { passive: true });
  viewport.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule, { passive: true });
  window.addEventListener("orientationchange", schedule, { passive: true });
  window.addEventListener("pageshow", schedule, { passive: true });
  document.addEventListener("focusin", schedule, { passive: true });
  document.addEventListener("focusout", schedule, { passive: true });
  if (mobile.addEventListener) mobile.addEventListener("change", schedule);
  else mobile.addListener(schedule);
}
