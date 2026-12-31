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

import type { Locator, Page } from "@playwright/test";
import { getTestId } from "../utils";
import { generateSync } from "otplib";

type User = {
  email: string;
  password: string;
  key?: string;
  totpSecret: string;
};

export class AuthModel {
  private readonly page: Page;
  private readonly emailInput: Locator;
  private readonly passwordInput: Locator;
  private readonly otpInput: Locator;
  private readonly submitButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.emailInput = page.locator(getTestId("email"));
    this.passwordInput = page.locator(getTestId("password"));
    this.otpInput = page.locator('input[autocomplete="one-time-code"]').first();
    this.submitButton = page.locator(getTestId("submitButton"));
  }

  async goto() {
    await this.page.goto("/login");
    await this.ready();
  }

  async ready() {
    await this.submitButton.waitFor({ state: "visible" });
    return true;
  }

  async login(user: Partial<User>) {
    if (!user.email && !user.password) return;

    if (user.email) await this.emailInput.fill(user.email);
    if (user.password) await this.passwordInput.fill(user.password);
    await this.submitButton.click();

    if (user.totpSecret) {
      await this.otpInput.click();
      const token = generateSync({ secret: user.totpSecret });
      await this.page.keyboard.type(token, { delay: 30 });

      await this.submitButton.click();
    }

    await this.page.locator(getTestId("close-plans")).click();

    await this.page
      .locator(getTestId("sync-status-syncing"))
      .waitFor({ state: "visible" });
  }
}
