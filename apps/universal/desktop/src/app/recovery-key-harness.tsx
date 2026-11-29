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

import { Flex } from "@notesnook/ui-kit";
import { SaveRecoveryKey } from "./dialogs/recovery-key-dialog";

export const HARNESS_RECOVERY_KEY =
  "AAAA BBBB CCCC DDDD EEEE FFFF GGGG HHHH IIII JJJJ KKKK LLLL";

/** Mounts the shared recovery key panel alone, for the recovery-key e2e spec. */
export function RecoveryKeyHarness() {
  return (
    <Flex
      data-test-id="recovery-key-harness"
      sx={{ flex: 1, flexDirection: "column", bg: "background", p: 3 }}
    >
      <SaveRecoveryKey recoveryKey={HARNESS_RECOVERY_KEY} />
    </Flex>
  );
}
