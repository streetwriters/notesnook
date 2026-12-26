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

import { BrowserWindow, session } from "electron";
import path from "path";
import { config } from "./config";

/**
 * The app's https interception (see protocol.ts) strips headers Paddle's
 * checkout relies on so the checkout is rendered in a <webview> with its own
 * session where nothing is intercepted. Paddle only emits checkout events
 * from inside an iframe whose parent matches the app's origin, so the
 * <webview> loads an inline page (with the app's origin) that iframes the
 * checkout.
 */
const CHECKOUT_PARTITION = "checkout";
const PADDLE_ORIGINS = [
  "https://buy.paddle.com",
  "https://sandbox-buy.paddle.com"
];

function isPaddleURL(url: string) {
  try {
    return PADDLE_ORIGINS.includes(new URL(url).origin);
  } catch {
    return false;
  }
}

function getCheckoutPage(checkoutURL: string) {
  const src = checkoutURL.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
  return `data:text/html;charset=utf-8,${encodeURIComponent(
    `<!doctype html><html><body style="margin:0;background:transparent"><iframe src="${src}" allow="payment" style="border:0;width:100%;height:100vh;display:block"></iframe></body></html>`
  )}`;
}

export function setupCheckout(window: BrowserWindow) {
  const checkoutSession = session.fromPartition(CHECKOUT_PARTITION);
  checkoutSession.setProxy({ proxyRules: config.proxyRules });
  checkoutSession.webRequest.onBeforeRequest((details, callback) =>
    callback({
      cancel:
        details.resourceType === "mainFrame" &&
        details.webContents?.getType() === "webview" &&
        !details.url.startsWith("data:")
    })
  );

  let checkoutURL: string | undefined;
  window.webContents.on(
    "will-attach-webview",
    (event, webPreferences, params) => {
      if (!isPaddleURL(params.src)) {
        event.preventDefault();
        return;
      }
      checkoutURL = params.src;
      params.src = "";
      params.partition = CHECKOUT_PARTITION;
      webPreferences.partition = CHECKOUT_PARTITION;
      webPreferences.preload = path.join(__dirname, "checkout-preload.js");
      webPreferences.nodeIntegration = false;
      webPreferences.nodeIntegrationInSubFrames = false;
      webPreferences.contextIsolation = true;
      webPreferences.sandbox = true;
      webPreferences.webSecurity = true;
    }
  );

  window.webContents.on("did-attach-webview", (_event, contents) => {
    contents.setWindowOpenHandler(() => ({
      action: "allow",
      overrideBrowserWindowOptions: { parent: window, autoHideMenuBar: true }
    }));
    if (!checkoutURL) return;
    contents
      .loadURL(getCheckoutPage(checkoutURL), {
        baseURLForDataURL: `${new URL(window.webContents.getURL()).origin}/`
      })
      .catch(console.error);
    checkoutURL = undefined;
  });
}
