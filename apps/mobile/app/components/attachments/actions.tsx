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

import { formatBytes } from "@notesnook/common";
import { Attachment, Note, VirtualizedGrouping } from "@notesnook/core";
import { strings } from "@notesnook/intl";
import { useThemeColors } from "@notesnook/theme";
import Clipboard from "@react-native-clipboard/clipboard";
import React, { RefObject, useEffect, useState } from "react";
import { ActivityIndicator, TextInput, View } from "react-native";
import { ActionSheetRef } from "react-native-actions-sheet";
import { ScrollView } from "react-native-gesture-handler";
import { db } from "../../common/database";
import { Radius, Spacing } from "../../common/design/spacing";
import filesystem from "../../common/filesystem";
import downloadAttachment from "../../common/filesystem/download-attachment";
import { useAttachmentProgress } from "../../hooks/use-attachment-progress";
import picker from "../../screens/editor/tiptap/picker";
import { useTabStore } from "../../screens/editor/tiptap/use-tab-store";
import { editorController } from "../../screens/editor/tiptap/utils";
import {
  ToastManager,
  eSendEvent,
  presentSheet
} from "../../services/event-manager";
import Navigation from "../../services/navigation";
import PremiumService from "../../services/premium";
import { useAttachmentStore } from "../../stores/use-attachment-store";
import {
  eCloseAttachmentDialog,
  eCloseSheet,
  eDBItemUpdate,
  eOnLoadNote
} from "../../utils/events";
import { Dialog } from "../dialog";
import { presentDialog } from "../dialog/functions";
import { openNote } from "../list-items/note/wrapper";
import { DateMeta } from "../properties/date-meta";
import SheetProvider from "../sheet-provider";
import AppIcon from "../ui/AppIcon";
import { createFormRef, validators } from "../ui/input/form-input";
import { Notice } from "../ui/notice";
import { Pressable } from "../ui/pressable";
import LineSeparator from "../ui/seperator/line-separator";
import Heading from "../ui/typography/heading";
import Paragraph from "../ui/typography/paragraph";

const Actions = ({
  attachment,
  close,
  setAttachments,
  fwdRef,
  context
}: {
  attachment: Attachment;
  context: string;
  setAttachments: (attachments?: VirtualizedGrouping<Attachment>) => void;
  close?: () => void;
  fwdRef: RefObject<ActionSheetRef>;
}) => {
  const { colors } = useThemeColors();
  const contextId = attachment.hash;
  const [filename, setFilename] = useState(attachment.filename);
  const [currentProgress] = useAttachmentProgress(attachment);
  const [failed, setFailed] = useState<string | undefined>(attachment.failed);
  const [notes, setNotes] = useState<Note[]>([]);
  const [loading, setLoading] = useState<{
    name?: string;
  }>({});
  const actions = [
    {
      name: strings.network.download(),
      onPress: async () => {
        if (currentProgress) {
          await db.fs().cancel(attachment.hash);
          useAttachmentStore.getState().remove(attachment.hash);
        }
        downloadAttachment(attachment.hash, context === "global");
        fwdRef.current?.hide();
      },
      icon: "download-simple"
    },
    {
      name: strings.network.reupload(),
      onPress: async () => {
        if (!PremiumService.get()) {
          ToastManager.show({
            heading: strings.upgradeToPro(),
            type: "error",
            context: "local"
          });
          return;
        }
        await picker.pick({
          reupload: true,
          hash: attachment.hash,
          context: contextId,
          type: attachment.mimeType.startsWith("image") ? "image" : "file"
        });
      },
      icon: "upload"
    },
    {
      name: strings.fileCheck(),
      onPress: async () => {
        setLoading({
          name: strings.fileCheck()
        });
        try {
          const result = await filesystem.checkAttachment(attachment.hash);
          if (!result) return;

          if (result.failed) {
            db.attachments.markAsFailed(attachment.id, result.failed);
            setFailed(result.failed);
            ToastManager.show({
              heading: strings.fileCheckFailed(result.failed),
              type: "error",
              context: "local"
            });
          } else {
            setFailed(undefined);
            db.attachments.markAsFailed(attachment.id);
            eSendEvent(eDBItemUpdate, attachment.id);
            ToastManager.show({
              heading: strings.fileCheckPassed(),
              type: "success",
              context: "local"
            });
          }

          setAttachments();
        } finally {
          setLoading({});
        }
      },
      icon: "shield-check"
    },
    {
      name: strings.rename(),
      onPress: () => {
        close?.();
        setTimeout(() => {
          presentDialog({
            title: strings.renameFile(),
            form: {
              formRef: createFormRef({
                name: attachment.filename
              }),
              items: [
                {
                  name: "name",
                  defaultValue: attachment.filename,
                  label: strings.enterTitle(),
                  placeholder: strings.enterTitle(),
                  ref: React.createRef<TextInput | null>(),
                  validators: [validators.required(strings.nameIsRequired())]
                }
              ],
              onFormSubmit: async (form) => {
                try {
                  const value = form.getValue("name");
                  await db.attachments.add({
                    hash: attachment.hash,
                    filename: value
                  });
                  setFilename(value);
                  setAttachments();
                  eSendEvent(eDBItemUpdate, attachment.id);
                  ToastManager.show({
                    message: strings.attachmentRenamedTo(value),
                    type: "success",
                    context: "local"
                  });

                  return true;
                } catch (e) {
                  form.setError("name", (e as Error).message);
                  return false;
                }
              }
            },
            positiveText: strings.save(),
            negativeText: strings.cancel()
          });
        }, 500);
      },
      icon: "pencil-simple"
    },
    {
      name: strings.delete(),
      onPress: async () => {
        close?.();
        setTimeout(() => {
          presentDialog({
            title: strings.deleteAttachment(),
            paragraph: strings.deleteAttachmentConfirm(),
            positiveText: strings.yes(),
            negativeText: strings.no(),
            positiveType: "destructive",
            positivePress: async () => {
              try {
                const relations = await db.relations
                  .to(attachment, "note")
                  .get();
                await db.attachments.remove(attachment.hash, false);
                ToastManager.show({
                  type: "success",
                  message: strings.attachmentDeleted(),
                  context: "local"
                });
                setAttachments();
                eSendEvent(eDBItemUpdate, attachment.id);
                relations
                  .map((relation) => relation.fromId)
                  .forEach(async (id) => {
                    useTabStore.getState().forEachNoteTab(id, async (tab) => {
                      const isFocused =
                        useTabStore.getState().currentTab === tab.id;
                      if (isFocused) {
                        eSendEvent(eOnLoadNote, {
                          item: await db.notes.note(id),
                          forced: true
                        });
                      } else {
                        editorController.current.commands.setLoading(
                          true,
                          tab.id
                        );
                      }
                    });
                  });
                return true;
              } catch (e) {
                ToastManager.error(
                  e as Error,
                  strings.failedToDelete(),
                  "local"
                );
                return false;
              }
            }
          });
        }, 500);
      },
      icon: "trash-simple"
    }
  ];

  useEffect(() => {
    db.relations
      .to(attachment, "note")
      .selector.items()
      .then((items) => {
        setNotes(items);
      });
  }, [attachment]);

  return (
    <ScrollView
      onMomentumScrollEnd={() => {
        fwdRef?.current?.handleChildScrollEnd();
      }}
      bounces={false}
      nestedScrollEnabled={true}
      style={{
        maxHeight: "100%"
      }}
      keyboardShouldPersistTaps="never"
    >
      <Dialog context={contextId} />
      <SheetProvider context={contextId} />
      <View
        style={{ paddingHorizontal: Spacing.LEVEL_2, gap: Spacing.LEVEL_3 }}
      >
        <View style={{ gap: Spacing.LEVEL_1_10 }}>
          <Heading fontSize="XL">{filename}</Heading>

          <View
            style={{
              flexDirection: "row",
              gap: Spacing.LEVEL_1,
              alignItems: "center"
            }}
          >
            {[
              attachment.mimeType,
              formatBytes(attachment.size),
              notes.length ? strings.notes(notes.length) : undefined
            ].map((value) =>
              value ? (
                <React.Fragment key={value}>
                  <Paragraph
                    fontSize="XS"
                    lineHeight="100%"
                    numberOfLines={1}
                    style={{ flexShrink: 1 }}
                  >
                    {value}
                  </Paragraph>
                  <View
                    style={{
                      width: 1,
                      alignSelf: "stretch",
                      backgroundColor: colors.primary.border
                    }}
                  />
                </React.Fragment>
              ) : null
            )}
            <Pressable
              type="transparent"
              onPress={() => {
                Clipboard.setString(attachment.hash);
                ToastManager.show({
                  type: "success",
                  heading: strings.hashCopied(),
                  context: "local"
                });
              }}
              style={{
                flexDirection: "row",
                gap: Spacing.LEVEL_0,
                width: "auto",
                flexShrink: 1
              }}
            >
              <AppIcon
                name="copy-simple"
                size={12}
                color={colors.primary.accent}
                iconFamily="notesnook"
              />
              <Paragraph
                fontSize="XS"
                lineHeight="100%"
                numberOfLines={1}
                style={{ flexShrink: 1 }}
              >
                {attachment.hash}
              </Paragraph>
            </Pressable>
          </View>
        </View>

        <LineSeparator />

        {failed ? (
          <Notice type="alert" text={strings.fileCheckFailed(failed)} />
        ) : null}

        <DateMeta item={attachment} compact />

        <LineSeparator />

        {notes.length > 0 ? (
          <>
            <View style={{ gap: Spacing.LEVEL_1 }}>
              <Heading
                fontSize="XS"
                fontFamily="MEDIUM"
                color={colors.primary.accent}
              >
                {strings.dataTypesPluralCamelCase.note()}
              </Heading>

              {notes.map((item) => (
                <Pressable
                  type="transparent"
                  onPress={async () => {
                    eSendEvent(eCloseSheet, contextId);
                    close?.();
                    eSendEvent(eCloseAttachmentDialog);
                    Navigation.navigate("FluidPanelsView");
                    openNote(item, (item as any).type === "trash");
                  }}
                  style={{
                    flexDirection: "row",
                    justifyContent: "flex-start",
                    gap: Spacing.LEVEL_0
                  }}
                  key={item.id}
                >
                  <AppIcon
                    name="file-text"
                    iconFamily="notesnook"
                    size={16}
                    color={colors.primary.icon}
                  />
                  <Paragraph
                    fontSize="XS"
                    lineHeight="120%"
                    numberOfLines={1}
                    style={{ flexShrink: 1 }}
                  >
                    {item.title}
                  </Paragraph>
                </Pressable>
              ))}
            </View>

            <LineSeparator />
          </>
        ) : null}

        <View style={{ gap: Spacing.LEVEL_2 }}>
          <Heading
            fontSize="XS"
            fontFamily="MEDIUM"
            color={colors.primary.accent}
          >
            {strings.actionsHeading()}
          </Heading>

          <View style={{ flexDirection: "row", gap: Spacing.LEVEL_1 }}>
            {actions.map((item) => (
              <Pressable
                key={item.name}
                onPress={item.onPress}
                type="transparent"
                disabled={loading.name === item.name}
                style={{ flex: 1, gap: Spacing.LEVEL_0_6 }}
              >
                <View
                  style={{
                    width: "100%",
                    padding: Spacing.LEVEL_1_10,
                    backgroundColor: colors.secondary.background,
                    borderRadius: Radius.XS,
                    alignItems: "center"
                  }}
                >
                  {loading.name === item.name ? (
                    <ActivityIndicator
                      size={16}
                      color={colors.primary.accent}
                    />
                  ) : (
                    <AppIcon
                      color={
                        item.icon === "trash-simple"
                          ? colors.error.icon
                          : colors.primary.icon
                      }
                      name={item.icon}
                      iconFamily="notesnook"
                      size={16}
                    />
                  )}
                </View>
                <Paragraph fontSize="XXS" lineHeight="100%" numberOfLines={1}>
                  {item.name}
                </Paragraph>
              </Pressable>
            ))}
          </View>
        </View>
      </View>
    </ScrollView>
  );
};

Actions.present = (
  attachment: Attachment,
  set: (attachments?: VirtualizedGrouping<Attachment>) => void,
  context?: string
) => {
  presentSheet({
    context: context,
    component: (ref, close) => (
      <Actions
        fwdRef={ref}
        setAttachments={set}
        close={close}
        attachment={attachment}
        context={context || "global"}
      />
    )
  });
};

export default Actions;
