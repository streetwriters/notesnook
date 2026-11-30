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

export { AvatarEditor } from "./avatar-editor";
export { DragGhostHost, PdfViewer, WebView } from "./embeds";
export { default as Modal } from "react-modal";
export * from "./hooks";
export { LayoutRoot, ScrollContainer } from "./layout";
export { Pane, SplitPane } from "./split-pane";
export { TITLE_BAR_HEIGHT, TitleBar } from "./layout";
export { GroupedVirtuoso, TableVirtuoso, Virtuoso } from "./lists";
// The prop types of theme-ui's components are theme-ui's own with the kit's
// props (./primitives); the kit-only components' are the contract's; the
// lists are react-virtuoso's own, so their types are too.
export type {
  AriaAttributes,
  BaseProps,
  ColorPickerProps,
  DataAttributes,
  ElementTag,
  IconProps,
  QRCodeHandle,
  QRCodeProps,
  TextVariantPath,
  ThemeScopeProps
} from "../contracts/primitives";
export type { ModalProps, ModalStyles } from "../contracts/dialog";
export type { ToastAction, ToastType } from "../contracts/overlays";
export type {
  AvatarEditorHandle,
  AvatarEditorProps
} from "../contracts/avatar-editor";
// The event and editor shapes app code names; web passes the DOM's own.
export type * from "../contracts/events";
export type { EditorAttachment, EditorHeading } from "../contracts/editor";
export type * from "../contracts/style";
export type {
  PaneProps,
  ScrollContainerProps,
  SplitPaneHandle,
  SplitPaneProps
} from "../contracts/layout";
// web's sx is theme-ui's, so the restricted form is @notesnook/ui's own
export type { RestrictedSxProp } from "@notesnook/ui";
export type { ThemeUICSSObject, ThemeUIStyleObject } from "@theme-ui/css";
export type { SxProp as SxProps } from "@theme-ui/core";
// web's elements are the DOM's
export type UIInputElement = HTMLInputElement;
export type UIElement = HTMLElement;
export type {
  CalculateViewLocation,
  CalculateViewLocationParams,
  Components,
  ComputeItemKey,
  ContextProp,
  FixedHeaderContent,
  FlatIndexLocationWithAlign,
  FlatScrollIntoViewLocation,
  GroupContent,
  GroupedVirtuosoHandle,
  GroupedVirtuosoProps,
  GroupItemContent,
  IndexLocationWithAlign,
  ItemContent,
  ItemProps,
  LocationOptions,
  ScrollerProps,
  ScrollIntoViewLocation,
  ScrollIntoViewLocationOptions,
  TableComponents,
  TableVirtuosoHandle,
  TableVirtuosoProps,
  TopItemListProps,
  VirtuosoHandle,
  VirtuosoProps
} from "react-virtuoso";
export { Popover, PopoverHost, ResponsivePresenter } from "./popover";
// The menu and popup hosts are the ones apps/universal/web already uses.
export { MenuPresenter, PopupPresenter } from "@notesnook/ui";
export type { MenuItem, MenuButtonItem, PositionOptions } from "@notesnook/ui";
export { useThemeUI } from "@theme-ui/core";
export { alpha } from "@theme-ui/color";
export { keyframes } from "@emotion/react";
export { createButtonVariant } from "@notesnook/theme";
export { showToast, ToastHost } from "./toast";
export {
  Box,
  Button,
  Checkbox,
  ColorPicker,
  Donut,
  Flex,
  FormData,
  Grid,
  Icon,
  Image,
  Input,
  Label,
  Link,
  Progress,
  QRCode,
  Radio,
  Select,
  Slider,
  Switch,
  Text,
  Textarea
} from "./primitives";
export type {
  BoxProps,
  ButtonProps,
  CheckboxProps,
  DonutProps,
  FlexProps,
  GridProps,
  ImageProps,
  InputProps,
  KitProps,
  LabelProps,
  LinkProps,
  ProgressProps,
  RadioProps,
  SelectProps,
  SliderProps,
  SwitchProps,
  TextareaProps,
  TextProps
} from "./primitives";
export { WebThemeProvider, ThemeScope } from "./theme";
export { ThemeBridge, syncThemeEngine } from "./theme-bridge";
export { dataColor } from "../shared/style/data-color";
export { useScrollSync } from "../shared/scroll-sync";
// react-freeze keeps hidden children mounted without drawing them; desktop's
// Freeze is React's Activity behind the same contract.
export { Freeze } from "react-freeze";
export { DomRoot, HTMLElement, ReactDOM } from "./react-dom";

import { createSortableList } from "../shared/sortable-list";
import { Flex } from "./primitives";

// The DOM's pointer events carry the pageX, pageY and buttons the list reads.
export const SortableList = createSortableList(
  Flex as unknown as Parameters<typeof createSortableList>[0]
);
