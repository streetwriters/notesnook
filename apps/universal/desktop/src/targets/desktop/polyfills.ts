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

import "react-native-url-polyfill/auto";
import "web-streams-polyfill/polyfill";
import { Buffer } from "buffer";
import { installIntersectionObserver } from "@notesnook/ui-kit/desktop/intersection-observer";

if (!globalThis.Buffer) globalThis.Buffer = Buffer;

// DOM globals that files shared with apps/universal/web use.
installIntersectionObserver();
// Hermes has no console timers; apps/universal/web times a few loads with them.
const timers = console as { time?: unknown; timeEnd?: unknown };
timers.time ??= () => undefined;
timers.timeEnd ??= () => undefined;
