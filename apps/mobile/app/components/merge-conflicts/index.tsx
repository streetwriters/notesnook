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

import { getFormattedDate } from "@notesnook/common";
import {
  EncryptedContentItem,
  Note,
  UnencryptedContentItem
} from "@notesnook/core";
import { strings } from "@notesnook/intl";
import { useThemeColors } from "@notesnook/theme";
import KeepAwake from "@sayem314/react-native-keep-awake";
import { diff } from "diffblazer";
import React, { useEffect, useRef, useState } from "react";
import { Platform, SafeAreaView, View } from "react-native";
import { db } from "../../common/database";
import { Spacing } from "../../common/design/spacing";
import useGlobalSafeAreaInsets from "../../hooks/use-global-safe-area-insets";
import { ReadonlyEditor } from "../../screens/editor/readonly-editor";
import { useTabStore } from "../../screens/editor/tiptap/use-tab-store";
import { editorController } from "../../screens/editor/tiptap/utils";
import { DDS } from "../../services/device-detection";
import {
  ToastManager,
  eSendEvent,
  eSubscribeEvent,
  eUnSubscribeEvent,
  openVault,
  VaultRequestType
} from "../../services/event-manager";
import Navigation from "../../services/navigation";
import Sync from "../../services/sync";
import { useNoteStore } from "../../stores/use-notes-store";
import { useSettingStore } from "../../stores/use-setting-store";
import { eOnLoadNote, eShowMergeDialog } from "../../utils/events";
import { Dialog } from "../dialog";
import BaseDialog from "../dialog/base-dialog";
import { presentDialog } from "../dialog/functions";
import { Header } from "../header";
import { Button } from "../ui/button";
import Heading from "../ui/typography/heading";
import Paragraph from "../ui/typography/paragraph";
import { Tabs } from "../ui/tabs";
import { Cipher } from "@notesnook/crypto";
import { sleep } from "../../utils/time";
import { openConflicts } from "./open-conflicts";

const getWordCount = (html: string) =>
  html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .split(/\s+/)
    .filter(Boolean).length;

type Version = "remote" | "local";

const MergeConflicts = () => {
  const { colors } = useThemeColors();
  const [visible, setVisible] = useState(false);
  const [tab, setTab] = useState<Version>("remote");
  const [copied, setCopied] = useState<Partial<Record<Version, boolean>>>({});
  const [copying, setCopying] = useState(false);
  const [step, setStep] = useState<"review" | "confirm">("review");
  const [title, setTitle] = useState("");
  const [saving, setSaving] = useState(false);
  const insets = useGlobalSafeAreaInsets();
  const content = useRef<UnencryptedContentItem>(null);
  const vaultPassword = useRef<string>(undefined);
  const keepScreenOn = useSettingStore((state) => state.settings.keepScreenOn);

  const createCopy = async (version: Version) => {
    const local = content.current;
    const source =
      version === "local"
        ? local
        : (local?.conflicted as UnencryptedContentItem | undefined);
    if (!local || !source || copying) return;
    setCopying(true);
    try {
      const note = await db.notes.note(local.noteId);
      if (!note) return;
      const noteContent = await db.content.findByNoteId(note.id);
      const title = strings.copyTitle(note.title);
      const copy = { data: source.data, type: source.type };
      if (noteContent?.locked) {
        // encrypt before storing so that the copy stays locked
        await db.vault.unlock(vaultPassword.current!);
        const id = await db.notes.add({ title });
        if (id) await db.vault.save({ id, content: copy });
      } else {
        await db.notes.add({ title, content: copy });
      }
      setCopied((copied) => ({ ...copied, [version]: true }));
      Navigation.queueRoutesForUpdate();
      useNoteStore.getState().refresh();
      ToastManager.show({
        heading: strings.copyCreated(),
        message: title,
        type: "success",
        context: "local"
      });
    } catch (e) {
      ToastManager.error(e as Error, undefined, "local");
    } finally {
      setCopying(false);
    }
  };

  const applyChanges = async (keepLocal: boolean) => {
    const local = content.current;
    const remote = local?.conflicted as UnencryptedContentItem | undefined;
    if (!local || !remote || saving) return;
    setSaving(true);
    try {
      const contentToSave = keepLocal ? local : remote;
      const note = await db.notes.note(local.noteId);
      if (!note) return;
      const noteContent = await db.content.findByNoteId(note.id);
      // passing the content recomputes the note headline (not possible for locked notes)
      await db.notes.add({
        id: note.id,
        conflicted: false,
        dateEdited: contentToSave.dateEdited,
        ...(noteContent?.locked
          ? undefined
          : { content: { data: contentToSave.data, type: contentToSave.type } })
      });

      if (noteContent?.locked) {
        const selectedContent = keepLocal
          ? noteContent
          : noteContent.conflicted;

        await db.content.add({
          id: note.contentId,
          dateResolved: noteContent?.conflicted?.dateModified || Date.now(),
          sessionId: `${Date.now()}`,
          data: selectedContent?.data as Cipher<"base64">,
          type: selectedContent?.type,
          locked: true,
          conflicted: undefined
        });
      } else {
        await db.content.add({
          id: note.contentId,
          data: contentToSave.data,
          type: contentToSave.type,
          dateResolved: local.conflicted?.dateModified || Date.now(),
          sessionId: `${Date.now()}`,
          conflicted: undefined
        });
      }

      Navigation.queueRoutesForUpdate();
      useNoteStore.getState().refresh();

      if (useTabStore.getState().getCurrentNoteId() === note.id) {
        // reload the note in editor
        eSendEvent(eOnLoadNote, {
          item: editorController.current.note.current[note.id],
          forced: true
        });
      }
      close();
      ToastManager.show({
        heading: keepLocal
          ? strings.keptLocalVersion()
          : strings.keptRemoteVersion(),
        type: "success"
      });
      Sync.run();
      // wait for this dialog to close before opening the next conflict
      await sleep(500);
      await openConflicts();
    } catch (e) {
      ToastManager.error(e as Error, undefined, "local");
    } finally {
      setSaving(false);
    }
  };

  const present = async (item: Note, noteContent: UnencryptedContentItem) => {
    if (!noteContent?.conflicted && !__DEV__) {
      // stale flag: nothing to review, so clear it
      await db.notes.add({ id: item.id, conflicted: false });
      Navigation.queueRoutesForUpdate();
      useNoteStore.getState().refresh();
      return;
    }
    content.current = noteContent;
    if (!noteContent?.conflicted) {
      content.current.conflicted = noteContent;
    }
    setVisible(true);
  };

  const show = async (item: Note) => {
    setTitle(item.title);
    const isLocked = await db.vaults.itemExists(item);
    let noteContent: UnencryptedContentItem;
    if (isLocked) {
      openVault({
        requestType: VaultRequestType.CustomAction,
        item: item,
        title: strings.unlockNote(),
        customActionTitle: strings.unlockNote(),
        customActionParagraph: strings.unlockNoteToMergeConflicts(),
        buttonTitle: strings.unlock(),
        onUnlock: async (item, password) => {
          if (!item || !password) return;
          const currentContent = await db.content.get(item.contentId!);
          try {
            noteContent = {
              ...(await db.content.get(item.contentId!)),
              ...item.content,
              conflicted: currentContent?.conflicted
                ? await db.vault.decryptContent(
                    currentContent?.conflicted as EncryptedContentItem,
                    password
                  )
                : undefined
            } as UnencryptedContentItem;

            vaultPassword.current = password;
            await present(item, noteContent);
          } catch (e) {
            presentDialog({
              input: true,
              inputPlaceholder: strings.enterPassword(),
              title: strings.unlockIncomingNote(),
              paragraph: strings.unlockIncomingNoteDesc(),
              positiveText: strings.unlock(),
              positivePress: async (incomingPassword) => {
                try {
                  noteContent = {
                    ...(await db.content.get(item.contentId!)),
                    ...item.content,
                    conflicted: currentContent?.conflicted
                      ? await db.vault.decryptContent(
                          currentContent?.conflicted as EncryptedContentItem,
                          incomingPassword
                        )
                      : undefined
                  } as UnencryptedContentItem;

                  vaultPassword.current = password;
                  await present(item, noteContent);
                  return true;
                } catch (e) {
                  return false;
                }
              }
            });
          }
        }
      });
    } else {
      noteContent = (await db.content.get(
        item.contentId!
      )) as UnencryptedContentItem;
      await present(item, noteContent);
    }
  };

  useEffect(() => {
    eSubscribeEvent(eShowMergeDialog, show);
    return () => {
      eUnSubscribeEvent(eShowMergeDialog, show);
    };
  }, []);

  const close = () => {
    vaultPassword.current = undefined;
    setVisible(false);
    setTab("remote");
    setStep("review");
    setCopied({});
  };

  const renderVersion = () => {
    const local = content.current;
    const remote = local?.conflicted as UnencryptedContentItem | undefined;
    if (!local || !remote) return null;
    const version = tab === "remote" ? remote : local;
    return (
      <>
        <View
          style={{
            paddingHorizontal: Spacing.LEVEL_3,
            paddingTop: Spacing.LEVEL_3,
            gap: Spacing.LEVEL_3
          }}
        >
          <Paragraph color={colors.secondary.paragraph} fontSize="XXS">
            {`${strings.lastEdited()}: ${getFormattedDate(version.dateEdited)}`}
          </Paragraph>
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "baseline",
              gap: Spacing.LEVEL_1
            }}
          >
            <Heading
              fontSize="MD"
              lineHeight="120%"
              color={colors.primary.heading}
              style={{ flexShrink: 1 }}
            >
              {title}
            </Heading>
            <Paragraph color={colors.secondary.paragraph} fontSize="XXS">
              {strings.totalWords(getWordCount(version.data as string))}
            </Paragraph>
          </View>
        </View>
        {/* both versions stay loaded so that switching tabs is instant */}
        <View style={{ flex: 1 }}>
          {(["remote", "local"] as const).map((item) => (
            <View
              key={`${local.noteId}-${item}`}
              pointerEvents={tab === item ? "auto" : "none"}
              style={{
                position: "absolute",
                top: 0,
                bottom: 0,
                left: Spacing.LEVEL_0,
                right: Spacing.LEVEL_0,
                opacity: tab === item ? 1 : 0
              }}
            >
              <ReadonlyEditor
                editorId={
                  item === "local" ? "conflictPrimary" : "conflictSecondary"
                }
                onLoad={async (loadContent) => {
                  const note = await db.notes.note(local.noteId);
                  if (!note) return;
                  loadContent({
                    id: note.id,
                    data:
                      item === "local"
                        ? diff(remote.data, local.data)
                        : (remote.data as string)
                  });
                }}
              />
            </View>
          ))}
        </View>
      </>
    );
  };

  return !visible ? null : (
    <BaseDialog
      toastContext="local"
      statusBarTranslucent
      transparent={false}
      animated={false}
      bounce={false}
      onRequestClose={() => {
        if (step === "confirm") setStep("review");
        else close();
      }}
      centered={false}
      background={colors?.primary.background}
      visible={true}
    >
      <Dialog context="merge-conflicts" />
      <SafeAreaView
        style={{
          flex: 1,
          backgroundColor: colors.primary.background,
          paddingTop: insets.top
        }}
      >
        {keepScreenOn && <KeepAwake />}
        <View
          style={{
            flex: 1,
            backgroundColor: DDS.isLargeTablet() ? "rgba(0,0,0,0.3)" : undefined
          }}
        >
          <Header
            title={strings.reviewNoteConflict()}
            canGoBack
            onLeftMenuButtonPress={() => {
              if (step === "confirm") setStep("review");
              else close();
            }}
            style={{ backgroundColor: colors.primary.background }}
          />

          {step === "review" ? (
            <Tabs
              fill
              tabs={[
                strings.mergeConflict.otherDevice(),
                strings.mergeConflict.thisDevice()
              ]}
              selected={tab === "remote" ? 0 : 1}
              onChange={(index) => setTab(index === 0 ? "remote" : "local")}
              style={{
                marginHorizontal: Spacing.LEVEL_3,
                marginTop: Spacing.LEVEL_3
              }}
            />
          ) : null}

          {renderVersion()}

          <View
            style={{
              paddingHorizontal: Spacing.LEVEL_3,
              paddingTop: Spacing.LEVEL_3,
              // SafeAreaView already applies the bottom inset on iOS
              paddingBottom:
                Spacing.LEVEL_3 +
                (Platform.OS === "android" ? insets.bottom : 0),
              gap: Spacing.LEVEL_2,
              borderTopWidth: 1,
              borderTopColor: colors.primary.separator
            }}
          >
            {step === "review" ? (
              <>
                <Button
                  type="plain-outline"
                  title={
                    copied[tab] ? strings.copyCreated() : strings.createACopy()
                  }
                  loading={copying}
                  disabled={copied[tab] || copying}
                  style={{ width: "100%" }}
                  onPress={() => createCopy(tab)}
                />
                <Button
                  type="accent"
                  title={strings.keepThisVersion()}
                  disabled={copying}
                  style={{ width: "100%" }}
                  onPress={() => setStep("confirm")}
                />
              </>
            ) : (
              <>
                <Button
                  type="plain-outline"
                  title={strings.goBack()}
                  style={{ width: "100%" }}
                  onPress={() => setStep("review")}
                />
                <Button
                  type="accent"
                  title={strings.confirm()}
                  loading={saving}
                  style={{ width: "100%" }}
                  onPress={() => applyChanges(tab === "local")}
                />
              </>
            )}
          </View>
        </View>
      </SafeAreaView>
    </BaseDialog>
  );
};

export default MergeConflicts;
