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

import { Flex, Text } from "@theme-ui/components";
import { Button } from "@notesnook/ui";
import { Plus } from "../icons";
import { strings } from "@notesnook/intl";
import { CREATE_BUTTON_MAP } from "../../common";
import { useStore as useSearchStore } from "../../stores/search-store";
import listPaneEmptyHomeView from "../../assets/list-pane-empty-home-view.svg";
import listPaneEmptyFavoriteView from "../../assets/list-pane-empty-favorite-view.svg";
import listPaneEmptyTrashView from "../../assets/list-pane-empty-trash-view.svg";
import listPaneEmptyArchiveView from "../../assets/list-pane-empty-archive-view.svg";
import listPaneEmptyMonographView from "../../assets/list-pane-empty-monograph-view.svg";
import listPaneEmptyReminderView from "../../assets/list-pane-empty-reminder-view.svg";
import listPaneEmptyTagView from "../../assets/list-pane-empty-tag-view.svg";

const getSidebarPlaceholderVariants = () => ({
  notebooks: {
    title: strings.noNotebooksYet(),
    text: strings.notebooksEmptyBody(),
    button: {
      ...CREATE_BUTTON_MAP.notebooks,
      icon: Plus,
      title: strings.createNotebook()
    }
  },
  tags: {
    title: strings.noTagsYet(),
    text: strings.tagsEmptyBody(),
    button: {
      ...CREATE_BUTTON_MAP.tags,
      icon: Plus,
      title: strings.addTag()
    }
  }
});

export function SidebarPlaceholder({
  variant
}: {
  variant: keyof ReturnType<typeof getSidebarPlaceholderVariants>;
}) {
  const { title, text, button } = getSidebarPlaceholderVariants()[variant];

  return (
    <Flex
      sx={{
        flexDirection: "column",
        gap: "spacing6",
        px: "spacing4",
        width: "100%",
        alignItems: "center"
      }}
    >
      <Flex
        sx={{
          flexDirection: "column",
          alignItems: "center",
          gap: "spacing3",
          width: "100%",
          textAlign: "center"
        }}
      >
        <Text
          variant="body"
          sx={{
            fontSize: "heading",
            fontWeight: 500,
            color: "heading",
            lineHeight: 1
          }}
        >
          {title}
        </Text>
        <Text
          variant="body"
          sx={{
            width: "208px",
            fontSize: "body",
            color: "paragraph",
            lineHeight: 1.2
          }}
        >
          {text}
        </Text>
      </Flex>
      <Button
        onClick={button.onClick}
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: "spacing3",
          color: "accent",
          fontSize: "body",
          fontWeight: 500,
          lineHeight: 1,
          width: "fit-content"
        }}
      >
        {<button.icon size={15} color="accent" />}
        {button.title}
      </Button>
    </Flex>
  );
}

const getListPanePlaceholderVariants = (search: {
  query?: string;
  type?: string;
}) =>
  ({
    home: {
      image: listPaneEmptyHomeView,
      title: strings.createYourFirstNote(),
      description: (
        <>
          {strings.createFirstNoteHint[0]()}{" "}
          <Text as="span" sx={{ color: "accent" }}>
            {strings.newNote()}
          </Text>{" "}
          {strings.createFirstNoteHint[1]()}
        </>
      )
    },
    favorite: {
      image: listPaneEmptyFavoriteView,
      title: strings.noFavoritesYet(),
      description: strings.noFavoritesYetDesc()
    },
    trash: {
      image: listPaneEmptyTrashView,
      title: strings.trashIsEmpty(),
      description: strings.trashIsEmptyDesc()
    },
    archive: {
      image: listPaneEmptyArchiveView,
      title: strings.noArchivesYet(),
      description: strings.noArchivesYetDesc()
    },
    monographs: {
      image: listPaneEmptyMonographView,
      title: strings.whatAreMonographs(),
      description: (
        <>
          {strings.monographsEmptyDesc()}{" "}
          <Text
            as="span"
            sx={{ color: "accent", cursor: "pointer" }}
            onClick={() =>
              window.open(
                "https://notesnook.com/help/publish-notes-with-monographs",
                "_blank"
              )
            }
          >
            {strings.learnMore()}
          </Text>
        </>
      )
    },
    reminders: {
      image: listPaneEmptyReminderView,
      title: strings.noRemindersToday(),
      description: strings.noRemindersTodayDesc()
    },
    tag: {
      image: listPaneEmptyTagView,
      title: strings.noNotesInTag(),
      description: strings.noNotesInTagDesc()
    },
    search: {
      image: undefined,
      title: strings.noResultsForSearch(search.query || ""),
      description:
        search.type === "reminders"
          ? "No reminders match your search. Try a different search or create a new reminder."
          : search.type === "trash"
          ? "No items in trash match your search. Try a different search."
          : "No notes match your search. Try a different search or create a new note."
    }
  } as const);

export function ListPanePlaceholder({
  variant
}: {
  variant: keyof ReturnType<typeof getListPanePlaceholderVariants>;
}) {
  const query = useSearchStore((store) => store.query);
  const searchType = useSearchStore((store) => store.searchType);
  const { image, title, description } = getListPanePlaceholderVariants({
    query,
    type: searchType
  })[variant];

  return (
    <Flex
      sx={{
        flexDirection: "column",
        alignItems: "center",
        gap: "spacing7",
        width: "100%"
      }}
    >
      {image ? <img src={image} alt="" /> : null}
      <Flex
        sx={{
          flexDirection: "column",
          alignItems: "center",
          gap: "spacing3",
          textAlign: "center"
        }}
      >
        <Text
          variant="body"
          sx={{
            fontSize: "heading",
            fontWeight: 500,
            color: "heading",
            lineHeight: 1
          }}
        >
          {title}
        </Text>
        <Text
          sx={{
            maxWidth: "250px",
            fontSize: "body",
            color: "paragraph",
            lineHeight: 1.2
          }}
        >
          {description}
        </Text>
      </Flex>
    </Flex>
  );
}
