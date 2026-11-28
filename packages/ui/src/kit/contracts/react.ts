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

// React's types, with the DOM-only ones replaced by the kit's. A file shared
// with apps/universal/web that writes `React.KeyboardEvent<HTMLDivElement>` or
// `React.CSSProperties` imports this as its `React` namespace on desktop:
//
//   import type * as React from "@notesnook/ui-kit/contracts/react";
//
// so the code below the imports stays as apps/universal/web has it. Type-only: there is
// nothing here at runtime.

import type {
  UIChangeEvent,
  UIClipboardEvent,
  UIDragEvent,
  UIFocusEvent,
  UIFormEvent,
  UIKeyboardEvent,
  UIMouseEvent,
  UISyntheticEvent,
  UIWheelEvent
} from "./events";
import type { UIElement } from "./elements";
import type { StyleProp } from "./style";

import type * as R from "react";

// With this module as a file's `React`, its JSX is still checked by React's.
export type { JSX } from "react";

export type ReactNode = R.ReactNode;
export type ReactElement = R.ReactElement;
export type Ref<T> = R.Ref<T>;
export type LegacyRef<T> = R.LegacyRef<T>;
export type RefObject<T> = R.RefObject<T>;
export type MutableRefObject<T> = R.MutableRefObject<T>;
export type ForwardedRef<T> = R.ForwardedRef<T>;
export type PropsWithChildren<P = unknown> = R.PropsWithChildren<P>;
export type ComponentType<P = object> = R.ComponentType<P>;
export type ComponentProps<
  T extends keyof R.JSX.IntrinsicElements | R.JSXElementConstructor<any>
> = R.ComponentProps<T>;
export type FunctionComponent<P = object> = R.FunctionComponent<P>;
export type FC<P = object> = R.FC<P>;
export type JSXElementConstructor<P> = R.JSXElementConstructor<P>;
export type MemoExoticComponent<T extends ComponentType<any>> =
  R.MemoExoticComponent<T>;
export type Dispatch<A> = R.Dispatch<A>;
export type SetStateAction<S> = R.SetStateAction<S>;
export type Key = R.Key;


export type CSSProperties = StyleProp;
// The element parameter is dropped: apps/universal/web names DOM element types
// (`HTMLDivElement`) that a kit element is not, and the handler gets the
// kit's event whatever it names.
/* eslint-disable @typescript-eslint/no-unused-vars */
export type SyntheticEvent<_T = unknown> = UISyntheticEvent;
export type MouseEvent<_T = unknown, _E = unknown> = UIMouseEvent;
export type KeyboardEvent<_T = unknown> = UIKeyboardEvent;
export type DragEvent<_T = unknown> = UIDragEvent;
export type FocusEvent<_T = unknown> = UIFocusEvent;
export type WheelEvent<_T = unknown> = UIWheelEvent;
export type ClipboardEvent<_T = unknown> = UIClipboardEvent;
export type FormEvent<_T = unknown> = UIFormEvent;
export type ChangeEvent<T = UIChangeEvent["currentTarget"]> =
  UIChangeEvent<T>;
export type MouseEventHandler<_T = unknown> = (event: UIMouseEvent) => void;
export type DragEventHandler<_T = unknown> = (event: UIDragEvent) => void;
