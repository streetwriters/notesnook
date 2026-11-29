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
    logFile: process.env.RN_GPUI_E2E_LOG,
    initialProps: { screen: "otp" },
    env: {
      RN_GPUI_APP_DATA_DIR: mkdtempSync(path.join(tmpdir(), "notesnook-e2e-"))
    }
  });
  await vi.waitFor(
    async () =>
      expect(await app.getByTestId("otp-harness").count()).toBeGreaterThan(0),
    { timeout: 90000, interval: 500 }
  );
});

afterAll(async () => {
  await app.close();
});

const value = () => app.getByTestId("otp-value").textContent();
const box = (i: number) => app.getByTestId(`otp-input-${i}`);

test("typing fills the boxes in order", async () => {
  await box(0).click();
  await box(0).type("123");
  await vi.waitFor(async () => expect(await value()).toBe("value:123"));
});

test("backspace erases the digit and letters are ignored", async () => {
  await app.getByTestId("otp-input-2").press("Backspace");
  await vi.waitFor(async () => expect(await value()).toBe("value:12"));
  await box(2).type("a");
  await vi.waitFor(async () => expect(await value()).toBe("value:12"));
});

test("a pasted code fills every box and the form carries it", async () => {
  await app.setClipboardText("48 15-1623");
  await box(0).click();
  await box(0).press("mod-v");
  await vi.waitFor(async () => expect(await value()).toBe("value:481516"));
  await app.getByTestId("otp-submit").click();
  await vi.waitFor(async () =>
    expect(await app.getByTestId("otp-submitted").textContent()).toBe(
      "submitted:481516"
    )
  );
});

test("the focused box draws its accent ring", async () => {
  await box(3).click();
  const focused = await box(3).screenshot();
  await box(5).click();
  const moved = await box(3).screenshot();
  expect(focused.equals(moved)).toBe(false);
});
