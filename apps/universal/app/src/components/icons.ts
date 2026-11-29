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

import { mdiIcon, svgIcon } from "./icon-factory";
import { svgs } from "./icon-svgs.generated";
import {
  mdiAccountOutline,
  mdiAlertCircle,
  mdiAlertCircleOutline,
  mdiAlertOctagonOutline,
  mdiAlertOutline,
  mdiAndroid,
  mdiApple,
  mdiAppleIos,
  mdiAppleSafari,
  mdiArrowCollapseHorizontal,
  mdiArrowCollapseRight,
  mdiArrowDown,
  mdiArrowExpandDown,
  mdiArrowTopRight,
  mdiArrowTopRightThick,
  mdiAttachment,
  mdiBackupRestore,
  mdiBellBadgeOutline,
  mdiBellCancelOutline,
  mdiBellOffOutline,
  mdiBellOutline,
  mdiBellPlusOutline,
  mdiBellRingOutline,
  mdiBillboard,
  mdiBomb,
  mdiBookEditOutline,
  mdiBookMultipleOutline,
  mdiBookPlusMultipleOutline,
  mdiBookRemoveOutline,
  mdiBookmarkOutline,
  mdiBookmarkRemoveOutline,
  mdiBroom,
  mdiBugOutline,
  mdiBullhorn,
  mdiCalendarBlank,
  mdiCalendarClockOutline,
  mdiCellphone,
  mdiCellphoneKey,
  mdiCellphoneLock,
  mdiChatQuestionOutline,
  mdiCheck,
  mdiCheckAll,
  mdiCheckCircle,
  mdiCheckCircleOutline,
  mdiCheckNetworkOutline,
  mdiCheckboxMultipleMarkedCircleOutline,
  mdiChevronDown,
  mdiChevronUp,
  mdiCircle,
  mdiCircleOutline,
  mdiClose,
  mdiCloseCircle,
  mdiCloseCircleOutline,
  mdiCloudCheckOutline,
  mdiCloudLockOutline,
  mdiCloudUploadOutline,
  mdiCodeBraces,
  mdiCogOutline,
  mdiConsoleLine,
  mdiCurrencyUsd,
  mdiDatabaseImportOutline,
  mdiDatabaseLockOutline,
  mdiDeleteForeverOutline,
  mdiDeleteSweepOutline,
  mdiDesktopClassic,
  mdiDeveloperBoard,
  mdiDotsHorizontal,
  mdiDotsVertical,
  mdiEmailCheckOutline,
  mdiEmailOutline,
  mdiEmoticonOutline,
  mdiExportVariant,
  mdiEyeOffOutline,
  mdiFileCabinet,
  mdiFileDocumentOutline,
  mdiFileImageOutline,
  mdiFileLockOutline,
  mdiFileMusicOutline,
  mdiFileOutline,
  mdiFilePdfBox,
  mdiFileVideoOutline,
  mdiFirefox,
  mdiFormTextarea,
  mdiFormTextbox,
  mdiFormTextboxPassword,
  mdiFormatBold,
  mdiFormatLineSpacing,
  mdiFormatListBulleted,
  mdiFormatTitle,
  mdiFullscreen,
  mdiFullscreenExit,
  mdiGavel,
  mdiGestureTapButton,
  mdiGithub,
  mdiGlasses,
  mdiGoogleChrome,
  mdiHarddisk,
  mdiHeadCogOutline,
  mdiHistory,
  mdiImage,
  mdiImageMultipleOutline,
  mdiInbox,
  mdiIncognito,
  mdiInformationOutline,
  mdiKeyOutline,
  mdiLanguageHtml5,
  mdiLightbulbOnOutline,
  mdiLink,
  mdiLinkOff,
  mdiLinkVariant,
  mdiLinkVariantOff,
  mdiLinux,
  mdiLockOpenOutline,
  mdiLoginVariant,
  mdiLogoutVariant,
  mdiMagnify,
  mdiMagnifyMinusOutline,
  mdiMagnifyPlusOutline,
  mdiMenu,
  mdiMessageLockOutline,
  mdiMicrosoftWindows,
  mdiMinusCircleOutline,
  mdiNetworkOffOutline,
  mdiNoteEditOutline,
  mdiNoteMultipleOutline,
  mdiNoteOutline,
  mdiNoteRemoveOutline,
  mdiNotebookOutline,
  mdiOpenInNew,
  mdiOrderAlphabeticalAscending,
  mdiOrderAlphabeticalDescending,
  mdiOrderNumericAscending,
  mdiOrderNumericDescending,
  mdiPaletteOutline,
  mdiPaletteSwatchOutline,
  mdiPencil,
  mdiPencilLockOutline,
  mdiPencilOutline,
  mdiPin,
  mdiPinOutline,
  mdiPound,
  mdiPrinterOutline,
  mdiProgressUpload,
  mdiPuzzleOutline,
  mdiRadar,
  mdiRecycle,
  mdiReddit,
  mdiRedoVariant,
  mdiRefresh,
  mdiRestore,
  mdiRocketLaunchOutline,
  mdiRotateLeft,
  mdiRotateRight,
  mdiSelectGroup,
  mdiServerSecurity,
  mdiShareVariantOutline,
  mdiShieldCheckOutline,
  mdiShieldLockOutline,
  mdiShieldOutline,
  mdiSort,
  mdiSortAscending,
  mdiSortDescending,
  mdiSpeedometer,
  mdiStarOutline,
  mdiSunglasses,
  mdiSync,
  mdiSyncOff,
  mdiTabPlus,
  mdiTagOutline,
  mdiTextBoxMultipleOutline,
  mdiThemeLightDark,
  mdiToggleSwitchOffOutline,
  mdiToggleSwitchOutline,
  mdiTune,
  mdiTwitter,
  mdiUndoVariant,
  mdiUpdate,
  mdiUploadOutline,
  mdiVectorLink,
  mdiViewHeadline,
  mdiViewSequentialOutline,
  mdiWeatherNight,
  mdiWeatherSunny,
  mdiWeb,
  mdiWindowClose,
  mdiYoutube
} from "@mdi/js";

export type { Icon, IconProps } from "./icon-factory";

export const NoteAdd = mdiIcon(mdiNoteEditOutline);
export const Note = mdiIcon(mdiNoteOutline);
export const NoteRemove = mdiIcon(mdiNoteRemoveOutline);
export const Notes = mdiIcon(mdiNoteMultipleOutline);
export const Notebooks = mdiIcon(mdiBookMultipleOutline);
export const Notebook2 = mdiIcon(mdiNotebookOutline);
export const ArrowDown = mdiIcon(mdiArrowDown);
export const ArrowTopRight = mdiIcon(mdiArrowTopRight);
export const Move = mdiIcon(mdiBookPlusMultipleOutline);
export const Topic = mdiIcon(mdiBookmarkOutline);
export const Alert = mdiIcon(mdiAlertOctagonOutline);
export const Vault = mdiIcon(mdiShieldOutline);
export const Unlock = mdiIcon(mdiLockOpenOutline);
export const StarOutline = mdiIcon(mdiStarOutline);
export const Circle = mdiIcon(mdiCircle);
export const CircleEmpty = mdiIcon(mdiCircleOutline);
export const Update = mdiIcon(mdiUpdate);
export const Check = mdiIcon(mdiCheck);
export const Cross = mdiIcon(mdiClose);
export const MoreVertical = mdiIcon(mdiDotsVertical);
export const MoreHorizontal = mdiIcon(mdiDotsHorizontal);
export const TopicRemove = mdiIcon(mdiBookmarkRemoveOutline);
export const NotebookRemove = mdiIcon(mdiBookRemoveOutline);
export const Search = mdiIcon(mdiMagnify);
export const TableOfContents = mdiIcon(mdiFormatListBulleted);
export const Menu = mdiIcon(mdiMenu);
export const Login = mdiIcon(mdiLoginVariant);
export const Signup = mdiIcon(mdiAccountOutline);
export const Logout = mdiIcon(mdiLogoutVariant);
export const FocusMode = mdiIcon(mdiGlasses);
export const NormalMode = mdiIcon(mdiSunglasses);
export const Settings = mdiIcon(mdiCogOutline);
export const Restore = mdiIcon(mdiRecycle);
export const Sync = mdiIcon(mdiSync);
export const SyncOff = mdiIcon(mdiSyncOff);
export const Export = mdiIcon(mdiExportVariant);
export const AddToNotebook = mdiIcon(mdiBookPlusMultipleOutline);
export const Expand = mdiIcon(mdiArrowExpandDown);
export const Shortcut = mdiIcon(mdiArrowTopRightThick);
export const Tag2 = mdiIcon(mdiPound);
export const Pin = mdiIcon(mdiPinOutline);
export const PinFilled = mdiIcon(mdiPin);
export const User = mdiIcon(mdiAccountOutline);
export const DarkMode = mdiIcon(mdiWeatherNight);
export const LightMode = mdiIcon(mdiWeatherSunny);
export const ThemeIcon = mdiIcon(mdiThemeLightDark);
export const Checkmark = mdiIcon(mdiCheck);
export const DoubleCheckmark = mdiIcon(mdiCheckAll);
export const CheckIntermediate = mdiIcon(mdiMinusCircleOutline);
export const CheckRemove = mdiIcon(mdiCloseCircleOutline);
export const CheckCircleOutline = mdiIcon(mdiCheckCircleOutline);
export const Properties = mdiIcon(mdiDotsVertical);
export const PDF = mdiIcon(mdiFilePdfBox);
export const Attachment = mdiIcon(mdiAttachment);
export const AttachmentError = mdiIcon(mdiAlertCircleOutline);
export const Write = mdiIcon(mdiPencilOutline);
export const HTML = mdiIcon(mdiLanguageHtml5);
export const Text = mdiIcon(mdiFormatTitle);
export const Success = mdiIcon(mdiCheckCircle);
export const Error = mdiIcon(mdiAlertCircle);
export const Warn = mdiIcon(mdiAlertOutline);
export const ToggleUnchecked = mdiIcon(mdiToggleSwitchOffOutline);
export const ToggleChecked = mdiIcon(mdiToggleSwitchOutline);
export const Backup = mdiIcon(mdiBackupRestore);
export const Buy = mdiIcon(mdiCurrencyUsd);
export const Edit = mdiIcon(mdiPencil);
export const Undo = mdiIcon(mdiUndoVariant);
export const Redo = mdiIcon(mdiRedoVariant);
export const Filter = mdiIcon(mdiTune);
export const ChevronDown = mdiIcon(mdiChevronDown);
export const ChevronUp = mdiIcon(mdiChevronUp);
export const SortAsc = mdiIcon(mdiSortAscending);
export const SortDesc = mdiIcon(mdiSortDescending);
export const Fullscreen = mdiIcon(mdiFullscreen);
export const ExitFullscreen = mdiIcon(mdiFullscreenExit);
export const Announcement = mdiIcon(mdiBullhorn);
export const Publish = mdiIcon(mdiCloudUploadOutline);
export const Colors = mdiIcon(mdiPaletteOutline);
export const Published = mdiIcon(mdiCloudCheckOutline);
export const Refresh = mdiIcon(mdiRefresh);
export const InternalLink = mdiIcon(mdiLink);
export const Select = mdiIcon(mdiCheckboxMultipleMarkedCircleOutline);
export const NotebookEdit = mdiIcon(mdiBookEditOutline);
export const DeleteForver = mdiIcon(mdiDeleteForeverOutline);
export const Monographs = mdiIcon(mdiTextBoxMultipleOutline);
export const Rocket = mdiIcon(mdiRocketLaunchOutline);
export const Share = mdiIcon(mdiShareVariantOutline);
export const Password = mdiIcon(mdiFormTextboxPassword);
export const Destruct = mdiIcon(mdiBomb);
export const CompactView = mdiIcon(mdiViewHeadline);
export const DetailedView = mdiIcon(mdiViewSequentialOutline);
export const MailCheck = mdiIcon(mdiEmailCheckOutline);
export const Discord = mdiIcon(`m22 24l-5.25-5l.63 2H4.5A2.5 2.5 0 0 1 2 18.5v-15A2.5 2.5 0 0 1 4.5 1h15A2.5 2.5 0 0 1 22 3.5V24M12 6.8c-2.68 0-4.56 1.15-4.56 1.15c1.03-.92 2.83-1.45 2.83-1.45l-.17-.17c-1.69.03-3.22 1.2-3.22 1.2c-1.72 3.59-1.61 6.69-1.61 6.69c1.4 1.81 3.48 1.68 3.48 1.68l.71-.9c-1.25-.27-2.04-1.38-2.04-1.38S9.3 14.9 12 14.9s4.58-1.28 4.58-1.28s-.79 1.11-2.04 1.38l.71.9s2.08.13 3.48-1.68c0 0 .11-3.1-1.61-6.69c0 0-1.53-1.17-3.22-1.2l-.17.17s1.8.53 2.83 1.45c0 0-1.88-1.15-4.56-1.15m-2.07 3.79c.65 0 1.18.57 1.17 1.27c0 .69-.52 1.27-1.17 1.27c-.64 0-1.16-.58-1.16-1.27c0-.7.51-1.27 1.16-1.27m4.17 0c.65 0 1.17.57 1.17 1.27c0 .69-.52 1.27-1.17 1.27c-.64 0-1.16-.58-1.16-1.27c0-.7.51-1.27 1.16-1.27Z`);
export const Twitter = mdiIcon(mdiTwitter);
export const Github = mdiIcon(mdiGithub);
export const Reddit = mdiIcon(mdiReddit);
export const Dismiss = mdiIcon(mdiClose);
export const File = mdiIcon(mdiFileOutline);
export const Print = mdiIcon(mdiPrinterOutline);
export const ImageDownload = mdiIcon(mdiImage);
export const Billboard = mdiIcon(mdiBillboard);
export const Cellphone = mdiIcon(mdiCellphone);
export const CellphoneLock = mdiIcon(mdiCellphoneLock);
export const ConsoleLine = mdiIcon(mdiConsoleLine);
export const FileLock = mdiIcon(mdiFileLockOutline);
export const ShieldLock = mdiIcon(mdiShieldLockOutline);
export const ImageMultiple = mdiIcon(mdiImageMultipleOutline);
export const Harddisk = mdiIcon(mdiHarddisk);
export const FileCabinet = mdiIcon(mdiFileCabinet);
export const Emoticon = mdiIcon(mdiEmoticonOutline);
export const Bold = mdiIcon(mdiFormatBold);
export const EncryptedBackup = mdiIcon(mdiDatabaseLockOutline);
export const Accent = mdiIcon(mdiPaletteSwatchOutline);

export const Ios = mdiIcon(mdiAppleIos);
export const Android = mdiIcon(mdiAndroid);
export const Windows = mdiIcon(mdiMicrosoftWindows);
export const Linux = mdiIcon(mdiLinux);
export const MacOs = mdiIcon(mdiApple);
export const Chrome = mdiIcon(mdiGoogleChrome);
export const Firefox = mdiIcon(mdiFirefox);
export const Safari = mdiIcon(mdiAppleSafari);

export const Embed = mdiIcon(mdiYoutube);
export const Anonymous = mdiIcon(mdiIncognito);
export const CloudLock = mdiIcon(mdiCloudLockOutline);
export const Timebomb = mdiIcon(mdiBomb);
export const Issue = mdiIcon(mdiBugOutline);
export const ShortcutLink = mdiIcon(mdiLinkVariant);
export const RemoveShortcutLink = mdiIcon(mdiLinkVariantOff);
export const Offline = mdiIcon(mdiNetworkOffOutline);
export const Online = mdiIcon(mdiCheckNetworkOutline);
export const Readonly = mdiIcon(mdiPencilLockOutline);

export const SortBy = mdiIcon(mdiSort);
export const GroupBy = mdiIcon(mdiSelectGroup);
export const OrderAtoZ = mdiIcon(mdiOrderAlphabeticalAscending);
export const OrderZtoA = mdiIcon(mdiOrderAlphabeticalDescending);
export const OrderOldestNewest = mdiIcon(mdiOrderNumericDescending);
export const OrderNewestOldest = mdiIcon(mdiOrderNumericAscending);
export const Saved = mdiIcon(mdiCheckAll);
export const NotSaved = mdiIcon(mdiClose);

export const MfaAuthenticator = mdiIcon(mdiCellphoneKey);
export const MfaEmail = mdiIcon(mdiEmailOutline);
export const MfaRecoveryCode = mdiIcon(mdiRestore);
export const MfaSms = mdiIcon(mdiMessageLockOutline);
export const MfaEnabled = mdiIcon(mdiShieldCheckOutline);
export const Reupload = mdiIcon(mdiProgressUpload);
export const Rename = mdiIcon(mdiFormTextbox);
export const Uploaded = mdiIcon(mdiCloudCheckOutline);
export const Uploading = mdiIcon(mdiUploadOutline);
export const References = mdiIcon(mdiVectorLink);
export const Codeblock = mdiIcon(mdiCodeBraces);
export const Resize = mdiIcon(mdiArrowCollapseHorizontal);
export const Performance = mdiIcon(mdiSpeedometer);
export const Date = mdiIcon(mdiCalendarClockOutline);
export const LineSpacing = mdiIcon(mdiFormatLineSpacing);
export const Extension = mdiIcon(mdiPuzzleOutline);

export const Reminders = mdiIcon(mdiBellRingOutline);
export const Reminder = mdiIcon(mdiBellOutline);
export const ReminderOff = mdiIcon(mdiBellCancelOutline);
export const AddReminder = mdiIcon(mdiBellPlusOutline);
export const Silent = mdiIcon(mdiBellOffOutline);
export const Loud = mdiIcon(mdiBellRingOutline);
export const CustomToolbar = mdiIcon(mdiGestureTapButton);

export const EditorNormalWidth = mdiIcon(`M4 20q-.825 0-1.412-.587Q2 18.825 2 18V6q0-.825.588-1.412Q3.175 4 4 4h16q.825 0 1.413.588Q22 5.175 22 6v12q0 .825-.587 1.413Q20.825 20 20 20Zm0-2h2V6H4v12Zm4 0h8V6H8Zm10 0h2V6h-2ZM8 6v12Z`);
export const EditorFullWidth = mdiIcon(`M4 20q-.825 0-1.412-.587Q2 18.825 2 18V6q0-.825.588-1.412Q3.175 4 4 4h16q.825 0 1.413.588Q22 5.175 22 6v12q0 .825-.587 1.413Q20.825 20 20 20Zm0-2h1V6H4v12Zm3 0h10V6H7Zm12 0h1V6h-1ZM7 6v12Z`);
export const Suggestion = mdiIcon(mdiLightbulbOnOutline);

export const FileImage = mdiIcon(mdiFileImageOutline);
export const FilePDF = mdiIcon(`M14 2l6 6v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8m4 18V9h-5V4H6v16h12m-7.08-7.69c-.24-.77-.77-3.23.63-3.27c1.4-.04.48 3.12.48 3.12c.39 1.49 2.02 2.56 2.02 2.56c.5-.15 3.35-.48 2.95 1c-.43 1.48-3.5.09-3.5.09c-1.95.14-3.41.66-3.41.66c-1.13 2.11-2.45 3.03-2.99 2.14c-.67-1.11 2.13-2.54 2.13-2.54c1.45-2.35 1.67-3.72 1.69-3.76m.65.84c-.4 1.3-1.2 2.69-1.2 2.69c.85-.34 2.71-.73 2.71-.73c-1.14-1-1.49-1.95-1.51-1.96m3.14 2.17s1.75.65 1.79.39c.07-.27-1.33-.51-1.79-.39m-5.66 1.49c-.77.3-1.51 1.58-1.33 1.58c.18.01.91-.6 1.33-1.58m2.52-5.55c0-.05.43-1.68 0-1.73c-.3-.03-.01 1.69 0 1.73z`);
export const FileDocument = mdiIcon(mdiFileDocumentOutline);
export const FileVideo = mdiIcon(mdiFileVideoOutline);
export const FileAudio = mdiIcon(mdiFileMusicOutline);
export const FileGeneral = mdiIcon(mdiFileOutline);
export const FileWebClip = mdiIcon(mdiWeb);
export const Unlink = mdiIcon(mdiLinkOff);
export const ZoomIn = mdiIcon(mdiMagnifyPlusOutline);
export const ZoomOut = mdiIcon(mdiMagnifyMinusOutline);
export const RotateCW = mdiIcon(mdiRotateRight);
export const RotateACW = mdiIcon(mdiRotateLeft);
export const Reset = mdiIcon(mdiRestore);

export const Account = mdiIcon(mdiAccountOutline);
export const PasswordAndAuth = mdiIcon(mdiKeyOutline);
export const Appearance = mdiIcon(mdiPaletteSwatchOutline);
export const Import = mdiIcon(mdiDatabaseImportOutline);
export const Privacy = mdiIcon(mdiEyeOffOutline);
export const Developer = mdiIcon(mdiDeveloperBoard);
export const About = mdiIcon(mdiInformationOutline);
export const Behaviour = mdiIcon(mdiHeadCogOutline);
export const Editor = mdiIcon(mdiFormTextarea);
export const Documentation = mdiIcon(mdiFileDocumentOutline);
export const Legal = mdiIcon(mdiGavel);
export const Desktop = mdiIcon(mdiDesktopClassic);
export const Notification = mdiIcon(mdiBellBadgeOutline);
export const Servers = mdiIcon(mdiServerSecurity);
export const Calendar = mdiIcon(mdiCalendarBlank);

export const WindowMinimize = mdiIcon("M4 20v-2h16v2H4Z");
export const WindowMaximize = mdiIcon("M4 20V4h16v16Zm2-2h12V6H6ZM6 6v12Z");
export const WindowRestore = mdiIcon("M8 16V4h12v12Zm2-2h8V6h-8Zm-6 6V8.525h2V18h9.475v2Zm6-6V6v8Z");
export const WindowClose = mdiIcon(mdiWindowClose);
export const ClearCache = mdiIcon(mdiBroom);
export const OpenInNew = mdiIcon(mdiOpenInNew);
export const Coupon = mdiIcon(mdiTagOutline);
export const Support = mdiIcon(mdiChatQuestionOutline);
export const NewTab = mdiIcon(mdiTabPlus);
export const Radar = mdiIcon(mdiRadar);

export const LinkedTo = mdiIcon(mdiVectorLink);
export const ReferencedIn = mdiIcon(mdiLink);
export const SessionHistory = mdiIcon(mdiHistory);
export const ColorRemove = mdiIcon(mdiCloseCircleOutline);
export const ExpandSidebar = mdiIcon(mdiArrowCollapseRight);
export const HamburgerMenu = mdiIcon(mdiMenu);
export const Inbox = mdiIcon(mdiInbox);
export const ClearTrash = mdiIcon(mdiDeleteSweepOutline);
export const CloseCircle = mdiIcon(mdiCloseCircle);

export const CheckSvgIcon = svgIcon(svgs["check"]);
export const Home = svgIcon(svgs["home"]);
export const Notebook = svgIcon(svgs["bookmark"]);
export const Tag = svgIcon(svgs["shopping-mode"]);
export const FileText = svgIcon(svgs["file-text"]);
export const Checks = svgIcon(svgs["checks"]);
export const Star = svgIcon(svgs["star"]);
export const Bell = svgIcon(svgs["bell"]);
export const BookOpen = svgIcon(svgs["book-open"]);
export const Archive = svgIcon(svgs["archive"]);
export const Plus = svgIcon(svgs["plus"]);
export const PasswordInvisible = svgIcon(svgs["eye-open"]);
export const PasswordVisible = svgIcon(svgs["eye-closed"]);
export const Chat = svgIcon(svgs["chat"]);
export const Email = svgIcon(svgs["envelope-simple"]);
export const RecoveryCode = svgIcon(svgs["lock-simple"]);
export const ChevronRight = svgIcon(svgs["chevron-right"]);
export const CaretDown = svgIcon(svgs["chevron-down"]);
export const Clock = svgIcon(svgs["clock"]);
export const ClockCounterClockwise = svgIcon(svgs["clock-counter-clockwise"]);
export const Warning = svgIcon(svgs["warning-circle"]);
export const Cloud = svgIcon(svgs["cloud"]);
export const DeviceMobileCamera = svgIcon(svgs["device-mobile-camera"]);
export const FileDoc = svgIcon(svgs["file"]);
export const Picture = svgIcon(svgs["image"]);
export const ArrowRight = svgIcon(svgs["arrow-right"]);
export const CheckCircle = svgIcon(svgs["check-circle"]);
export const CheckIcon = svgIcon(svgs["check"]);
export const KeyIcon = svgIcon(svgs["key"]);
export const Trash = svgIcon(svgs["trash"]);
export const RecoveryKeyShieldCheck = svgIcon(svgs["recovery-key-shield-check"]);
export const Copy = svgIcon(svgs["copy"]);
export const BoxArrowDown = svgIcon(svgs["box-arrow-down"]);
export const Download = svgIcon(svgs["download-simple"]);
export const FloppyDisk = svgIcon(svgs["floppy-disk"]);
export const Sliders = svgIcon(svgs["sliders"]);
export const Funnel = svgIcon(svgs["funnel"]);
export const NoteCalendar = svgIcon(svgs["calendar"]);
export const NotePin = svgIcon(svgs["pin"]);
export const NoteFavorite = svgIcon(svgs["star-filled"]);
export const NoteReadonly = svgIcon(svgs["pencil-simple-slash"]);
export const NoteLink = svgIcon(svgs["link"]);
export const NoteBell = svgIcon(svgs["bell-note"]);
export const NoteExpiry = svgIcon(svgs["bomb"]);
export const SearchIcon = svgIcon(svgs["search"]);
export const ViewList = svgIcon(svgs["view-list"]);
export const PencilSimple = svgIcon(svgs["pencil-simple"]);
export const CaretRight = svgIcon(svgs["caret-right"]);
export const LinkSimple = svgIcon(svgs["link-simple"]);
export const LinkBreak = svgIcon(svgs["link-break"]);
export const Question = svgIcon(svgs["question"]);
export const ShieldCheck = svgIcon(svgs["shield-check"]);
export const CalendarBlank = svgIcon(svgs["calendar-blank"]);
export const Prohibit = svgIcon(svgs["prohibit"]);
export const HandCoins = svgIcon(svgs["hand-coins"]);
export const ArrowUp = svgIcon(svgs["arrow-up"]);
export const Lightning = svgIcon(svgs["lightning"]);
export const ArrowLeft = svgIcon(svgs["arrow-left"]);
export const CheckCircleSuccess = svgIcon(svgs["check-circle-success"]);
export const Info = svgIcon(svgs["info"]);
export const Palette = svgIcon(svgs["palette"]);
export const Tabs = svgIcon(svgs["tabs"]);
export const Printer = svgIcon(svgs["printer"]);
export const CloudArrowUp = svgIcon(svgs["cloud-arrow-up"]);
export const Upload = svgIcon(svgs["upload"]);
export const LinkHorizontal = svgIcon(svgs["format-link-simple-horizontal"]);
export const Duplicate = svgIcon(svgs["copy-simple"]);
export const CloudSlash = svgIcon(svgs["cloud-slash"]);
export const Hourglass = svgIcon(svgs["hourglass"]);
export const ArrowSquareOut = svgIcon(svgs["arrow-square-out"]);
export const ClockClockwise = svgIcon(svgs["clock-clockwise"]);
export const Backspace = svgIcon(svgs["backspace"]);
export const FilePdf = svgIcon(svgs["file-pdf"]);
export const Markdown = svgIcon(svgs["markdown"]);
export const FileHtml = svgIcon(svgs["file-html"]);
export const TextAa = svgIcon(svgs["text-aa"]);
export const SelectAll = svgIcon(svgs["select-all"]);
export const SortAscending = svgIcon(svgs["sort-ascending"]);
export const OrderAlphabeticalAscending = svgIcon(svgs["order-alphabetical-ascending"]);
export const OrderAlphabeticalDescending = svgIcon(svgs["order-alphabetical-descending"]);
export const OrderNumericAscending = svgIcon(svgs["order-numeric-ascending"]);
export const OrderNumericDescending = svgIcon(svgs["order-numeric-descending"]);
export const ArrowCounterClockwise = svgIcon(svgs["arrow-counter-clockwise"]);
export const House = svgIcon(svgs["house"]);
export const Ellipse = svgIcon(svgs["ellipse"]);
export const ArrowsInCardinal = svgIcon(svgs["arrows-in-cardinal"]);
export const MoonStars = svgIcon(svgs["moon-stars"]);
export const GearSix = svgIcon(svgs["gear-six"]);
export const SignOut = svgIcon(svgs["sign-out"]);
export const SignIn = svgIcon(svgs["sign-in"]);
export const UserProfileIcon = svgIcon(svgs["user"]);
export const List = svgIcon(svgs["list"]);
export const CalendarDots = svgIcon(svgs["calendar-dots"]);
export const Close = svgIcon(svgs["close"]);
export const CaretLeft = svgIcon(svgs["caret-left"]);
export const SquaresFour = svgIcon(svgs["squares-four"]);
export const Table = svgIcon(svgs["table"]);
export const SpellCheck = svgIcon(svgs["spellcheck"]);
export const Loading = svgIcon(svgs["circle-notch"], true);
export const Pro = svgIcon(svgs["crown-simple"]);
export const LeftPanelClose = svgIcon(svgs["left-panel-close"]);
export const LeftPanelOpen = svgIcon(svgs["left-panel-open"]);
export const Command = svgIcon(svgs["command"]);
export const PencilSimpleSlash = svgIcon(svgs["pencil-simple-slash"]);
export const Minus = svgIcon(svgs["minus"]);
export const CopySimple = svgIcon(svgs["copy-simple"]);
export const PushPinSimple = svgIcon(svgs["push-pin-simple"]);
export const Lock = svgIcon(svgs["lock-simple"]);
export const LockOpen = svgIcon(svgs["lock-simple-open"]);
export const MagnifyingGlass = svgIcon(svgs["magnifying-glass"]);
export const DotsThree = svgIcon(svgs["dots-three"]);
export const CloudCheck = svgIcon(svgs["cloud-check"]);
export const ScanDelete = svgIcon(svgs["scan-delete"]);
export const Checkbox = svgIcon(svgs["checkbox"]);
export const CheckboxUnchecked = svgIcon(svgs["checkbox-unchecked"]);
export const BellPlus = svgIcon(svgs["bell-plus"]);
export const BellSimpleSlash = svgIcon(svgs["bell-simple-slash"]);
export const Vibrate = svgIcon(svgs["vibrate"]);
export const ArrowsClockwise = svgIcon(svgs["arrows-clockwise"]);
export const CheckSquare = svgIcon(svgs["check-square"]);
export const SidebarSimple = svgIcon(svgs["sidebar-simple"]);
export const Eyeglasses = svgIcon(svgs["eyeglasses"]);
export const EditorMargins = svgIcon(svgs["editor-margins"]);
export const SyncError = svgIcon(svgs["sync-error"]);
export const CornersOut = svgIcon(svgs["corners-out"]);
export const MobileLock = svgIcon(svgs["mobile-lock"]);
export const CornersIn = svgIcon(svgs["corners-in"]);
export const EyeglassesEmpty = svgIcon(svgs["eyeglasses-empty"]);
export const Asterisk = svgIcon(svgs["asterisk"]);
export const SyncDisabled = svgIcon(svgs["sync-disabled"]);
export const WarningOctagon = svgIcon(svgs["warning-octagon"]);
export const CheckboxRemove = svgIcon(svgs["checkbox-remove"]);
export const SunDim = svgIcon(svgs["sun-dim"]);
export const ArrowUpRight = svgIcon(svgs["arrow-up-right"]);
export const ArrowDownLeft = svgIcon(svgs["arrow-down-left"]);
export const PaperclipHorizontal = svgIcon(svgs["paperclip-horizontal"]);
export const ArrowBendUpLeft = svgIcon(svgs["arrow-bend-up-left"]);
export const ArrowBendUpRight = svgIcon(svgs["arrow-bend-up-right"]);
