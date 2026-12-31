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

import { Note, VirtualizedGrouping } from "@notesnook/core";
import { useThemeColors } from "@notesnook/theme";
import { strings } from "@notesnook/intl";
import React, { useEffect, useState } from "react";
import { View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { db } from "../../common/database";
import { Header } from "../../components/header";
import List from "../../components/list";
import SelectionHeader from "../../components/selection-header";
import { NavigationProps } from "../../services/navigation";
import useNavigationStore from "../../stores/use-navigation-store";
import { useNoteStore } from "../../stores/use-notes-store";

function ConflictedNotes({ navigation }: NavigationProps<"ConflictedNotes">) {
  const { colors } = useThemeColors();
  const notes = useNoteStore((state) => state.items);
  const [items, setItems] = useState<VirtualizedGrouping<Note>>();

  useEffect(() => {
    const load = () =>
      db.notes.conflicted
        .sorted({ sortBy: "dateEdited", sortDirection: "desc" })
        .then(setItems);
    load();
    return navigation.addListener("focus", () => {
      useNavigationStore.getState().setFocusedRouteId("ConflictedNotes");
      load();
    });
  }, [navigation, notes]);

  useEffect(() => {
    if (items && !items.placeholders.length) navigation.goBack();
  }, [items, navigation]);

  return (
    <SafeAreaView
      style={{
        flex: 1,
        backgroundColor: colors.primary.background,
        width: "100%"
      }}
    >
      <Header
        title={strings.reviewNoteConflict()}
        canGoBack
        style={{
          backgroundColor: colors.primary.background
        }}
      />
      <View style={{ flex: 1 }}>
        <List
          data={items}
          dataType="note"
          groupType="notes"
          renderedInRoute="ConflictedNotes"
          loading={false}
          hideHeaderTopBorder
        />
      </View>
      <SelectionHeader
        items={items}
        type="note"
        id="ConflictedNotes"
        renderedInRoute="ConflictedNotes"
      />
    </SafeAreaView>
  );
}

export default ConflictedNotes;
