import { useEffect, useRef, useState } from "react";
import { useStore as useAppStore } from "../stores/app-store";

/** The controls disappear while writing and reappear on touch or pointer movement. */
export function FocusModeControls() {
  const [visible, setVisible] = useState(true);
  const controls = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const [fullscreenAvailable] = useState(() => !!document.documentElement.requestFullscreen);

  function reveal() {
    setVisible(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (!controls.current?.contains(document.activeElement)) setVisible(false);
    }, 2500);
  }

  useEffect(() => {
    reveal();
    const pointer = (event: PointerEvent) => {
      if (event.type === "pointerdown" || event.pointerType === "mouse") reveal();
    };
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.isComposing) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      event.preventDefault();
      event.stopPropagation();
      if (useAppStore.getState().isFocusMode) useAppStore.getState().toggleFocusMode();
    };
    window.addEventListener("pointerdown", pointer, true);
    window.addEventListener("pointermove", pointer, true);
    window.addEventListener("keydown", key, true);
    return () => {
      window.removeEventListener("pointerdown", pointer, true);
      window.removeEventListener("pointermove", pointer, true);
      window.removeEventListener("keydown", key, true);
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  return (
    <div
      ref={controls}
      className={"focus-controls" + (visible ? " is-visible" : "")}
      onFocus={reveal}
      onBlur={reveal}
      aria-label="Comandi modalità Focus"
    >
      {fullscreenAvailable && (
        <button type="button" onClick={() => {
          if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
          else void document.documentElement.requestFullscreen().catch(() => undefined);
        }}>
          Schermo intero
        </button>
      )}
      <button type="button" onClick={() => useAppStore.getState().toggleFocusMode()}>
        Esci da Focus <span aria-hidden="true">· Esc</span>
      </button>
    </div>
  );
}
