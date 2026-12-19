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

import { Box, Flex, Text } from "@theme-ui/components";
import { ThemeUIStyleObject } from "@theme-ui/css";
import { strings } from "@notesnook/intl";
import Dialog from "../components/dialog";
import { BaseDialogProps, DialogManager } from "../common/dialog-manager";
import { mdToHtml } from "../utils/md";

const inlineStyle: ThemeUIStyleObject = {
  fontSize: "xs",
  lineHeight: 1.3,
  color: "paragraph",
  overflowWrap: "break-word",
  "strong, em": { fontWeight: 600, fontStyle: "normal" }
};

function Markdown({ text, sx }: { text: string; sx?: ThemeUIStyleObject }) {
  return (
    <Text
      as="div"
      variant="body"
      sx={{ ...inlineStyle, ...sx }}
      dangerouslySetInnerHTML={{ __html: mdToHtml(text) }}
    />
  );
}

function Description({ markdown }: { markdown: string }) {
  const blocks = markdown
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean);
  let afterDivider = false;

  return (
    <Flex sx={{ flexDirection: "column", gap: "spacing4" }}>
      {blocks.map((block, index) => {
        if (/^-{3,}$/.test(block)) {
          afterDivider = true;
          return <Box key={index} sx={{ height: "1px", bg: "border" }} />;
        }

        const lines = block.split("\n");
        if (lines.every((line) => /^[-*]\s+/.test(line))) {
          return (
            <Flex key={index} sx={{ flexDirection: "column", gap: "spacing2" }}>
              {lines.map((line, i) => (
                <Markdown
                  key={i}
                  text={`•  ${line.replace(/^[-*]\s+/, "")}`}
                  sx={{ lineHeight: 1, whiteSpace: "pre-wrap" }}
                />
              ))}
            </Flex>
          );
        }

        if (index === 0)
          return <Markdown key={index} text={block} sx={{ fontSize: "md" }} />;

        if (afterDivider)
          return (
            <Markdown
              key={index}
              text={block}
              sx={{
                color: "paragraph-secondary",
                "strong, em": { fontWeight: "normal", fontStyle: "normal" }
              }}
            />
          );

        return <Markdown key={index} text={block} />;
      })}
    </Flex>
  );
}

type ClearCacheDialogProps = BaseDialogProps<boolean>;
export const ClearCacheDialog = DialogManager.register(
  function ClearCacheDialog({ onClose }: ClearCacheDialogProps) {
    return (
      <Dialog
        testId="clear-cache-dialog"
        isOpen={true}
        width={520}
        title={strings.clearCacheConfirm()}
        onClose={() => onClose(false)}
        negativeButton={{ text: strings.no(), onClick: () => onClose(false) }}
        positiveButton={{ text: strings.yes(), onClick: () => onClose(true) }}
      >
        <Box sx={{ mt: "spacing4", mb: "spacing7" }}>
          <Description markdown={strings.clearCacheConfirmDesc()} />
        </Box>
      </Dialog>
    );
  }
);
