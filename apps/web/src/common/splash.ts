/*
This file is part of the Notesnook project (https://notesnook.com/)

Copyright (C) 2023 Streetwriters (Private) Limited

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU General Public License as published by
the Free Software Foundation, either version 3 of the License, or
(at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
GNU General Public License for more details.

You should have received a copy of the GNU General Public License
along with this program.  If not, see <http://www.gnu.org/licenses/>.
*/

export function setSplashStep(step: "decrypting", text: string) {
  const splash = document.getElementById("splash");
  if (!splash) return;
  if (splash.dataset.step !== step) {
    const fill = splash.querySelector<HTMLElement>(".splash-progress-fill");
    if (fill) {
      fill.style.width = fill.offsetWidth ? `${fill.offsetWidth}px` : "61.54%";
      splash.dataset.step = step;
      void fill.offsetWidth;
      fill.style.width = "90%";
    } else splash.dataset.step = step;
  }
  const textElement = splash.querySelector(".splash-text");
  if (textElement) textElement.textContent = text;
}

export function setSplashVisible(visible: boolean) {
  const splash = document.getElementById("splash");
  if (splash) splash.style.display = visible ? "" : "none";
}

export function removeSplash() {
  document.getElementById("splash")?.remove();
}
