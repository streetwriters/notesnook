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

import { JOURNAL_EXTENSION } from "../stores/online-sync-store";

type Role = "read" | "write";
type Found = { email: string; publicKey: string; code: string };

const ROLE_LABEL: Record<Role, string> = {
  read: "Solo lettura",
  write: "Può modificare"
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
    const [role, setRole] = useState<Role>("read");
    const [notice, setNotice] = useState("");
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
      if (busy || !members) return;
      setError(undefined);
      setFound(undefined);
      setNotice("");
      const address = email.trim().toLowerCase();
      if (members?.some(m => m.email.toLowerCase() === address)) {
        setError("Persona già invitata. Gestisci i permessi nell’elenco qui sotto.");
        return;
      }
      setBusy("find");
      try {
        const current = await db.appoSync.getState();
        if (current?.username === address) {
          setError("Sei già proprietario di questo quaderno.");
          return;
        }
        setFound(await db.appoSync.findAccount(address));
      } catch (e) {
        setError(friendly(e));
      } finally {
        setBusy(undefined);
      }
    };

    const invite = async () => {
      if (!found || busy || found.email !== email.trim().toLowerCase()) return;
      setError(undefined);
      setBusy("invite");
      try {
        await db.appoSync.shareJournal(found, role, name);
        setNotice(`Invito inviato a ${found.email}. La persona potrà accettarlo in Quaderni.`);
        setRole("read");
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
      if (next === "write" && !(await ConfirmDialog.show({
        title: `Consentire la modifica a ${member.email}?`,
        message: "La persona potrà creare, modificare ed eliminare contenuti del quaderno.",
        positiveButtonText: "Consenti modifica",
        negativeButtonText: "Annulla"
      }))) return;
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
        title="Condividi quaderno"
        description={`Invita una persona registrata e abilitata ad accedere a tutto il quaderno «${name}${JOURNAL_EXTENSION}». L’invito è privato.`}
        onClose={() => onClose(false)}
        negativeButton={{ text: "Chiudi", onClick: () => onClose(false) }}
        width={560}
      >
        <Flex sx={{ flexDirection: "column", gap: 1 }}>
          <Field
            id="share-email"
            label="Email della persona da invitare"
            type="email"
            autoFocus
            autoCapitalize="none"
            spellCheck={false}
            placeholder="name@example.com"
            disabled={!!busy}
            value={email}
            onChange={(e) => {
              setNotice(""); setError(undefined);
              setEmail(e.currentTarget.value);
              setFound(undefined);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && email.includes("@")) { e.preventDefault(); void find(); }
            }}
            sx={{ width: "100%", minWidth: 0 }}
          />
        </Flex>

        <Text variant="subBody" sx={{ display: "block", mt: 2 }}>
          Scegli il permesso per il nuovo invito.
        </Text>
        <Flex sx={{ gap: 1, mt: 1 }}>
          {(["read", "write"] as Role[]).map((r) => (
            <Button
              key={r}
              id={`share-role-${r}`}
              variant={role === r ? "accent" : "secondary"}
              aria-pressed={role === r}
              onClick={() => setRole(r)}
              sx={{ flex: 1, minHeight: 44, whiteSpace: "normal" }}
            >
              {ROLE_LABEL[r]}
            </Button>
          ))}
        </Flex>
        <Text variant="subBody" sx={{ display: "block", mt: 1 }}>
          {role === "read"
            ? "Può leggere il quaderno e ricevere gli aggiornamenti."
            : "Può leggere, creare, modificare ed eliminare contenuti."}
        </Text>

        {!found && <Button id="share-find" variant="accent" disabled={!!busy || !email.includes("@") || !members}
          sx={{width:"100%", minHeight:44, mt:2}} onClick={find}>
          {busy === "find" ? "Verifica in corso…" : "Verifica destinatario"}
        </Button>}
        {notice && <p role="status" style={{overflowWrap:"anywhere"}}>{notice}</p>}
        {found && (
          <Box
            id="share-found"
            sx={{
              mt: 2,
              p: 2,
              border: "1px solid",
              borderColor: "accent",
              borderRadius: "default",
              overflowWrap: "anywhere", bg: "shade"
            }}
          >
            <Text sx={{ display: "block", fontWeight: "bold" }}>
              Account abilitato · {found.email}
            </Text>
            <details style={{overflowWrap:"anywhere"}}><summary>Codice di sicurezza</summary>
            <Text variant="subBody" sx={{ display: "block", mt: 1 }}>
              Verifica il codice di sicurezza con la persona invitata.
              Può trovarlo nelle impostazioni di archiviazione e sincronizzazione.
            </Text>
            <Code value={found.code} /></details>
            <Button
              id="share-invite" sx={{width:"100%", minHeight:44, whiteSpace:"normal"}}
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
          Accessi e inviti ({members?.length ?? 0})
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
                  flexWrap: "wrap",
                  gap: 2,
                  p: 2,
                  border: "1px solid",
                  borderColor: "border",
                  borderRadius: "default"
                }}
              >
                <Account size={18} />
                <Box sx={{ flex: "1 1 180px", minWidth: 0 }}>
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
                <select
                  aria-label={`Permesso di ${m.email}`}
                  value={m.role}
                  disabled={!!busy}
                  onChange={(e) => void changeRole(m, e.target.value as Role)}
                  style={{ minHeight: 44, maxWidth: "100%", borderRadius: 6 }}
                >
                  <option value="read">{ROLE_LABEL.read}</option>
                  <option value="write">{ROLE_LABEL.write}</option>
                </select>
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
