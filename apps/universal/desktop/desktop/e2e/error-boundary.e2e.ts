import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { type DesktopApp } from "@react-native-gpui/testing";
import { launchApp } from "./launch";

let app: DesktopApp;

beforeAll(async () => {
  app = await launchApp({
    disableAnimations: true,
    timeout: 180000,
    initialProps: { screen: "error-boundary" },
    env: {
      RN_GPUI_APP_DATA_DIR: mkdtempSync(path.join(tmpdir(), "notesnook-e2e-"))
    }
  });
  // the harness throws on purpose and the boundary logs it
  app.allowErrors(/file is not a database/);
  await vi.waitFor(
    async () =>
      expect(
        await app.getByText("Something went wrong").count()
      ).toBeGreaterThan(0),
    { timeout: 90000, interval: 500 }
  );
});

afterAll(async () => {
  await app.close();
});

test("a thrown error shows the error screen with its actions", async () => {
  expect(await app.getByText("Never shown").count()).toBe(0);
  // the error text carries its own Copy, so the page has more than one
  for (const text of ["Fix it", "Copy", "Contact support"])
    expect(
      await app.getByText(text, { exact: true }).count(),
      text
    ).toBeGreaterThan(0);
});

test("a known error explains how to fix it", async () => {
  expect(await app.getByText("What went wrong?").count()).toBeGreaterThan(0);
  expect(await app.getByText("How to fix it?").count()).toBeGreaterThan(0);
});
