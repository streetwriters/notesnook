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

import { Theme } from "@notesnook/theme";
import { Flex, FlexProps } from "@theme-ui/components";
import { SchemeColors } from "@notesnook/theme";
import EyeSlashSvg from "@notesnook/icons/eye-slash.svg?react";
import EyeOpen from "@notesnook/icons/eye-open.svg?react";
import ChatIcon from "@notesnook/icons/chat.svg?react";
import EnvelopeSimple from "@notesnook/icons/envelope-simple.svg?react";
import LockSimple from "@notesnook/icons/lock-simple.svg?react";
import CaretRightSvg from "@notesnook/icons/caret-right.svg?react";
import CaretDownSvg from "@notesnook/icons/caret-down.svg?react";
import ClockIcon from "@notesnook/icons/clock.svg?react";
import ClockCounterClockwiseIcon from "@notesnook/icons/clock-counter-clockwise.svg?react";
import WarningCircle from "@notesnook/icons/warning-circle.svg?react";
import CloudSvg from "@notesnook/icons/cloud.svg?react";
import ShieldCheckSvg from "@notesnook/icons/shield-check.svg?react";
import DeviceMobileCameraSvg from "@notesnook/icons/device-mobile-camera.svg?react";
import FileSvg from "@notesnook/icons/file.svg?react";
import ImageSvg from "@notesnook/icons/image.svg?react";
import ArrowRightSvg from "@notesnook/icons/arrow-right.svg?react";
import CheckCircleSvg from "@notesnook/icons/check-circle.svg?react";
import CheckSvg from "@notesnook/icons/check.svg?react";
import KeySvg from "@notesnook/icons/key.svg?react";
import CopySimpleSvg from "@notesnook/icons/copy-simple.svg?react";
import ArchiveSvg from "@notesnook/icons/archive.svg?react";
import DownloadIcon from "@notesnook/icons/download-simple.svg?react";
import FloppyDiskIcon from "@notesnook/icons/floppy-disk.svg?react";
import HouseSvg from "@notesnook/icons/house.svg?react";
import BookSvg from "@notesnook/icons/book.svg?react";
import PencilSimpleSvg from "@notesnook/icons/pencil-simple.svg?react";
import HashSvg from "@notesnook/icons/hash.svg?react";
import FileTextSvg from "@notesnook/icons/file-text.svg?react";
import ChecksSvg from "@notesnook/icons/checks.svg?react";
import StarSvg from "@notesnook/icons/star.svg?react";
import PlusSvg from "@notesnook/icons/plus.svg?react";
import FunnelSvg from "@notesnook/icons/funnel.svg?react";
import SlidersHorizontalSvg from "@notesnook/icons/sliders-horizontal.svg?react";
import BellSvg from "@notesnook/icons/bell.svg?react";
import CalendarDotsSvg from "@notesnook/icons/calendar-dots.svg?react";
import NotePinSvg from "@notesnook/icons/pin.svg?react";
import NoteFavoriteSvg from "@notesnook/icons/star-filled.svg?react";
import NoteReadonlySvg from "@notesnook/icons/pencil-simple-slash.svg?react";
import FormatLinkSimpleHorizontalSvg from "@notesnook/icons/format-link-simple-horizontal.svg?react";
import NoteBellSvg from "@notesnook/icons/bell-note.svg?react";
import NoteExpirySvg from "@notesnook/icons/bomb.svg?react";
import MagnifyingGlassSvg from "@notesnook/icons/magnifying-glass.svg?react";
import RowsSvg from "@notesnook/icons/rows.svg?react";
import LinkBreakSvg from "@notesnook/icons/link-break.svg?react";
import QuestionSvg from "@notesnook/icons/question.svg?react";
import ProhibitSvg from "@notesnook/icons/prohibit.svg?react";
import HandCoinsSvg from "@notesnook/icons/hand-coins.svg?react";
import ArrowUpSvg from "@notesnook/icons/arrow-up.svg?react";
import LightningSvg from "@notesnook/icons/lightning.svg?react";
import ArrowLeftSvg from "@notesnook/icons/arrow-left.svg?react";
import InfoSvg from "@notesnook/icons/info.svg?react";
import BookOpenSvg from "@notesnook/icons/book-open.svg?react";
import TrashSimpleSvg from "@notesnook/icons/trash-simple.svg?react";
import PaletteSvg from "@notesnook/icons/palette.svg?react";
import TabsSvg from "@notesnook/icons/tabs.svg?react";
import PrinterSvg from "@notesnook/icons/printer.svg?react";
import CloudArrowUpSvg from "@notesnook/icons/cloud-arrow-up.svg?react";
import UploadSvg from "@notesnook/icons/upload.svg?react";
import CloudSlashSvg from "@notesnook/icons/cloud-slash.svg?react";
import HourglassSvg from "@notesnook/icons/hourglass.svg?react";
import ArrowSquareOutSvg from "@notesnook/icons/arrow-square-out.svg?react";
import BackspaceSvg from "@notesnook/icons/backspace.svg?react";
import FilePdfSvg from "@notesnook/icons/file-pdf.svg?react";
import MarkdownSvg from "@notesnook/icons/markdown.svg?react";
import FileHtmlSvg from "@notesnook/icons/file-html.svg?react";
import TextAaSvg from "@notesnook/icons/text-aa.svg?react";
import SelectAllSvg from "@notesnook/icons/select-all.svg?react";
import SortAscendingSvg from "@notesnook/icons/sort-ascending.svg?react";
import LettersAzSvg from "@notesnook/icons/letters-az.svg?react";
import LettersZaSvg from "@notesnook/icons/letters-za.svg?react";
import ArrowsDownUpSvg from "@notesnook/icons/arrows-down-up.svg?react";
import ArrowCounterClockwiseSvg from "@notesnook/icons/arrow-counter-clockwise.svg?react";
import EllipseSvg from "@notesnook/icons/ellipse.svg?react";
import FolderArrowSvg from "@notesnook/icons/folder-arrow.svg?react";
import MoonStarsSvg from "@notesnook/icons/moon-stars.svg?react";
import GearSixSvg from "@notesnook/icons/gear-six.svg?react";
import SignOutSvg from "@notesnook/icons/sign-out.svg?react";
import SignInSvg from "@notesnook/icons/sign-in.svg?react";
import UserSvg from "@notesnook/icons/user.svg?react";
import ListSvg from "@notesnook/icons/list.svg?react";
import CloseSvg from "@notesnook/icons/close.svg?react";
import CaretLeftSvg from "@notesnook/icons/caret-left.svg?react";
import SquaresFourSvg from "@notesnook/icons/squares-four.svg?react";
import TableSvg from "@notesnook/icons/table.svg?react";
import SpellCheckSvg from "@notesnook/icons/spellcheck.svg?react";
import CircleNotchSvg from "@notesnook/icons/circle-notch.svg?react";
import CrownSvg from "@notesnook/icons/crown-simple.svg?react";
import LeftPanelCloseSvg from "@notesnook/icons/left-panel-close.svg?react";
import LeftPanelOpenSvg from "@notesnook/icons/left-panel-open.svg?react";
import CommandSvg from "@notesnook/icons/command.svg?react";
import MinusSvg from "@notesnook/icons/minus.svg?react";
import LockOpenSvg from "@notesnook/icons/lock-simple-open.svg?react";
import DotsThreeSvg from "@notesnook/icons/dots-three.svg?react";
import CloudCheckSvg from "@notesnook/icons/cloud-check.svg?react";
import ScanDeleteSvg from "@notesnook/icons/scan-delete.svg?react";
import CheckboxSvg from "@notesnook/icons/checkbox.svg?react";
import CheckboxUncheckedSvg from "@notesnook/icons/checkbox-unchecked.svg?react";
import CheckboxIntermediateSvg from "@notesnook/icons/checkbox-intermediate.svg?react";
import BellPlusSvg from "@notesnook/icons/bell-plus.svg?react";
import VibrateSvg from "@notesnook/icons/vibrate.svg?react";
import ArrowsClockwiseSvg from "@notesnook/icons/arrows-clockwise.svg?react";
import ArrowClockwiseSvg from "@notesnook/icons/arrow-clockwise.svg?react";
import MagnifyingGlassMinusSvg from "@notesnook/icons/magnifying-glass-minus.svg?react";
import BellSimpleSlashSvg from "@notesnook/icons/bell-simple-slash.svg?react";
import CheckSquareSvg from "@notesnook/icons/check-square.svg?react";
import SidebarSimpleSvg from "@notesnook/icons/sidebar-simple.svg?react";
import EyeglassesSvg from "@notesnook/icons/eyeglasses.svg?react";
import SyncErrorSvg from "@notesnook/icons/sync-error.svg?react";
import EditorMarginsSvg from "@notesnook/icons/editor-margins.svg?react";
import CornersOutSvg from "@notesnook/icons/corners-out.svg?react";
import MobileLockSvg from "@notesnook/icons/mobile-lock.svg?react";
import CornersInSvg from "@notesnook/icons/corners-in.svg?react";
import ArrowDownSvg from "@notesnook/icons/arrow-down.svg?react";
import EyeglassesEmptySvg from "@notesnook/icons/eyeglasses-empty.svg?react";
import AsteriskSvg from "@notesnook/icons/asterisk.svg?react";
import SyncDisabledSvg from "@notesnook/icons/sync-disabled.svg?react";
import WarningOctagonSvg from "@notesnook/icons/warning-octagon.svg?react";
import CheckboxRemoveSvg from "@notesnook/icons/checkbox-remove.svg?react";
import SunDimSvg from "@notesnook/icons/sun-dim.svg?react";
import ArrowUpRightSvg from "@notesnook/icons/arrow-up-right.svg?react";
import ArrowDownLeftSvg from "@notesnook/icons/arrow-down-left.svg?react";
import PaperclipSvg from "@notesnook/icons/paperclip.svg?react";
import ArrowBendUpLeftSvg from "@notesnook/icons/arrow-bend-up-left.svg?react";
import ArrowBendUpRightSvg from "@notesnook/icons/arrow-bend-up-right.svg?react";
import KeyboardSvg from "@notesnook/icons/keyboard.svg?react";
import LaptopSvg from "@notesnook/icons/laptop.svg?react";
import GavelSvg from "@notesnook/icons/gavel.svg?react";
import KeyholeSvg from "@notesnook/icons/keyhole.svg?react";
import UsersThreeSvg from "@notesnook/icons/users-three.svg?react";
import CloudArrowDownSvg from "@notesnook/icons/cloud-arrow-down.svg?react";
import GlobeSimpleSvg from "@notesnook/icons/globe-simple.svg?react";
import PictureInPictureSvg from "@notesnook/icons/picture-in-picture.svg?react";
import TraySvg from "@notesnook/icons/tray.svg?react";
import XCircleSvg from "@notesnook/icons/x-circle.svg?react";
import XSquareSvg from "@notesnook/icons/x-square.svg?react";
import SubtitlesSvg from "@notesnook/icons/subtitles.svg?react";
import IdentificationBadgeSvg from "@notesnook/icons/identification-badge.svg?react";
import CodeSvg from "@notesnook/icons/code.svg?react";
import RoadHorizonSvg from "@notesnook/icons/road-horizon.svg?react";
import FileMagnifyingGlassSvg from "@notesnook/icons/file-magnifying-glass.svg?react";
import DotsNineSvg from "@notesnook/icons/dots-nine.svg?react";
import BugBeetleSvg from "@notesnook/icons/bug-beetle.svg?react";
import TimerSvg from "@notesnook/icons/timer.svg?react";
import BroomSvg from "@notesnook/icons/broom.svg?react";
import MagicWandSvg from "@notesnook/icons/magic-wand.svg?react";
import MagnifyingGlassPlusSvg from "@notesnook/icons/magnifying-glass-plus.svg?react";
import WalletSvg from "@notesnook/icons/wallet.svg?react";
import GiftSvg from "@notesnook/icons/gift.svg?react";
import PauseSvg from "@notesnook/icons/pause.svg?react";
import PlaySvg from "@notesnook/icons/play.svg?react";
import CameraSvg from "@notesnook/icons/camera.svg?react";
import CaretUpSvg from "@notesnook/icons/caret-up.svg?react";
import CompassSvg from "@notesnook/icons/compass.svg?react";
import SparkleSvg from "@notesnook/icons/sparkle.svg?react";
import MusicNotesSvg from "@notesnook/icons/music-notes.svg?react";
import PaintBrushHouseholdSvg from "@notesnook/icons/paint-brush-household.svg?react";
import TrayArrowDownSvg from "@notesnook/icons/tray-arrow-down.svg?react";
import WifiSlashSvg from "@notesnook/icons/wifi-slash.svg?react";
import ShieldSvg from "@notesnook/icons/shield.svg?react";
import FolderSvg from "@notesnook/icons/folder.svg?react";
import ExportOutlineSvg from "@notesnook/icons/export.svg?react";
import GithubLogoSvg from "@notesnook/icons/github-logo.svg?react";
import TelegramLogoSvg from "@notesnook/icons/telegram-logo.svg?react";
import XLogoSvg from "@notesnook/icons/x-logo.svg?react";
import DiscordLogoSvg from "@notesnook/icons/discord-logo.svg?react";
import MastodonLogoSvg from "@notesnook/icons/mastodon-logo.svg?react";
import HardDrivesSvg from "@notesnook/icons/hard-drives.svg?react";
import NetworkSvg from "@notesnook/icons/network.svg?react";
import PathSvg from "@notesnook/icons/path.svg?react";
import ShieldPlusSvg from "@notesnook/icons/shield-plus.svg?react";
import NumpadSvg from "@notesnook/icons/numpad.svg?react";
import WarningTriangleSvg from "@notesnook/icons/warning.svg?react";
import WrenchSvg from "@notesnook/icons/wrench.svg?react";
import TextAlignLeftSvg from "@notesnook/icons/text-align-left.svg?react";
import TextTSvg from "@notesnook/icons/text-t.svg?react";
import ArrowsVerticalSvg from "@notesnook/icons/arrows-vertical.svg?react";
import DoubleSpacedLinesSvg from "@notesnook/icons/double-spaced-lines.svg?react";
import FileXSvg from "@notesnook/icons/file-x.svg?react";
import FormatListDashesSvg from "@notesnook/icons/format-list-dashes.svg?react";
import ShortcutSvg from "@notesnook/icons/shortcut.svg?react";
import CircleHalfSvg from "@notesnook/icons/circle-half.svg?react";
import DotsThreeVerticalSvg from "@notesnook/icons/dots-three-vertical.svg?react";
import EnvelopeCheckSvg from "@notesnook/icons/envelope-check.svg?react";
import RedditLogoSvg from "@notesnook/icons/reddit-logo.svg?react";
import ImagesSvg from "@notesnook/icons/images.svg?react";
import FolderLockSvg from "@notesnook/icons/folder-lock.svg?react";
import SwatchesSvg from "@notesnook/icons/swatches.svg?react";
import AppleLogoSvg from "@notesnook/icons/apple-logo.svg?react";
import AndroidLogoSvg from "@notesnook/icons/android-logo.svg?react";
import WindowsLogoSvg from "@notesnook/icons/windows-logo.svg?react";
import LinuxLogoSvg from "@notesnook/icons/linux-logo.svg?react";
import GoogleChromeLogoSvg from "@notesnook/icons/google-chrome-logo.svg?react";
import FirefoxLogoSvg from "@notesnook/icons/firefox-logo.svg?react";
import SafariLogoSvg from "@notesnook/icons/safari-logo.svg?react";
import EmbedSvg from "@notesnook/icons/embed.svg?react";
import DetectiveSvg from "@notesnook/icons/detective.svg?react";
import BookOpenLockSvg from "@notesnook/icons/book-open-lock.svg?react";
import PuzzlePieceSvg from "@notesnook/icons/puzzle-piece.svg?react";
import FileImageSvg from "@notesnook/icons/file-image.svg?react";
import FileVideoSvg from "@notesnook/icons/file-video.svg?react";
import SquareSvg from "@notesnook/icons/square.svg?react";
import TagSvg from "@notesnook/icons/tag.svg?react";

export type IconProps = FlexProps & {
  title?: string;
  size?: keyof Theme["iconSizes"] | number;
  color?: SchemeColors;
  rotate?: boolean;
};

export type Icon = {
  (props: IconProps): JSX.Element;
  isReactComponent: boolean;
};

export function createSvgIcon(
  Component: React.FunctionComponent<React.SVGProps<SVGSVGElement>>,
  rotate = false
) {
  const NNIcon: Icon = function Icon(props) {
    const {
      sx,
      size = 24,
      color = "icon",
      rotate: _rotate = rotate,
      className,
      ...restProps
    } = props;
    return (
      <Flex
        {...restProps}
        className={[_rotate ? "rotate" : undefined, className]
          .filter(Boolean)
          .join(" ")}
        sx={{
          justifyContent: "center",
          alignItems: "center",
          flexShrink: 0,
          color,
          width: size,
          height: size,
          ...sx
        }}
      >
        <Component width="100%" height="100%" />
      </Flex>
    );
  };
  NNIcon.isReactComponent = true;
  return NNIcon;
}

export const Note = createSvgIcon(FileTextSvg);
export const NoteRemove = createSvgIcon(FileXSvg);
export const Notebook2 = createSvgIcon(BookSvg);
export const ArrowDown = createSvgIcon(ArrowDownSvg);
export const ArrowTopRight = createSvgIcon(ArrowUpRightSvg);
export const Topic = createSvgIcon(BookSvg);
export const Alert = createSvgIcon(WarningOctagonSvg);
export const Vault = createSvgIcon(ShieldSvg);
export const Unlock = createSvgIcon(LockOpenSvg);
export const Circle = createSvgIcon(EllipseSvg);
export const Check = createSvgIcon(CheckSvg);
export const Cross = createSvgIcon(CloseSvg);
export const MoreHorizontal = createSvgIcon(DotsThreeSvg);
export const Search = createSvgIcon(MagnifyingGlassSvg);
export const TableOfContents = createSvgIcon(FormatListDashesSvg);
export const Menu = createSvgIcon(ListSvg);
export const Login = createSvgIcon(SignInSvg);
export const Logout = createSvgIcon(SignOutSvg);
export const Settings = createSvgIcon(GearSixSvg);
export const Restore = createSvgIcon(ClockCounterClockwiseIcon);
export const Sync = createSvgIcon(ArrowsClockwiseSvg);
export const SyncOff = createSvgIcon(SyncDisabledSvg);
export const Export = createSvgIcon(ExportOutlineSvg);
export const Shortcut = createSvgIcon(ShortcutSvg);
export const Tag2 = createSvgIcon(HashSvg);
export const Pin = createSvgIcon(NotePinSvg);
export const User = createSvgIcon(UserSvg);
export const DarkMode = createSvgIcon(MoonStarsSvg);
export const LightMode = createSvgIcon(SunDimSvg);
export const ThemeIcon = createSvgIcon(CircleHalfSvg);
export const Checkmark = createSvgIcon(CheckSvg);
export const CheckCircleOutline = createSvgIcon(CheckCircleSvg);
export const Properties = createSvgIcon(DotsThreeVerticalSvg);
export const PDF = createSvgIcon(FilePdfSvg);
export const Attachment = createSvgIcon(PaperclipSvg);
export const AttachmentError = createSvgIcon(WarningCircle);
export const HTML = createSvgIcon(FileHtmlSvg);
export const Text = createSvgIcon(TextTSvg);
export const Success = createSvgIcon(CheckCircleSvg);
export const Error = createSvgIcon(WarningCircle);
export const Warn = createSvgIcon(WarningTriangleSvg);
export const Backup = createSvgIcon(ClockCounterClockwiseIcon);
export const Edit = createSvgIcon(PencilSimpleSvg);
export const Undo = createSvgIcon(ArrowBendUpLeftSvg);
export const Redo = createSvgIcon(ArrowBendUpRightSvg);
export const ChevronDown = createSvgIcon(CaretDownSvg);
export const ChevronUp = createSvgIcon(CaretUpSvg);
export const Publish = createSvgIcon(CloudArrowUpSvg);
export const Published = createSvgIcon(CloudCheckSvg);
export const Refresh = createSvgIcon(ArrowsClockwiseSvg);
export const MailCheck = createSvgIcon(EnvelopeCheckSvg);
export const Discord = createSvgIcon(DiscordLogoSvg);
export const Twitter = createSvgIcon(XLogoSvg);
export const Reddit = createSvgIcon(RedditLogoSvg);
export const Dismiss = createSvgIcon(CloseSvg);
export const File = createSvgIcon(FileSvg);
export const Billboard = createSvgIcon(InfoSvg);
export const Cellphone = createSvgIcon(DeviceMobileCameraSvg);
export const CellphoneLock = createSvgIcon(MobileLockSvg);
export const ShieldLock = createSvgIcon(ShieldCheckSvg);
export const ImageMultiple = createSvgIcon(ImagesSvg);
export const Harddisk = createSvgIcon(HardDrivesSvg);
export const FileCabinet = createSvgIcon(ArchiveSvg);
export const EncryptedBackup = createSvgIcon(FolderLockSvg);
export const Accent = createSvgIcon(SwatchesSvg);

export const Ios = createSvgIcon(AppleLogoSvg);
export const Android = createSvgIcon(AndroidLogoSvg);
export const Windows = createSvgIcon(WindowsLogoSvg);
export const Linux = createSvgIcon(LinuxLogoSvg);
export const MacOs = createSvgIcon(AppleLogoSvg);
export const Chrome = createSvgIcon(GoogleChromeLogoSvg);
export const Firefox = createSvgIcon(FirefoxLogoSvg);
export const Safari = createSvgIcon(SafariLogoSvg);

export const Embed = createSvgIcon(EmbedSvg);
export const Anonymous = createSvgIcon(DetectiveSvg);
export const CloudLock = createSvgIcon(BookOpenLockSvg);
export const Timebomb = createSvgIcon(NoteExpirySvg);
export const Readonly = createSvgIcon(NoteReadonlySvg);

export const SortBy = createSvgIcon(SortAscendingSvg);

export const MfaAuthenticator = createSvgIcon(DeviceMobileCameraSvg);
export const MfaEmail = createSvgIcon(EnvelopeSimple);
export const MfaRecoveryCode = createSvgIcon(LockSimple);
export const MfaSms = createSvgIcon(ChatIcon);
export const Rename = createSvgIcon(PencilSimpleSvg);
export const Uploading = createSvgIcon(UploadSvg);
export const Extension = createSvgIcon(PuzzlePieceSvg);

export const Reminder = createSvgIcon(BellSvg);
export const ReminderOff = createSvgIcon(BellSimpleSlashSvg);
export const CustomToolbar = createSvgIcon(WrenchSvg);

export const FileImage = createSvgIcon(FileImageSvg);
export const FilePDF = createSvgIcon(FilePdfSvg);
export const FileDocument = createSvgIcon(FileTextSvg);
export const FileVideo = createSvgIcon(FileVideoSvg);
export const FileGeneral = createSvgIcon(FileSvg);
export const FileWebClip = createSvgIcon(GlobeSimpleSvg);
export const Reset = createSvgIcon(ArrowCounterClockwiseSvg);

export const Documentation = createSvgIcon(FileTextSvg);

export const WindowMinimize = createSvgIcon(MinusSvg);
export const WindowMaximize = createSvgIcon(SquareSvg);
export const WindowRestore = createSvgIcon(CopySimpleSvg);
export const WindowClose = createSvgIcon(CloseSvg);
export const Coupon = createSvgIcon(TagSvg);
export const NewTab = createSvgIcon(PlusSvg);

export const ExpandSidebar = createSvgIcon(SidebarSimpleSvg);
export const HamburgerMenu = createSvgIcon(ListSvg);
export const ClearTrash = createSvgIcon(TrashSimpleSvg);
export const CloseCircle = createSvgIcon(XCircleSvg);

export const CheckSvgIcon = createSvgIcon(CheckSvg);
export const Home = createSvgIcon(HouseSvg);
export const Notebook = createSvgIcon(BookSvg);
export const Tag = createSvgIcon(HashSvg);
export const FileText = createSvgIcon(FileTextSvg);
export const Checks = createSvgIcon(ChecksSvg);
export const Star = createSvgIcon(StarSvg);
export const Bell = createSvgIcon(BellSvg);
export const BookOpen = createSvgIcon(BookOpenSvg);
export const Archive = createSvgIcon(ArchiveSvg);
export const Plus = createSvgIcon(PlusSvg);
export const PasswordInvisible = createSvgIcon(EyeOpen);
export const PasswordVisible = createSvgIcon(EyeSlashSvg);
export const Chat = createSvgIcon(ChatIcon);
export const Email = createSvgIcon(EnvelopeSimple);
export const RecoveryCode = createSvgIcon(LockSimple);
export const CaretDown = createSvgIcon(CaretDownSvg);
export const Clock = createSvgIcon(ClockIcon);
export const ClockCounterClockwise = createSvgIcon(ClockCounterClockwiseIcon);
export const Warning = createSvgIcon(WarningCircle);
export const Cloud = createSvgIcon(CloudSvg);
export const DeviceMobileCamera = createSvgIcon(DeviceMobileCameraSvg);
export const FileDoc = createSvgIcon(FileSvg);
export const Picture = createSvgIcon(ImageSvg);
export const ArrowRight = createSvgIcon(ArrowRightSvg);
export const CheckCircle = createSvgIcon(CheckCircleSvg);
export const CheckIcon = createSvgIcon(CheckSvg);
export const KeyIcon = createSvgIcon(KeySvg);
export const Trash = createSvgIcon(TrashSimpleSvg);
export const RecoveryKeyShieldCheck = createSvgIcon(ShieldCheckSvg);
export const Copy = createSvgIcon(CopySimpleSvg);
export const BoxArrowDown = createSvgIcon(ArchiveSvg);
export const Download = createSvgIcon(DownloadIcon);
export const FloppyDisk = createSvgIcon(FloppyDiskIcon);
export const Sliders = createSvgIcon(SlidersHorizontalSvg);
export const Funnel = createSvgIcon(FunnelSvg);
export const NoteCalendar = createSvgIcon(CalendarDotsSvg);
export const NotePin = createSvgIcon(NotePinSvg);
export const NoteFavorite = createSvgIcon(NoteFavoriteSvg);
export const NoteReadonly = createSvgIcon(NoteReadonlySvg);
export const NoteBell = createSvgIcon(NoteBellSvg);
export const NoteExpiry = createSvgIcon(NoteExpirySvg);
export const SearchIcon = createSvgIcon(MagnifyingGlassSvg);
export const ViewList = createSvgIcon(RowsSvg);
export const PencilSimple = createSvgIcon(PencilSimpleSvg);
export const CaretRight = createSvgIcon(CaretRightSvg);
export const LinkSimple = createSvgIcon(FormatLinkSimpleHorizontalSvg);
export const LinkBreak = createSvgIcon(LinkBreakSvg);
export const Question = createSvgIcon(QuestionSvg);
export const ShieldCheck = createSvgIcon(ShieldCheckSvg);
export const CalendarBlank = createSvgIcon(CalendarDotsSvg);
export const Prohibit = createSvgIcon(ProhibitSvg);
export const HandCoins = createSvgIcon(HandCoinsSvg);
export const ArrowUp = createSvgIcon(ArrowUpSvg);
export const Lightning = createSvgIcon(LightningSvg);
export const ArrowLeft = createSvgIcon(ArrowLeftSvg);
export const CheckCircleSuccess = createSvgIcon(CheckCircleSvg);
export const Info = createSvgIcon(InfoSvg);
export const Palette = createSvgIcon(PaletteSvg);
export const Tabs = createSvgIcon(TabsSvg);
export const Printer = createSvgIcon(PrinterSvg);
export const CloudArrowUp = createSvgIcon(CloudArrowUpSvg);
export const Upload = createSvgIcon(UploadSvg);
export const LinkHorizontal = createSvgIcon(FormatLinkSimpleHorizontalSvg);
export const Duplicate = createSvgIcon(CopySimpleSvg);
export const CloudSlash = createSvgIcon(CloudSlashSvg);
export const Hourglass = createSvgIcon(HourglassSvg);
export const ArrowSquareOut = createSvgIcon(ArrowSquareOutSvg);
export const ClockClockwise = createSvgIcon(ClockCounterClockwiseIcon);
export const Backspace = createSvgIcon(BackspaceSvg);
export const FilePdf = createSvgIcon(FilePdfSvg);
export const Markdown = createSvgIcon(MarkdownSvg);
export const FileHtml = createSvgIcon(FileHtmlSvg);
export const TextAa = createSvgIcon(TextAaSvg);
export const SelectAll = createSvgIcon(SelectAllSvg);
export const SortAscending = createSvgIcon(SortAscendingSvg);
export const OrderAlphabeticalAscending = createSvgIcon(LettersAzSvg);
export const OrderAlphabeticalDescending = createSvgIcon(LettersZaSvg);
export const OrderNumericAscending = createSvgIcon(ArrowsDownUpSvg);
export const OrderNumericDescending = createSvgIcon(ArrowsDownUpSvg);
export const ArrowCounterClockwise = createSvgIcon(ArrowCounterClockwiseSvg);
export const House = createSvgIcon(HouseSvg);
export const Ellipse = createSvgIcon(EllipseSvg);
export const ArrowsInCardinal = createSvgIcon(FolderArrowSvg);
export const MoonStars = createSvgIcon(MoonStarsSvg);
export const GearSix = createSvgIcon(GearSixSvg);
export const SignOut = createSvgIcon(SignOutSvg);
export const SignIn = createSvgIcon(SignInSvg);
export const UserProfileIcon = createSvgIcon(UserSvg);
export const List = createSvgIcon(ListSvg);
export const CalendarDots = createSvgIcon(CalendarDotsSvg);
export const Close = createSvgIcon(CloseSvg);
export const CaretLeft = createSvgIcon(CaretLeftSvg);
export const SquaresFour = createSvgIcon(SquaresFourSvg);
export const Table = createSvgIcon(TableSvg);
export const SpellCheck = createSvgIcon(SpellCheckSvg);
export const Loading = createSvgIcon(CircleNotchSvg, true);
export const Pro = createSvgIcon(CrownSvg);
export const LeftPanelClose = createSvgIcon(LeftPanelCloseSvg);
export const LeftPanelOpen = createSvgIcon(LeftPanelOpenSvg);
export const Command = createSvgIcon(CommandSvg);
export const PencilSimpleSlash = createSvgIcon(NoteReadonlySvg);
export const Minus = createSvgIcon(MinusSvg);
export const CopySimple = createSvgIcon(CopySimpleSvg);
export const PushPinSimple = createSvgIcon(NotePinSvg);
export const Lock = createSvgIcon(LockSimple);
export const LockOpen = createSvgIcon(LockOpenSvg);
export const MagnifyingGlass = createSvgIcon(MagnifyingGlassSvg);
export const CloudCheck = createSvgIcon(CloudCheckSvg);
export const ScanDelete = createSvgIcon(ScanDeleteSvg);
export const Checkbox = createSvgIcon(CheckboxSvg);
export const CheckboxUnchecked = createSvgIcon(CheckboxUncheckedSvg);
export const CheckboxIntermediate = createSvgIcon(CheckboxIntermediateSvg);
export const BellPlus = createSvgIcon(BellPlusSvg);
export const BellSimpleSlash = createSvgIcon(BellSimpleSlashSvg);
export const Vibrate = createSvgIcon(VibrateSvg);
export const ArrowsClockwise = createSvgIcon(ArrowsClockwiseSvg);
export const ArrowClockwise = createSvgIcon(ArrowClockwiseSvg);
export const MagnifyingGlassMinus = createSvgIcon(MagnifyingGlassMinusSvg);
export const CheckSquare = createSvgIcon(CheckSquareSvg);
export const SidebarSimple = createSvgIcon(SidebarSimpleSvg);
export const Eyeglasses = createSvgIcon(EyeglassesSvg);
export const EditorMargins = createSvgIcon(EditorMarginsSvg);
export const SyncError = createSvgIcon(SyncErrorSvg);
export const CornersOut = createSvgIcon(CornersOutSvg);
export const MobileLock = createSvgIcon(MobileLockSvg);
export const CornersIn = createSvgIcon(CornersInSvg);
export const CaretDownSvgIcon = createSvgIcon(CaretDownSvg);
export const ArrowDownSvgIcon = createSvgIcon(ArrowDownSvg);
export const EyeglassesEmpty = createSvgIcon(EyeglassesEmptySvg);
export const Asterisk = createSvgIcon(AsteriskSvg);
export const SyncDisabled = createSvgIcon(SyncDisabledSvg);
export const WarningOctagon = createSvgIcon(WarningOctagonSvg);
export const CheckboxRemove = createSvgIcon(CheckboxRemoveSvg);
export const SunDim = createSvgIcon(SunDimSvg);
export const ArrowUpRight = createSvgIcon(ArrowUpRightSvg);
export const ArrowDownLeft = createSvgIcon(ArrowDownLeftSvg);
export const PaperclipHorizontal = createSvgIcon(PaperclipSvg);
export const ArrowBendUpLeft = createSvgIcon(ArrowBendUpLeftSvg);
export const ArrowBendUpRight = createSvgIcon(ArrowBendUpRightSvg);
export const Keyboard = createSvgIcon(KeyboardSvg);
export const Laptop = createSvgIcon(LaptopSvg);
export const Gavel = createSvgIcon(GavelSvg);
export const Keyhole = createSvgIcon(KeyholeSvg);
export const Users = createSvgIcon(UsersThreeSvg);
export const CloudArrowDown = createSvgIcon(CloudArrowDownSvg);
export const GlobeSimple = createSvgIcon(GlobeSimpleSvg);
export const NotebookText = createSvgIcon(BookSvg);
export const CalendarDot = createSvgIcon(CalendarDotsSvg);
export const PictureInPicture = createSvgIcon(PictureInPictureSvg);
export const Tray = createSvgIcon(TraySvg);
export const XCircle = createSvgIcon(XCircleSvg);
export const XSquare = createSvgIcon(XSquareSvg);
export const Subtitles = createSvgIcon(SubtitlesSvg);
export const IdentificationBadge = createSvgIcon(IdentificationBadgeSvg);
export const BracketsAngle = createSvgIcon(CodeSvg);
export const RoadHorizon = createSvgIcon(RoadHorizonSvg);
export const FileMagnifyingGlass = createSvgIcon(FileMagnifyingGlassSvg);
export const DotsNine = createSvgIcon(DotsNineSvg);
export const BugBeetle = createSvgIcon(BugBeetleSvg);
export const Timer = createSvgIcon(TimerSvg);
export const Broom = createSvgIcon(BroomSvg);
export const MagicWand = createSvgIcon(MagicWandSvg);
export const MagnifyingGlassPlus = createSvgIcon(MagnifyingGlassPlusSvg);
export const Wallet = createSvgIcon(WalletSvg);
export const CrownSimple = createSvgIcon(CrownSvg);
export const Gift = createSvgIcon(GiftSvg);
export const Pause = createSvgIcon(PauseSvg);
export const ArrowsCounterClockwise = createSvgIcon(ArrowsClockwiseSvg);
export const Play = createSvgIcon(PlaySvg);
export const Camera = createSvgIcon(CameraSvg);
export const CaretUp = createSvgIcon(CaretUpSvg);
export const Compass = createSvgIcon(CompassSvg);
export const Sparkle = createSvgIcon(SparkleSvg);
export const TrashSimple = createSvgIcon(TrashSimpleSvg);
export const ChevronLeftSimple = createSvgIcon(CaretLeftSvg);
export const CloudOutline = createSvgIcon(CloudSvg);
export const CaretDownOutline = createSvgIcon(CaretDownSvg);
export const TrayArrowDown = createSvgIcon(TrayArrowDownSvg);
export const EyeSlash = createSvgIcon(EyeSlashSvg);
export const WifiSlash = createSvgIcon(WifiSlashSvg);
export const CheckCircleSimple = createSvgIcon(CheckCircleSvg);
export const Shield = createSvgIcon(ShieldSvg);
export const Folder = createSvgIcon(FolderSvg);
export const ExportOutline = createSvgIcon(ExportOutlineSvg);
export const GithubLogo = createSvgIcon(GithubLogoSvg);
export const TelegramLogo = createSvgIcon(TelegramLogoSvg);
export const XLogo = createSvgIcon(XLogoSvg);
export const DiscordLogo = createSvgIcon(DiscordLogoSvg);
export const MastodonLogo = createSvgIcon(MastodonLogoSvg);
export const HardDrives = createSvgIcon(HardDrivesSvg);
export const Network = createSvgIcon(NetworkSvg);
export const Path = createSvgIcon(PathSvg);
export const ShieldPlus = createSvgIcon(ShieldPlusSvg);
export const Numpad = createSvgIcon(NumpadSvg);
export const WarningTriangle = createSvgIcon(WarningTriangleSvg);
export const Wrench = createSvgIcon(WrenchSvg);
export const TextAlignLeft = createSvgIcon(TextAlignLeftSvg);
export const TextT = createSvgIcon(TextTSvg);
export const ArrowsVertical = createSvgIcon(ArrowsVerticalSvg);
export const DoubleSpacedLines = createSvgIcon(DoubleSpacedLinesSvg);
export const MusicNotes = createSvgIcon(MusicNotesSvg);
export const PaintBrushHousehold = createSvgIcon(PaintBrushHouseholdSvg);
