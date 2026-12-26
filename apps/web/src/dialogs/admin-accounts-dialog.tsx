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

import { useEffect, useState } from "react";
import { Box, Button, Flex, Text } from "@theme-ui/components";
import Dialog from "../components/dialog";
import { BaseDialogProps, DialogManager } from "../common/dialog-manager";
import { Account, Loading, Trash } from "../components/icons";
import { db } from "../common/db";
import { ConfirmDialog } from "./confirm";
import { showToast } from "../utils/toast";

type User = Awaited<ReturnType<typeof db.appoSync.adminListUsers>>[number];

/**
 * The admin's list of accounts. It shows only what the server knows: the
 * e-mail, when it was made, how many journals and how much space. Journals
 * are encrypted on each device, so they can't be read from here.
 */
export const AdminAccountsDialog = DialogManager.register(
  function AdminAccountsDialog(props: BaseDialogProps<boolean>) {
    const { onClose } = props;
    const [users, setUsers] = useState<User[]>();
    const [error, setError] = useState<string>();
    const [busy, setBusy] = useState<string>();

    const load = () =>
      db.appoSync
        .adminListUsers()
        .then(setUsers)
        .catch((e) => setError(e instanceof Error ? e.message : String(e)));

    useEffect(() => {
      load();
    }, []);

    const toggle = async (user: User) => {
      setBusy(user.email);
      try {
        await db.appoSync.adminSetAccess(user.id, user.status !== "active");
        await load();
      } catch (e) {
        showToast("error", e instanceof Error ? e.message : String(e));
      } finally {
        setBusy(undefined);
      }
    };

    const remove = async (user: User) => {
      const ok = await ConfirmDialog.show({
        title: `Delete the account ${user.email}?`,
        message:
          "The account and everything it stored on the server are deleted, including journals it shares with others. Copies on that person's devices stay there. This cannot be undone.",
        positiveButtonText: "Delete account",
        negativeButtonText: "Cancel"
      });
      if (!ok) return;
      setBusy(user.email);
      try {
        await db.appoSync.adminDeleteUser(user.email);
        showToast("success", `${user.email} deleted`);
        await load();
      } catch (e) {
        showToast("error", e instanceof Error ? e.message : String(e));
      } finally {
        setBusy(undefined);
      }
    };

    return (
      <Dialog
        testId="admin-accounts-dialog"
        isOpen={true}
        title="Gestione utenti"
        description="La sospensione chiude le sessioni online e conserva i dati. I diari restano cifrati."
        onClose={() => onClose(false)}
        negativeButton={{ text: "Close", onClick: () => onClose(false) }}
        width={600}
      >
        {error ? (
          <Text variant="error">{error}</Text>
        ) : !users ? (
          <Loading size={16} />
        ) : (
          <Flex sx={{ flexDirection: "column", gap: 1 }}>
            <Text variant="subBody">{users.length} accounts</Text>
            {users.map((u) => (
              <Flex
                key={u.email}
                id={`admin-user-${u.email}`}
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
                    {u.email}
                    {u.isAdmin ? " (admin)" : ""}
                  </Text>
                  <Text variant="subBody" sx={{ display: "block" }}>
                    {{pending: "In attesa", active: "Attivo", suspended: "Sospeso"}[u.status]} · dal{" "}
                    {new Date(u.createdAt).toLocaleDateString(undefined, {
                      dateStyle: "medium"
                    })}{" "}
                    · {Math.max(u.journals, 1)} journal
                    {Math.max(u.journals, 1) === 1 ? "" : "s"} ·{" "}
                    {formatSize(u.bytes)}
                    {u.shares ? ` · shares with ${u.shares}` : ""}
                  </Text>
                </Box>
                {!u.isAdmin && (
                  <Button variant="secondary" disabled={!!busy} onClick={() => toggle(u)}>
                    {u.status === "active" ? "Sospendi" : u.status === "pending" ? "Approva" : "Riattiva"}
                  </Button>
                )}
                {!u.isAdmin && (
                  <Button
                    variant="secondary"
                    title="Delete this account"
                    disabled={!!busy}
                    onClick={() => remove(u)}
                  >
                    {busy === u.email ? (
                      <Loading size={14} />
                    ) : (
                      <Trash size={14} />
                    )}
                  </Button>
                )}
              </Flex>
            ))}
          </Flex>
        )}
      </Dialog>
    );
  }
);

function formatSize(bytes: number) {
  const kb = bytes / 1024;
  return kb < 1024
    ? `${Math.max(0, Math.round(kb))} KB`
    : `${(kb / 1024).toFixed(1)} MB`;
}
