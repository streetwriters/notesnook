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
  read: "Solo lettura",
  write: "Lettura e scrittura"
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
        showToast("success", `Invito inviato a ${found.email}`);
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
        title: `Interrompere la condivisione con ${member.email}?`,
        message:
          "La persona perderà l’accesso online. Il quaderno riceverà una nuova chiave. Le copie già presenti sui dispositivi restano disponibili.",
        positiveButtonText: "Interrompi condivisione",
        negativeButtonText: "Annulla"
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
        title={`Condividi ${name}${JOURNAL_EXTENSION}`}
        description="Invita più account registrati e abilitati tramite email. La chiave del quaderno viene cifrata per ogni persona invitata."
        onClose={() => onClose(false)}
        negativeButton={{ text: "Chiudi", onClick: () => onClose(false) }}
        width={560}
      >
        <Flex sx={{ alignItems: "flex-end", gap: 1 }}>
          <Field
            id="share-email"
            label="Email della persona da invitare"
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
            {busy === "find" ? <Loading size={14} /> : "Cerca"}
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
              Verifica il codice di sicurezza con la persona invitata.
              Può trovarlo nelle impostazioni di archiviazione e sincronizzazione.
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
                `Invita · ${ROLE_LABEL[role]}`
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
          Persone con accesso
        </Text>
        {!members ? (
          <Loading size={16} />
        ) : members.length === 0 ? (
          <Text variant="subBody">Nessuna persona invitata.</Text>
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
                      ? "Invito in attesa"
                      : "Accettato"}
                    {m.code ? ` · codice ${m.code}` : ""}
                  </Text>
                </Box>
                <Button
                  variant="secondary"
                  title="Cambia permesso"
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
                  title="Interrompi condivisione"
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
            Il tuo codice di sicurezza per il confronto <b>{myCode}</b>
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
    return "Account non trovato o non abilitato. Chiedi alla persona di registrarsi e attendere l’abilitazione.";
  if (code === "user_has_no_keys")
    return "La persona deve aprire Appojournal e accedere una volta per inizializzare le chiavi di condivisione.";
  if (code === "cannot_share_with_self") return "Questa è la tua email.";
  return message(e);
}
