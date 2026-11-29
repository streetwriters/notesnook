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

import { useState } from "react";
import { Box, Button, Flex, FormData, Text } from "@notesnook/ui-kit";
import { OtpInput } from "./components/otp-input";

/** Mounts the shared OtpInput alone in a form, for the otp e2e spec. */
export function OtpHarness() {
  const [value, setValue] = useState("");
  const [submitted, setSubmitted] = useState("(none)");
  return (
    <Box
      as="form"
      data-test-id="otp-harness"
      sx={{ flex: 1, flexDirection: "column", bg: "background", p: 3, gap: 2 }}
      onSubmit={(e) => {
        e.preventDefault();
        setSubmitted(
          String(new FormData(e.target as HTMLFormElement).get("code"))
        );
      }}
    >
      <OtpInput value={value} onChange={setValue} />
      <Text data-test-id="otp-value">{`value:${value}`}</Text>
      <Button type="submit" data-test-id="otp-submit">
        <Text>Submit</Text>
      </Button>
      <Text data-test-id="otp-submitted">{`submitted:${submitted}`}</Text>
    </Box>
  );
}
