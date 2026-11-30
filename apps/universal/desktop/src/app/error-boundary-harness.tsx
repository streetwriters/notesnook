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

import { useEffect } from "react";
import { Text } from "@notesnook/ui-kit";
import { ErrorBoundary } from "./components/error-boundary";
import { GlobalErrorHandler } from "./components/error-boundary/global-error-handler";

function Broken(): never {
  throw new Error("file is not a database");
}

/** Fails outside rendering: in a timer, or as a promise nobody handles. */
function Late({ fault }: { fault: "timer" | "rejection" }) {
  useEffect(() => {
    const id = setTimeout(() => {
      if (fault === "timer") throw new Error("file is not a database");
      void Promise.reject(new Error("file is not a database"));
    }, 200);
    return () => clearTimeout(id);
  }, [fault]);
  return <Text>still fine</Text>;
}

/**
 * Mounts the shared error boundary around a component that fails, for the
 * error-boundary e2e specs: while rendering, in a timer, or as an unhandled
 * promise rejection.
 */
export function ErrorBoundaryHarness({
  fault = "render"
}: {
  fault?: "render" | "timer" | "rejection";
}) {
  return (
    <ErrorBoundary>
      <GlobalErrorHandler>
        <Text>never shown</Text>
        {fault === "render" ? <Broken /> : <Late fault={fault} />}
      </GlobalErrorHandler>
    </ErrorBoundary>
  );
}
