import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { type DesktopApp } from "@react-native-gpui/testing";
import { chooseSection, openSettings, settle, start } from "./dialogs";

let app: DesktopApp;

beforeAll(async () => {
  app = await start();
  await openSettings(app);
  await chooseSection(app, "Appearance");
});

afterAll(async () => {
  await app.close();
});

test("the theme list shows the two built-in themes and its filters", async () => {
  await settle(async () =>
    expect(await app.getByText("Load from file").count()).toBeGreaterThan(0)
  );
  for (const text of ["Notesnook Dark", "Notesnook Light"])
    await settle(async () =>
      expect(await app.getByText(text, { exact: true }).count()).toBeGreaterThan(
        0
      )
    );
  for (const text of ["All", "Dark", "Light"])
    expect(await app.getByText(text, { exact: true }).count(), text).toBeGreaterThan(
      0
    );
});

test("themes from the themes server are listed", async () => {
  await vi.waitFor(
    async () =>
      expect(await app.getByText("Notesnook Pitch Black").count()).toBeGreaterThan(
        0
      ),
    { timeout: 40000, interval: 500 }
  );
});
