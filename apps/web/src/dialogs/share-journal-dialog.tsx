/*
This file is part of Appojournal, a fork of the Notesnook project
(https://notesnook.com/).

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

import { useCallback, useEffect, useState } from "react";
import { Box, Button, Flex, Text } from "@theme-ui/components";
import Dialog from "../components/dialog";
import Field from "../components/field";
import { BaseDialogProps, DialogManager } from "../common/dialog-manager";
import { Account, Loading, Trash } from "../components/icons";
import type { JournalMember } from "@notesnook/core";
import { db } from "../common/db";
import { ConfirmDialog } from "./confirm";
import { showToast } from "../utils/toast";
import { JOURNAL_EXTENSION } from "../stores/online-sync-store";

type Role = "read" | "write";
type Found = { email: string; publicKey: string; code: string };

const ROLE_LABEL: Record<Role, string> = {
  read: "Can read",
  write: "Can read and write"
};

/**
 * Shares the open online journal with other accounts, by email. The
 * journal's key is encrypted for the other account's key, so the server
 * never sees it. Both people see a security code for the other: if they
 * match when compared (by phone, in person), nobody swapped the keys.
 */
export const ShareJournalDialog = DialogManager.register(
  function ShareJournalDialog(
    props: BaseDialogProps<boolean> & { name: string }
  ) {
    const { onClose, name } = props;
    const [members, setMembers] = useState<JournalMember[]>();
    const [myCode, setMyCode] = useState<string>();
    const [email, setEmail] = useState("");
    const [role, setRole] = useState<Role>("write");
    const [found, setFound] = useState<Found>();
    const [error, setError] = useState<string>();
    const [busy, setBusy] = useState<string>();

    const load = useCallback(async () => {
      try {
        setMembers(await db.appoSync.listMembers());
      } catch (e) {
        setError(message(e));
      }
    }, []);

    useEffect(() => {
      load();
      db.appoSync
        .mySecurityCode()
        .then(setMyCode)
        .catch(() => undefined);
    }, [load]);

    const find = async () => {
      setError(undefined);
      setFound(undefined);
      setBusy("find");
      try {
        setFound(await db.appoSync.findAccount(email));
      } catch (e) {
        setError(friendly(e));
      } finally {
        setBusy(undefined);
      }
    };

    const invite = async () => {
      if (!found) return;
      setError(undefined);
      setBusy("invite");
      try {
        await db.appoSync.shareJournal(found, role, name);
        showToast("success", `Invite sent to ${found.email}`);
        setFound(undefined);
        setEmail("");
        await load();
      } catch (e) {
        setError(friendly(e));
      } finally {
        setBusy(undefined);
      }
    };

    const changeRole = async (member: JournalMember, next: Role) => {
      setBusy(member.email);
      try {
        const account = await db.appoSync.findAccount(member.email);
        await db.appoSync.shareJournal(account, next, name);
        await load();
      } catch (e) {
        setError(friendly(e));
      } finally {
        setBusy(undefined);
      }
    };

    const remove = async (member: JournalMember) => {
      const ok = await ConfirmDialog.show({
        title: `Stop sharing with ${member.email}?`,
        message:
          "They can no longer open this journal online. The journal gets a new key, so what you write from now on stays out of their reach. A copy already on their device stays there.",
        positiveButtonText: "Stop sharing",
        negativeButtonText: "Cancel"
      });
      if (!ok) return;
      setBusy(member.email);
      try {
        await db.appoSync.removeMember(member.email, name);
        await load();
      } catch (e) {
        setError(friendly(e));
      } finally {
        setBusy(undefined);
      }
    };

    return (
      <Dialog
        testId="share-journal-dialog"
        isOpen={true}
        title={`Share ${name}${JOURNAL_EXTENSION}`}
        description="Invite other Appojournal accounts by their email address. The journal stays end-to-end encrypted: only the people you invite get its key."
        onClose={() => onClose(false)}
        negativeButton={{ text: "Close", onClick: () => onClose(false) }}
        width={560}
      >
        <Flex sx={{ alignItems: "flex-end", gap: 1 }}>
          <Field
            id="share-email"
            label="Email of the person to invite"
            type="email"
            autoFocus
            autoCapitalize="none"
            spellCheck={false}
            placeholder="name@example.com"
            value={email}
            onChange={(e) => {
              setEmail(e.currentTarget.value);
              setFound(undefined);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && email.includes("@")) find();
            }}
            sx={{ flex: 1 }}
          />
          <Button
            id="share-find"
            variant="secondary"
            disabled={!email.includes("@") || !!busy}
            onClick={find}
            sx={{ mb: "2px" }}
          >
            {busy === "find" ? <Loading size={14} /> : "Find"}
          </Button>
        </Flex>

        <Flex sx={{ gap: 1, mt: 2 }}>
          {(["write", "read"] as Role[]).map((r) => (
            <Button
              key={r}
              id={`share-role-${r}`}
              variant={role === r ? "accent" : "secondary"}
              onClick={() => setRole(r)}
              sx={{ flex: 1 }}
            >
              {ROLE_LABEL[r]}
            </Button>
          ))}
        </Flex>

        {found && (
          <Box
            id="share-found"
            sx={{
              mt: 2,
              p: 2,
              border: "1px solid",
              borderColor: "accent",
              borderRadius: "default",
              bg: "shade"
            }}
          >
            <Text sx={{ display: "block", fontWeight: "bold" }}>
              {found.email}
            </Text>
            <Text variant="subBody" sx={{ display: "block", mt: 1 }}>
              Their security code. Ask them to read theirs from Settings &gt;
              Storage and sync; if it is the same, the invite goes to the right
              person:
            </Text>
            <Code value={found.code} />
            <Button
              id="share-invite"
              variant="accent"
              mt={2}
              disabled={!!busy}
              onClick={invite}
            >
              {busy === "invite" ? (
                <Loading size={14} />
              ) : (
                `Invite (${ROLE_LABEL[role].toLowerCase()})`
              )}
            </Button>
          </Box>
        )}

        {error && (
          <Text variant="error" mt={1} sx={{ display: "block" }}>
            {error}
          </Text>
        )}

        <Text variant="subtitle" mt={3} mb={1} sx={{ display: "block" }}>
          Shared with
        </Text>
        {!members ? (
          <Loading size={16} />
        ) : members.length === 0 ? (
          <Text variant="subBody">Nobody yet. Only you can open it.</Text>
        ) : (
          <Flex sx={{ flexDirection: "column", gap: 1 }}>
            {members.map((m) => (
              <Flex
                key={m.email}
                id={`member-${m.email}`}
                sx={{
                  alignItems: "center",
                  gap: 2,
                  p: 2,
                  border: "1px solid",
                  borderColor: "border",
                  borderRadius: "default"
                }}
              >
                <Account size={18} />
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Text
                    sx={{
                      display: "block",
                      fontWeight: "bold",
                      overflow: "hidden",
                      textOverflow: "ellipsis"
                    }}
                  >
                    {m.email}
                  </Text>
                  <Text variant="subBody" sx={{ display: "block" }}>
                    {m.status === "pending"
                      ? "Invited, not accepted yet"
                      : "Accepted"}
                    {m.code ? ` · code ${m.code}` : ""}
                  </Text>
                </Box>
                <Button
                  variant="secondary"
                  title="Change permission"
                  disabled={!!busy}
                  onClick={() =>
                    changeRole(m, m.role === "read" ? "write" : "read")
                  }
                >
                  {busy === m.email ? (
                    <Loading size={14} />
                  ) : (
                    ROLE_LABEL[m.role]
                  )}
                </Button>
                <Button
                  variant="secondary"
                  title="Stop sharing"
                  disabled={!!busy}
                  onClick={() => remove(m)}
                >
                  <Trash size={14} />
                </Button>
              </Flex>
            ))}
          </Flex>
        )}

        {myCode && (
          <Text variant="subBody" mt={3} sx={{ display: "block" }}>
            Your security code, for them to compare: <b>{myCode}</b>
          </Text>
        )}
      </Dialog>
    );
  }
);

export function Code(props: { value: string }) {
  return (
    <Text
      sx={{
        display: "block",
        mt: 1,
        fontFamily: "monospace",
        fontSize: "subheading",
        letterSpacing: "0.05em",
        color: "heading"
      }}
    >
      {props.value}
    </Text>
  );
}

function message(e: unknown) {
  return e instanceof Error ? e.message : String(e);
}

/** Error text a person can act on. */
function friendly(e: unknown) {
  const code = (e as { code?: string })?.code;
  if (code === "no_such_user")
    return "There is no Appojournal account with this email. Ask them to create one first (Settings > Storage and sync).";
  if (code === "user_has_no_keys")
    return "This account has not been opened since sharing was added. Ask them to open Appojournal and sign in once, then try again.";
  if (code === "cannot_share_with_self") return "That is your own account.";
  return message(e);
}
