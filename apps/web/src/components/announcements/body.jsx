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

import {
  Box,
  Flex,
  Image as RebassImage,
  Text as RebassText
} from "@theme-ui/components";
import { Button } from "@notesnook/ui";
import {
  Sync,
  Notebook,
  Tag2,
  Attachment,
  Backup,
  Vault,
  PDF,
  Edit
} from "../icons";
import { store as appStore } from "../../stores/app-store";
import { createBackup } from "../../common";
import { allowedPlatforms } from "../../stores/announcement-store";
import { BuyDialog } from "../../dialogs/buy-dialog/buy-dialog";
import { DialogManager } from "../../common/dialog-manager";

const margins = [0, 2];
const HORIZONTAL_MARGIN = "spacing5";

const features = [
  { icon: Sync, title: "Instant private sync" },
  { icon: Notebook, title: "Unlimited notebooks" },
  { icon: Tag2, title: "Unlimited tags" },
  { icon: Attachment, title: "Encrypted attachments" },
  { icon: Backup, title: "Encrypted backups" },
  { icon: Vault, title: "Secure private vault" },
  { icon: PDF, title: "Export to PDF" },
  { icon: Edit, title: "Rich text editor" }
];

export default function AnnouncementBody({
  components,
  type,
  dismiss,
  dismissButton
}) {
  const items = components.filter((item) =>
    item.platforms.some((platform) => allowedPlatforms.indexOf(platform) > -1)
  );

  if (type === "inline")
    return (
      <InlineBody
        items={items}
        dismiss={dismiss}
        dismissButton={dismissButton}
      />
    );

  return items.map((item) => {
    item.style = item.style || {};

    if (type === "dialog") {
      switch (item.type) {
        case "image":
          return <Image item={item} />;
        case "list":
          return <List item={item} />;
        case "title":
          return <Title item={item} />;
        case "subheading":
          return <Title item={item} fontSize={"heading"} />;
        case "description":
          return <Description item={item} fontSize="heading" />;
        case "callToActions":
          return <CalltoActions item={item} dismissAnnouncement={dismiss} />;
        case "features":
          return <Features item={item} />;
        case "text":
          return (
            <Text
              value={item.value}
              sx={mapStyle(item.style)}
              mx={HORIZONTAL_MARGIN}
            />
          );
        default:
          return null;
      }
    }
    return null;
  });
}

const INLINE_TYPES = ["title", "description", "text", "callToActions"];

function InlineBody({ items, dismiss, dismissButton }) {
  const inlineItems = items.filter((item) => INLINE_TYPES.includes(item.type));

  if (!inlineItems.length)
    return <Flex sx={{ justifyContent: "flex-end" }}>{dismissButton}</Flex>;

  return inlineItems.map((item, index) => {
    const isTitle = item.type === "title";
    const isBelowTitle =
      item.type === "description" && inlineItems[index - 1]?.type === "title";
    return (
      <Flex
        key={index}
        sx={{
          alignItems: "flex-start",
          gap: "spacing3",
          mt: index === 0 ? 0 : isBelowTitle ? "spacing2" : "spacing3"
        }}
      >
        <InlineItem item={item} dismiss={dismiss} />
        {index === 0 && (
          <Flex
            sx={{
              alignItems: "center",
              flexShrink: 0,
              height: isTitle ? "20px" : "16px"
            }}
          >
            {dismissButton}
          </Flex>
        )}
      </Flex>
    );
  });
}

function InlineItem({ item, dismiss }) {
  switch (item.type) {
    case "title":
      return (
        <Text
          value={item.text}
          sx={{
            flex: 1,
            minWidth: 0,
            overflowWrap: "break-word",
            color: "heading",
            fontSize: "heading",
            fontWeight: 600,
            lineHeight: "20px"
          }}
        />
      );
    case "description":
    case "text":
      return (
        <Text
          value={item.type === "text" ? item.value : item.text}
          sx={{
            flex: 1,
            minWidth: 0,
            overflowWrap: "break-word",
            color: "paragraph",
            fontSize: "body",
            textAlign: item.type === "text" ? item.style?.textAlign : "left"
          }}
        />
      );
    case "callToActions":
      return <InlineCalltoActions item={item} dismissAnnouncement={dismiss} />;
    default:
      return null;
  }
}

function Image({ item }) {
  const { src, style } = item;
  return (
    <RebassImage
      src={src}
      maxHeight="150px"
      sx={{
        objectFit: "cover",
        ...mapStyle(style)
      }}
    />
  );
}

function List({ item }) {
  const { items, listType, style } = item;
  return (
    <Flex
      as={listType || "ul"}
      mt={1}
      sx={{ ...mapStyle(style), flexDirection: "column" }}
    >
      {items.map((item) => (
        <ListItem key={item.text} item={item} />
      ))}
    </Flex>
  );
}

function ListItem({ item }) {
  const { text } = item;
  return <Text as="li" value={text} />;
}

function Title({ item, fontSize }) {
  const { text, style } = item;
  return (
    <Text
      value={text.toUpperCase()}
      variant="heading"
      mx={HORIZONTAL_MARGIN}
      sx={{ ...mapStyle(style), fontSize }}
    />
  );
}

function Description({ item, fontSize }) {
  const { text, style } = item;
  return (
    <Text
      value={text}
      variant="body"
      mx={HORIZONTAL_MARGIN}
      sx={{
        ...mapStyle(style),
        fontSize: fontSize,
        fontWeight: "normal",
        color: "paragraph"
      }}
    />
  );
}

function Text({ value, ...restProps }) {
  return (
    <RebassText className="selectable" variant={"body"} {...restProps}>
      {value}
    </RebassText>
  );
}

function CalltoActions({ item, dismissAnnouncement }) {
  const { actions, style } = item;
  return (
    <Flex
      // bg="bgSecondary"
      px={2}
      pb={2}
      sx={{
        ...mapStyle(style),
        alignItems: "center",
        justifyContent: "center",
        gap: 1
      }}
    >
      {actions
        ?.filter((cta) =>
          cta.platforms.some(
            (platform) => allowedPlatforms.indexOf(platform) > -1
          )
        )
        .map((action, index) => (
          <CalltoAction
            key={index}
            action={action}
            index={index}
            variant={index === 0 ? "accent" : "secondary"}
            sx={{
              ":first-of-type": {
                mr: 1
              }
            }}
            dismissAnnouncement={dismissAnnouncement}
          />
        ))}
    </Flex>
  );
}

function InlineCalltoActions({ item, dismissAnnouncement }) {
  const { actions } = item;
  return (
    <Flex sx={{ flex: 1, minWidth: 0, gap: "spacing6" }}>
      {actions
        ?.filter((cta) =>
          cta.platforms.some(
            (platform) => allowedPlatforms.indexOf(platform) > -1
          )
        )
        .map((action, index) => (
          <CalltoAction
            key={action.title}
            action={action}
            variant="new_anchor"
            sx={{
              display: "flex",
              textDecoration: "none",
              color: index === 0 ? "accent" : "paragraph",
              fontWeight: 600
            }}
            dismissAnnouncement={dismissAnnouncement}
          />
        ))}
    </Flex>
  );
}

function CalltoAction({ action, variant, sx, dismissAnnouncement }) {
  return (
    <Button
      variant={variant}
      sx={sx}
      onClick={async () => {
        if (dismissAnnouncement) dismissAnnouncement();
        DialogManager.closeAll();
        switch (action.type) {
          case "link": {
            const url = new URL(action.data);
            const target =
              url.origin === window.location.origin && !IS_DESKTOP_APP
                ? "_self"
                : "_blank";
            window.open(action.data, target, "noopener noreferrer");
            break;
          }
          case "promo": {
            const [coupon, plan] = action.data.split(":");
            await BuyDialog.show({ plan, coupon });
            break;
          }
          case "force-sync": {
            await appStore.sync({ type: "full", force: true });
            break;
          }
          case "backup": {
            await createBackup();
            break;
          }
          default: {
            return;
          }
        }
      }}
    >
      {action.title}
    </Button>
  );
}

export function Features({ item }) {
  const { style } = item;
  return (
    <Box
      sx={{
        display: "grid",
        gridTemplateColumns: "1fr 1fr",
        columnGap: 1,
        rowGap: 1,
        mx: HORIZONTAL_MARGIN,
        ...mapStyle(style)
      }}
    >
      {features.map((feature) => (
        <Flex
          key={feature.title}
          p={1}
          sx={{
            borderRadius: "default",
            border: "1px solid var(--border)"
          }}
        >
          <feature.icon size={16} sx={{ alignSelf: "start" }} />
          <RebassText variant="body" ml={1}>
            {feature.title}
          </RebassText>
        </Flex>
      ))}
    </Box>
  );
}

function mapStyle(style) {
  return {
    mt: margins[style.marginTop],
    mb: margins[style.marginBottom],
    textAlign: style.textAlign
  };
}
