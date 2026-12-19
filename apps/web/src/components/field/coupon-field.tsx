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

import { KeyboardEvent } from "react";
import { Button } from "@notesnook/ui";
import { strings } from "@notesnook/intl";
import { FieldBox } from "./field-box";
import { Coupon, Loading } from "../icons";

type CouponFieldProps = {
  value: string;
  appliedCode?: string;
  loading?: boolean;
  onChange: (value: string) => void;
  onApply: (code: string) => void;
  onRemove: () => void;
};

export function CouponField(props: CouponFieldProps) {
  const { value, appliedCode, loading, onChange, onApply, onRemove } = props;
  const code = value.trim();

  return (
    <FieldBox
      appearance="outlined"
      placeholder={strings.enterCouponCode()}
      value={appliedCode ?? value}
      disabled={!!appliedCode}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
        if (e.key === "Enter" && code) onApply(code);
      }}
      before={<Coupon size={15} color="icon" sx={{ flexShrink: 0 }} />}
      after={
        <Button
          type="button"
          variant="new_accent"
          data-test-id={
            appliedCode ? "remove-coupon-button" : "apply-coupon-button"
          }
          disabled={loading || (!appliedCode && !code)}
          onClick={() => (appliedCode ? onRemove() : onApply(code))}
          sx={{
            flexShrink: 0,
            fontSize: "sm",
            fontWeight: "bold",
            p: "spacing6",
            borderRadius: "radius2"
          }}
        >
          {loading ? (
            <Loading size={15} />
          ) : appliedCode ? (
            strings.remove()
          ) : (
            strings.apply()
          )}
        </Button>
      }
    />
  );
}
