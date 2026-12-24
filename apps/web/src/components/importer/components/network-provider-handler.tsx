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

import {
  INetworkProvider,
  ProviderSettings,
  transform
} from "@notesnook-importer/core";
import { Flex } from "@theme-ui/components";
import { Button } from "@notesnook/ui";
import { xxhash64 } from "hash-wasm";
import { useRef, useState } from "react";
import { importNote } from "../../../utils/importer";
import { LogMessage } from "./logs-box";
import { ImportProgress } from "./import-progress";
import { ImportResult } from "./import-result";
import { TransformResult } from "../types";
import { strings } from "@notesnook/intl";
import { CardTitle } from "../../../dialogs/settings/components/card-title";

type NetworkProviderHandlerProps = {
  provider: INetworkProvider<ProviderSettings>;
  result?: TransformResult;
  onTransformFinished: (result: TransformResult) => void;
  onReset: () => void;
};

type Progress = {
  total: number;
  done: number;
};

function getProviderSettings(
  provider: INetworkProvider<ProviderSettings>,
  settings: ProviderSettings
) {
  return settings;
}

export function NetworkProviderHandler(props: NetworkProviderHandlerProps) {
  const { provider, result, onTransformFinished, onReset } = props;
  const [totalNoteCount, setTotalNoteCount] = useState(0);
  const [currentNote, setCurrentNote] = useState<string>();
  const [_, setCounter] = useState<number>(0);
  const logs = useRef<LogMessage[]>([]);

  async function onStartImport() {
    let totalNotes = 0;
    const settings = getProviderSettings(provider, {
      clientType: "browser",
      hasher: { type: "xxh64", hash: xxhash64 },
      storage: {
        clear: async () => undefined,
        get: async () => [],
        write: async (data) => {
          setCurrentNote(data.title);
          logs.current.push({
            type: "info",
            date: Date.now(),
            text: `Pushing ${data.title} into database`
          });

          await importNote(data);
        },
        iterate: async function* () {
          return null;
        }
      },
      log: (message) => {
        logs.current.push({
          type: "info",
          date: message.date,
          text: message.text
        });
        setCounter((s) => ++s);
      },
      reporter: () => {
        setTotalNoteCount(++totalNotes);
      }
    });
    if (!settings) return;

    setTotalNoteCount(0);

    const errors = await transform(provider, settings);
    console.log(errors);
    onTransformFinished({
      totalNotes,
      errors
    });
  }

  if (result) {
    return (
      <ImportResult
        result={result}
        provider={provider}
        logs={logs.current}
        onReset={onReset}
      />
    );
  }

  if (totalNoteCount) {
    return (
      <ImportProgress
        notesCount={totalNoteCount}
        currentNote={currentNote}
        logs={logs.current}
      />
    );
  }

  return (
    <Flex variant="card">
      <CardTitle title={strings.connectYourAccount(provider.name)}>
        {strings.checkOutOurStepByStepGuideOn()}{" "}
        <a href={provider.helpLink} target="_blank" rel="noreferrer">
          {strings.howToImportFrom(provider.name)}
        </a>
      </CardTitle>
      <Button
        variant="new_accent"
        onClick={onStartImport}
        sx={{ alignSelf: "flex-start" }}
      >
        {strings.startImporting()}
      </Button>
    </Flex>
  );
}
