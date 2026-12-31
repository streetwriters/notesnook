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

import { Box, Flex } from "@theme-ui/components";
import { Close } from "../icons";
import AnnouncementBody from "./body";
import { useStore as useAnnouncementStore } from "../../stores/announcement-store";
import { strings } from "@notesnook/intl";

function Announcements() {
  const announcements = useAnnouncementStore(
    (store) => store.inlineAnnouncements
  );
  const dismiss = useAnnouncementStore((store) => store.dismiss);
  const announcement = announcements[0];

  if (!announcement) return null;
  return (
    <Box sx={{ px: "spacing3", pt: "spacing3" }}>
      <Flex
        sx={{
          flexDirection: "column",
          p: "spacing5",
          bg: "background-secondary",
          borderRadius: "radius2"
        }}
      >
        <AnnouncementBody
          components={announcement.body}
          type="inline"
          dismissButton={
            <Close
              size={15}
              color="icon"
              sx={{ cursor: "pointer" }}
              title={strings.dismissAnnouncement()}
              onClick={() => {
                dismiss(announcement.id);
              }}
            />
          }
        />
      </Flex>
    </Box>
  );
}

export default Announcements;
