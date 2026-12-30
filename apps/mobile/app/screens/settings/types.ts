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

import { TextInput } from "react-native";
import { Settings } from "../../stores/use-setting-store";
import { FeatureId } from "@notesnook/common";
import { IconProps } from "../../components/ui/AppIcon";
import { FieldValidator } from "../../components/ui/input/form-input";
import { VariantsWithStaticColors } from "../../../../../packages/theme/dist/types";

export type SettingSection = {
  id: string;
  type?:
    | "screen"
    | "switch"
    | "component"
    | "danger"
    | "input"
    | "input-selector"
    | "dropdown-selector"
    | "group";
  name?: string | ((current?: unknown) => string);
  description?: string | ((current: unknown) => string);
  /** Extra details shown in a dialog from an info icon beside the name. */
  info?: string;
  icon?: string;
  iconFamily?: IconProps["iconFamily"];
  iconSize?: number;
  iconColor?: (colors: VariantsWithStaticColors<true>) => string;
  property?: keyof Settings;
  sections?: SettingSection[];
  component?: string;
  modifer?: (...args: unknown[]) => void;
  getter?: (...args: unknown[]) => unknown;
  useHook?: (...args: unknown[]) => unknown;
  hidden?: (current: unknown) => boolean;
  onChange?: (property: boolean) => void;
  inputProperties?: TextInput["props"];
  options?: any[];
  minInputValue?: number;
  maxInputValue?: number;
  /**
   * Amount to increment/decrement an `input-selector` by when the plus/minus
   * buttons are pressed. Defaults to `1` (e.g. font size). Use a fractional
   * value for point-based inputs like line height (e.g. `0.1`).
   */
  step?: number;
  /**
   * Validators applied to `input` and `input-selector` fields. Invalid values
   * surface an error (styled like `FormInput`) and are not saved.
   */
  validators?: FieldValidator[];
  /** Optional label rendered above an `input` field. */
  inputLabel?: string;
  inputBadgeValue?: string;
  onVerify?: () => Promise<boolean>;
  hideHeader?: boolean;
  disabled?: (current: unknown) => boolean;
  featureId?: FeatureId;
  isModal?: boolean;
};

export type SettingsGroup = {
  name: string;
  sections: SettingSection[];
};

export type RouteParams = {
  SettingsHome: { [name: string]: string };
  SettingsGroup: SettingSection;
};
