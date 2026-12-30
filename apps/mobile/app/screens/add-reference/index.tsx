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
import { LegendList } from "@legendapp/list";
import { Note, VirtualizedGrouping } from "@notesnook/core";
import { strings } from "@notesnook/intl";
import { useThemeColors } from "@notesnook/theme";
import React, { useEffect, useState } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { db } from "../../common/database";
import { FontSizes } from "../../common/design/font";
import { Radius, Spacing } from "../../common/design/spacing";
import { Header } from "../../components/header";
import Input from "../../components/ui/input";
import { Pressable } from "../../components/ui/pressable";
import Heading from "../../components/ui/typography/heading";
import { useDBItem } from "../../hooks/use-db-item";
import { useNavigationFocus } from "../../hooks/use-navigation-focus";
import Navigation, { NavigationProps } from "../../services/navigation";
import { AppFontSize } from "../../utils/size";
import { editorController } from "../editor/tiptap/utils";
import { resolvedLinkRequests } from "../link-options/resolved-requests";

// paddingVertical LEVEL_2 * 2 + title line height (FontSizes.MD * 1.2) + 1px border
const ROW_HEIGHT = Spacing.LEVEL_2 * 2 + FontSizes.MD * 1.2 + 1;

const NoteReferenceItem = ({
  id,
  items,
  onSelectNote
}: {
  id: number;
  items?: VirtualizedGrouping<Note>;
  onSelectNote: (note: Note) => void;
}) => {
  const { colors } = useThemeColors();
  const [item] = useDBItem(id, "note", items);

  if (!item) {
    return <View style={{ height: ROW_HEIGHT }} />;
  }

  return (
    <Pressable
      style={{
        paddingVertical: Spacing.LEVEL_2,
        alignItems: "flex-start",
        justifyContent: "center",
        borderRadius: 0,
        borderBottomWidth: 1,
        borderBottomColor: colors.primary.border
      }}
      onPress={() => {
        onSelectNote(item);
      }}
      type="plain"
      customSelectedColor={colors.primary.shade}
    >
      <Heading
        fontSize="MD"
        lineHeight="120%"
        numberOfLines={1}
        color={colors.primary.heading}
      >
        {item.title}
      </Heading>
    </Pressable>
  );
};

const AddReference = (props: NavigationProps<"AddReference">) => {
  const { resolverId } = props.route.params;
  const { colors } = useThemeColors();
  const insets = useSafeAreaInsets();
  useNavigationFocus(props.navigation, { focusOnInit: true });
  const [notes, setNotes] = useState<VirtualizedGrouping<Note>>();

  useEffect(() => {
    db.notes.all.sorted(db.settings.getGroupOptions("notes")).then((notes) => {
      setNotes(notes);
    });
  }, []);

  useEffect(() => {
    return () => {
      if (resolvedLinkRequests.delete(resolverId)) return;
      editorController.current?.commands.dismissCreateInternalLinkRequest(
        resolverId
      );
    };
  }, [resolverId]);

  const onSearch = async (value: string) => {
    if (!value) {
      setNotes(await db.notes.all.sorted(db.settings.getGroupOptions("notes")));
      return;
    }
    setNotes(await db.lookup.notes(value).sorted());
  };

  const onSelectNote = (note: Note) => {
    Navigation.push("LinkOptions", { note, resolverId });
  };

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: colors.primary.background,
        paddingTop: insets.top,
        paddingBottom: insets.bottom,
        paddingLeft: insets.left,
        paddingRight: insets.right
      }}
    >
      <Header
        renderedInRoute="AddReference"
        id="AddReference"
        title={strings.linkNote()}
        style={{ backgroundColor: colors.primary.background }}
        canGoBack
      />

      <View
        style={{
          flex: 1,
          paddingHorizontal: Spacing.LEVEL_3,
          paddingTop: Spacing.LEVEL_3,
          gap: Spacing.LEVEL_2
        }}
      >
        <Input
          placeholder={strings.searchNoteToLinkPlaceholder()}
          containerStyle={{
            width: "100%",
            borderWidth: 0,
            borderRadius: Radius.S_2
          }}
          marginBottom={0}
          onChangeText={onSearch}
          button={{
            icon: "search",
            iconFamily: "notesnook",
            color: colors.secondary.icon,
            size: AppFontSize.md,
            padding: Spacing.LEVEL_0,
            onPress: () => {}
          }}
        />

        <LegendList
          data={notes?.placeholders || []}
          extraData={notes}
          estimatedItemSize={ROW_HEIGHT}
          keyboardShouldPersistTaps="handled"
          renderItem={({ index }) => (
            <NoteReferenceItem
              id={index}
              items={notes}
              onSelectNote={onSelectNote}
            />
          )}
        />
      </View>
    </View>
  );
};

export default AddReference;
