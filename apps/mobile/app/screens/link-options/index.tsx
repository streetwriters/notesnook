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
import { getFormattedDate, useIsFeatureAvailable } from "@notesnook/common";
import { ContentBlock, createInternalLink } from "@notesnook/core";
import { NativeEvents } from "@notesnook/editor-mobile/src/utils/native-events";
import { strings } from "@notesnook/intl";
import { useThemeColors } from "@notesnook/theme";
import { StackActions } from "@react-navigation/native";
import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, ScrollView, View } from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets
} from "react-native-safe-area-context";
import { db } from "../../common/database";
import { Radius, Spacing } from "../../common/design/spacing";
import { Header } from "../../components/header";
import PaywallSheet from "../../components/sheets/paywall";
import { Button } from "../../components/ui/button";
import { Pressable } from "../../components/ui/pressable";
import Heading from "../../components/ui/typography/heading";
import Paragraph from "../../components/ui/typography/paragraph";
import { useNavigationFocus } from "../../hooks/use-navigation-focus";
import { ToastManager } from "../../services/event-manager";
import { NavigationProps } from "../../services/navigation";
import { getElevationStyle } from "../../utils/elevation";
import { editorController } from "../editor/tiptap/utils";
import { resolvedLinkRequests } from "./resolved-requests";

const SectionItem = ({
  block,
  selected,
  onSelect
}: {
  block: ContentBlock;
  selected: boolean;
  onSelect: (block: ContentBlock) => void;
}) => {
  const { colors } = useThemeColors();
  const content =
    !block.content || block.content.trim() === ""
      ? strings.linkNoteEmptyBlock()
      : block.content.length > 200
        ? block.content.slice(0, 200) + "..."
        : block.content;

  return (
    <Pressable
      type={selected ? "selected" : "transparent"}
      onPress={() => onSelect(block)}
      style={{
        width: "100%",
        flexDirection: "row",
        alignItems: "center",
        gap: Spacing.LEVEL_1,
        padding: Spacing.LEVEL_2,
        borderRadius: Radius.S,
        borderWidth: 1,
        borderColor: selected ? "transparent" : colors.secondary.border
      }}
    >
      <View
        style={{
          width: Spacing.LEVEL_7,
          paddingVertical: Spacing.LEVEL_0,
          borderRadius: Radius.XS_2,
          alignItems: "center",
          backgroundColor: colors.secondary.background
        }}
      >
        <Paragraph
          fontSize="XS"
          fontFamily="MEDIUM"
          lineHeight="120%"
          color={colors.primary.paragraph}
        >
          {block.type.toUpperCase()}
        </Paragraph>
      </View>
      <Paragraph
        fontSize="SM"
        lineHeight="120%"
        numberOfLines={3}
        style={{ flex: 1 }}
        color={selected ? colors.primary.heading : colors.primary.paragraph}
      >
        {content}
      </Paragraph>
    </Pressable>
  );
};

const LinkOptions = (props: NavigationProps<"LinkOptions">) => {
  const { note, resolverId } = props.route.params;
  const { colors } = useThemeColors();
  const insets = useSafeAreaInsets();
  useNavigationFocus(props.navigation, { focusOnInit: true });
  const blockLinking = useIsFeatureAvailable("blockLinking");
  const [blocks, setBlocks] = useState<ContentBlock[]>([]);
  const [blocksLoading, setBlocksLoading] = useState(true);
  const [selectedBlockId, setSelectedBlockId] = useState<string>();

  const added = useRef(false);

  useEffect(() => {
    let cancelled = false;
    setSelectedBlockId(undefined);
    setBlocks([]);
    setBlocksLoading(true);
    db.notes
      .contentBlocks(note.id)
      .then((result) => {
        if (cancelled) return;
        setBlocks(result);
        setBlocksLoading(false);
      })
      .catch(() => {
        if (!cancelled) setBlocksLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [note.id]);

  const onAddLink = () => {
    if (added.current) return;
    added.current = true;
    const link = createInternalLink(
      "note",
      note.id,
      selectedBlockId ? { blockId: selectedBlockId } : undefined
    );
    editorController.current?.postMessage(NativeEvents.resolve, {
      data: {
        href: link,
        title: note.title
      },
      resolverId
    });
    resolvedLinkRequests.add(resolverId);
    props.navigation.dispatch(StackActions.pop(2));
    ToastManager.show({
      message: strings.linkAdded(),
      type: "success",
      context: "global"
    });
  };

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: colors.primary.background }}
      edges={["top", "left", "right"]}
    >
      <Header
        renderedInRoute="LinkOptions"
        id="LinkOptions"
        title={strings.linkOptions()}
        style={{ backgroundColor: colors.primary.background }}
        canGoBack
      />

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          padding: Spacing.LEVEL_3,
          gap: Spacing.LEVEL_2
        }}
      >
        <View
          style={{
            gap: Spacing.LEVEL_0,
            padding: Spacing.LEVEL_3,
            borderRadius: Radius.S_2,
            borderWidth: 1,
            borderColor: colors.secondary.border
          }}
        >
          <Heading
            fontSize="MD"
            lineHeight="120%"
            color={colors.primary.heading}
          >
            {note.title}
          </Heading>
          {note.headline ? (
            <Paragraph
              fontSize="SM"
              lineHeight="130%"
              numberOfLines={2}
              color={colors.primary.paragraph}
            >
              {note.headline}
            </Paragraph>
          ) : null}
          <Paragraph fontSize="XS" color={colors.secondary.paragraph}>
            {getFormattedDate(note.dateEdited)}
          </Paragraph>
        </View>

        {!blockLinking || blocksLoading ? (
          <ActivityIndicator
            size={25}
            color={colors.primary.accent}
            style={{ alignSelf: "center" }}
          />
        ) : !blockLinking.isAllowed ? (
          <View
            style={{
              gap: Spacing.LEVEL_2,
              backgroundColor: colors.secondary.background,
              padding: Spacing.LEVEL_3,
              borderRadius: Radius.S,
              borderWidth: 1,
              borderColor: colors.secondary.border,
              alignItems: "center"
            }}
          >
            <Paragraph
              color={colors.secondary.paragraph}
              style={{ textAlign: "center" }}
            >
              {blockLinking.error}
            </Paragraph>
            <Button
              title={strings.upgradePlan()}
              style={{ width: "100%" }}
              type="accent"
              onPress={() => PaywallSheet.present(blockLinking)}
            />
          </View>
        ) : blocks.length > 0 ? (
          <View style={{ gap: Spacing.LEVEL_2 }}>
            {/* TODO(strings): move to intl after redesign */}
            <Paragraph
              fontSize="SM"
              fontFamily="MEDIUM"
              color={colors.primary.accent}
            >
              Link to a section
            </Paragraph>
            <View style={{ gap: Spacing.LEVEL_1 }}>
              {blocks.map((block) => (
                <SectionItem
                  key={block.id}
                  block={block}
                  selected={selectedBlockId === block.id}
                  onSelect={(b) =>
                    setSelectedBlockId(
                      selectedBlockId === b.id ? undefined : b.id
                    )
                  }
                />
              ))}
            </View>
          </View>
        ) : null}
      </ScrollView>

      <View
        style={{
          backgroundColor: colors.primary.background,
          borderTopWidth: 1,
          borderTopColor: colors.secondary.border,
          padding: Spacing.LEVEL_3,
          paddingBottom: Spacing.LEVEL_3 + insets.bottom,
          ...getElevationStyle(8),
          shadowOffset: { width: 0, height: -3 }
        }}
      >
        <Button
          title={strings.addLink()}
          type="accent"
          width="100%"
          style={{ borderRadius: Radius.S }}
          onPress={onAddLink}
        />
      </View>
    </SafeAreaView>
  );
};

export default LinkOptions;
