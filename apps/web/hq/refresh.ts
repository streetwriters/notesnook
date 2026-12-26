const button = document.querySelector<HTMLButtonElement>("#refresh")!;
const link = document.querySelector<HTMLAnchorElement>("#open-app")!;
const status = document.querySelector<HTMLElement>("#status")!;

button.addEventListener("click", async () => {
  button.disabled = true;
  status.textContent = "Verifica dell’aggiornamento in corso…";
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    if ("serviceWorker" in navigator) {
      const check = async () => {
        const registration = await navigator.serviceWorker.getRegistration("/");
        if (registration) await registration.update();
      };
      await Promise.race([
        check(),
        new Promise<void>((resolve) => {
          timeout = setTimeout(resolve, 12000);
        })
      ]);
    }
  } catch {
    // The fresh HQ entry remains available even if the worker check fails.
  } finally {
    if (timeout) clearTimeout(timeout);
  }
  window.location.replace(link.href);
});
