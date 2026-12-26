import { APPO_VERSION } from "../common/appo-version";

function isNewerVersion(candidate: string, current: string) {
  if (!/^\d+\.\d+$/.test(candidate)) return false;
  const [candidateMajor, candidateMinor] = candidate.split(".").map(Number);
  const [currentMajor, currentMinor] = current.split(".").map(Number);
  return (
    candidateMajor > currentMajor ||
    (candidateMajor === currentMajor && candidateMinor > currentMinor)
  );
}

export function startReleaseMonitor() {
  let checking = false;
  let notice: HTMLDivElement | undefined;

  async function check() {
    if (checking || document.visibilityState === "hidden") return;
    checking = true;
    try {
      const response = await fetch("/app-release.json", { cache: "no-store" });
      if (!response.ok) return;
      const { version } = (await response.json()) as { version?: string };
      if (typeof version !== "string" || !isNewerVersion(version, APPO_VERSION))
        return;

      if (notice) notice.remove();
      notice = document.createElement("div");
      notice.setAttribute("role", "status");
      notice.style.cssText =
        "position:fixed;bottom:12px;left:12px;right:12px;max-width:420px;" +
        "z-index:2147483647;padding:12px;border-radius:8px;background:#1f2937;" +
        "color:white;box-shadow:0 2px 12px #0005;font:14px/1.4 system-ui;";
      const message = document.createElement("span");
      message.textContent =
        "È disponibile Appojournal " + version + ". Salva le modifiche prima di ricaricare. ";
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = "Apri aggiornamento";
      button.style.cssText =
        "margin:4px;padding:6px 10px;border:0;border-radius:5px;" +
        "background:#fff;color:#111;cursor:pointer;font:inherit;";
      button.addEventListener("click", () => {
        window.location.assign("/hq?app=1&release=" + encodeURIComponent(version));
      });
      notice.append(message, button);
      document.body.append(notice);
    } catch {
      // The app remains usable when the release endpoint is unreachable.
    } finally {
      checking = false;
    }
  }

  void check();
  window.addEventListener("online", () => void check());
  document.addEventListener("visibilitychange", () => void check());
  window.setInterval(() => void check(), 5 * 60 * 1000);
}
