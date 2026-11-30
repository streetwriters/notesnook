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

import { type PropsWithChildren, useEffect } from "react";
import { useErrorBoundary } from "react-error-boundary";

const IGNORED_ERRORS = [
  "Error in input stream",
  "network error",
  "NetworkError when attempting to fetch resource."
];

const EXTENSION_URL_PREFIXES = [
  "chrome-extension://",
  "moz-extension://",
  "safari-extension://",
  "safari-web-extension://"
];

function isFromBrowserExtension(error: unknown): boolean {
  const stack =
    error instanceof Error
      ? error.stack
      : typeof error === "string"
      ? error
      : undefined;
  return (
    !!stack && EXTENSION_URL_PREFIXES.some((prefix) => stack.includes(prefix))
  );
}

// The shared app has no DOM types, so the few globals it reads are typed here.
type ErrorLike = {
  filename?: string;
  message: string;
  lineno?: number;
  colno?: number;
  error?: unknown;
};
type WindowLike = {
  addEventListener(type: string, listener: (event: never) => void): void;
  removeEventListener(type: string, listener: (event: never) => void): void;
};
type ErrorUtilsLike = {
  getGlobalHandler?: () => (error: unknown, isFatal?: boolean) => void;
  setGlobalHandler?: (
    handler: (error: unknown, isFatal?: boolean) => void
  ) => void;
};
type HermesLike = {
  hasPromise?: () => boolean;
  enablePromiseRejectionTracker?: (options: {
    allRejections: boolean;
    onUnhandled: (id: number, error: unknown) => void;
    onHandled: (id: number) => void;
  }) => void;
};
type Scope = {
  window?: WindowLike;
  ErrorUtils?: ErrorUtilsLike;
  HermesInternal?: HermesLike;
};

type Report = (error: unknown) => void;

/** Browsers: window `error` and `unhandledrejection` events. Returns its cleanup. */
function listenOnWindow(win: WindowLike | undefined, report: Report) {
  if (!win?.addEventListener) return () => undefined;

  const handleError = (e: ErrorLike) => {
    if (
      e.filename &&
      EXTENSION_URL_PREFIXES.some((prefix) => e.filename?.startsWith(prefix))
    )
      return;
    const error = new Error(e.message);
    error.stack = `${e.filename}:${e.lineno}:${e.colno}`;
    report(e.error || error);
  };
  const handleUnhandledRejection = (e: { reason: unknown }) => {
    if (
      e.reason instanceof TypeError &&
      IGNORED_ERRORS.includes(e.reason.message)
    )
      return;
    if (isFromBrowserExtension(e.reason)) return;
    report(e.reason);
  };
  win.addEventListener("unhandledrejection", handleUnhandledRejection);
  win.addEventListener("error", handleError);
  return () => {
    win.removeEventListener("unhandledrejection", handleUnhandledRejection);
    win.removeEventListener("error", handleError);
  };
}

/**
 * React Native on Hermes: uncaught errors go to `ErrorUtils`, unhandled
 * promise rejections to Hermes' rejection tracker. Returns its cleanup.
 */
function listenOnHermes(scope: Scope, report: Report) {
  const utils = scope.ErrorUtils;
  const previous = utils?.getGlobalHandler?.();
  utils?.setGlobalHandler?.((error, isFatal) => {
    report(error);
    // React Native's own handler still logs the error
    previous?.(error, isFatal);
  });

  const hermes = scope.HermesInternal;
  if (hermes?.hasPromise?.())
    hermes.enablePromiseRejectionTracker?.({
      allRejections: true,
      onUnhandled: (_id, error) => report(error),
      onHandled: () => undefined
    });

  return () => {
    if (previous) utils?.setGlobalHandler?.(previous);
  };
}

/**
 * Sends uncaught errors and unhandled promise rejections to the error
 * boundary, from whichever of the browser and Hermes the app runs on.
 */
export function GlobalErrorHandler(props: PropsWithChildren) {
  const { showBoundary } = useErrorBoundary();

  useEffect(() => {
    const scope = globalThis as Scope;
    const stopWindow = listenOnWindow(scope.window, showBoundary);
    const stopHermes = listenOnHermes(scope, showBoundary);
    return () => {
      stopWindow();
      stopHermes();
    };
  }, [showBoundary]);

  return <>{props.children}</>;
}
