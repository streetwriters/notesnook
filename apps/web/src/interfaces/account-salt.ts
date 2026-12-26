const APP_SALT = "oVzKtazBo7d8sb7TBvY9jw";
export const accountSalt = (value: string) => APP_SALT + value;
