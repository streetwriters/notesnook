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

import { ThemeUIStyleObject } from "@theme-ui/core";

const defaultVariant: ThemeUIStyleObject = {
  borderRadius: "radius2",
  border: "none",
  width: "auto",
  // mx: "2px",
  // outline: "1.5px solid var(--border)",
  fontFamily: "body",
  fontWeight: "body",
  fontSize: "body",
  color: "paragraph",
  background: "background-secondary",
  ":-webkit-autofill": {
    WebkitTextFillColor: "var(--paragraph)",
    caretColor: "var(--paragraph)",
    fontSize: "inherit"
  },
  ":focus": {
    outline: "2px solid var(--accent)"
  },
  ":hover:not(:focus)": {
    outline: "1.5px solid var(--accent)"
  },
  "::placeholder": {
    color: "placeholder !important"
  }
};

const borderless: ThemeUIStyleObject = {
  variant: "forms.input",
  outline: "none",
  boxShadow: "none",
  ":-webkit-autofill": {
    WebkitTextFillColor: "var(--paragraph)",
    caretColor: "var(--paragraph)",
    fontSize: "inherit"
  },
  ":focus": {
    bg: "var(--background-secondary)"
  },
  ":hover:not(:focus)": {
    outline: "var(--background-secondary)"
  },
  "::placeholder": {
    color: "placeholder"
  }
};

const clean: ThemeUIStyleObject = {
  variant: "forms.input",
  outline: "none",
  boxShadow: "none",
  ":focus": {
    boxShadow: "none"
  },
  ":hover:not(:focus)": {
    boxShadow: "none"
  }
};

const error: ThemeUIStyleObject = {
  variant: "forms.input",
  outline: "1px solid var(--border-error)",
  ":focus": {
    outline: "2px solid var(--border-error)"
  },
  ":hover:not(:focus)": {
    outline: "1px solid var(--border-error)"
  }
};

const bordered: ThemeUIStyleObject = {
  variant: "forms.input",
  bg: "transparent",
  border: "1px solid",
  borderColor: "border",
  borderRadius: "radius2"
};

/**
 * will eventually replace the default variant when redesign is completed
 */
const newInput: ThemeUIStyleObject = {
  height: "40px",
  px: "11px",
  py: 0,
  border: "1px solid",
  borderColor: "transparent",
  borderRadius: "radius2",
  outline: "none",
  fontFamily: "body",
  fontWeight: "body",
  fontSize: "body",
  color: "heading",
  bg: "background-secondary",
  ":-webkit-autofill": {
    WebkitTextFillColor: "var(--heading)",
    caretColor: "var(--heading)",
    fontSize: "inherit"
  },
  ":focus": {
    borderColor: "accent"
  },
  "::placeholder": {
    color: "placeholder-secondary"
  }
};

const newInputError: ThemeUIStyleObject = {
  ...newInput,
  borderColor: "border-error",
  ":focus": {
    borderColor: "border-error"
  }
};

const radio: ThemeUIStyleObject = {
  "input:focus ~ &": {
    backgroundColor: `border-secondary`
  }
};

export const inputVariants = {
  switch: {
    width: 28,
    height: 16,
    display: "flex",
    alignItems: "center",
    "& > div": {
      width: 12,
      height: 12
    },
    p: "2px !important",
    "input:checked ~ & > div": {
      transform: "translateX(100%)"
    }
  },
  input: defaultVariant,
  new_input: newInput,
  new_input_error: newInputError,
  borderless,
  error,
  clean,
  bordered,
  radio
};
