import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, expect, test, vi } from "vitest";
import { type DesktopApp } from "@react-native-gpui/testing";
import { launchApp } from "./launch";

let app: DesktopApp | undefined;

afterEach(async () => {
  await app?.close();
  app = undefined;
});

async function failsOutsideRender(screen: string) {
  const started = await launchApp({
    disableAnimations: true,
    timeout: 180000,
    initialProps: { screen },
    env: {
      RN_GPUI_APP_DATA_DIR: mkdtempSync(path.join(tmpdir(), "notesnook-e2e-"))
    }
  });
  app = started;
  started.allowErrors(/file is not a database/);
  await vi.waitFor(
    async () =>
      expect(
        await started.getByText("Something went wrong").count()
      ).toBeGreaterThan(0),
    { timeout: 90000, interval: 500 }
  );
  expect(await started.getByText("Never shown").count()).toBe(0);
}

test("an error thrown in a timer shows the error screen", async () => {
  await failsOutsideRender("global-error");
});

test("an unhandled promise rejection shows the error screen", async () => {
  await failsOutsideRender("global-rejection");
});
