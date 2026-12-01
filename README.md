<p align="center">
  <img src="./resources/readme-banner.png" alt="Notesnook: an end-to-end encrypted note taking alternative to Evernote" width="100%" />
</p>

<p align="center">
  <a href="https://notesnook.com/">Website</a> |
  <a href="https://notesnook.com/about">About us</a> |
  <a href="https://notesnook.com/roadmap">Roadmap</a> |
  <a href="https://notesnook.com/downloads">Downloads</a> |
  <a href="https://twitter.com/@notesnook">Twitter</a> |
  <a href="https://discord.gg/5davZnhw3V">Discord</a>
</p>

<p align="center">
  <a href="https://github.com/streetwriters/notesnook/stargazers"><img alt="Stars" src="https://img.shields.io/github/stars/streetwriters/notesnook?style=for-the-badge&logo=github&color=FFD700&labelColor=444" /></a>
  <a href="./LICENSE"><img alt="License" src="https://img.shields.io/badge/LICENSE-GPLV3-007EC6?style=for-the-badge&labelColor=444" /></a>
  <a href="https://github.com/streetwriters/notesnook/commits"><img alt="Last commit" src="https://img.shields.io/github/last-commit/streetwriters/notesnook?style=for-the-badge&labelColor=444&color=16a34a" /></a>
  <a href="https://discord.gg/5davZnhw3V"><img alt="Discord" src="https://img.shields.io/discord/796033589850603530?style=for-the-badge&logo=discord&logoColor=white&label=DISCORD&labelColor=444&color=5865F2" /></a>
</p>

<p align="center">
  <a href="https://notesnook.com/downloads"><img alt="Download for desktop" src="https://img.shields.io/badge/DOWNLOAD-DESKTOP-16a34a?style=for-the-badge&logo=electron&logoColor=white&labelColor=000" /></a>
  <a href="https://play.google.com/store/apps/details?id=com.streetwriters.notesnook"><img alt="Get it on Google Play" src="https://img.shields.io/badge/GET_IT_ON-GOOGLE_PLAY-16a34a?style=for-the-badge&logo=googleplay&logoColor=white&labelColor=000" /></a>
  <a href="https://apps.apple.com/app/notesnook-private-notes-app/id1544027013"><img alt="Download on the App Store" src="https://img.shields.io/badge/DOWNLOAD_ON_THE-APP_STORE-16a34a?style=for-the-badge&logo=apple&logoColor=white&labelColor=000" /></a>
  <a href="https://app.notesnook.com/"><img alt="Sign in on the web" src="https://img.shields.io/badge/SIGN_IN_ON_THE-WEB-16a34a?style=for-the-badge&logo=googlechrome&logoColor=white&labelColor=000" /></a>
</p>

## Overview

Notesnook is a free (as in speech) & open-source note-taking app focused on user privacy & ease of use. To ensure zero knowledge principles, Notesnook encrypts everything on your device using `XChaCha20-Poly1305` & `Argon2`.

Notesnook is our **proof** that privacy does _not_ (always) have to come at the cost of convenience. We aim to provide users peace of mind & 100% confidence that their notes are safe and secure. The decision to go fully open source is one of the most crucial steps towards that.

This repository contains all the code required to build & use the Notesnook web, desktop & mobile clients. If you are looking for a full feature list or screenshots, please check the [website](https://notesnook.com/).

## Table of contents

- [Overview](#overview)
- [Developer guide](#developer-guide)
  - [Technologies & languages](#technologies--languages)
  - [Monorepo structure](#monorepo-structure)
  - [Contributing guidelines](#contributing-guidelines)
  - [Support & help](#support--help)
- [Additional Resources](#additional-resources)

## Developer guide

### Technologies & languages

Notesnook is built using the following technologies:

1. JavaScript/Typescript — this repo is in a hybrid state. A lot of the newer code is being written in Typescript & the old code is slowly being ported over.
2. React — the whole front-end across all platforms is built using React.
3. React Native — For mobile apps we are using React Native
4. Electron — For desktop app
5. NPM — listed here because we **don't** use Yarn or PNPM or XYZ across any of our projects.

> **Note: Each project in the monorepo contains its own architecture details which you can refer to.**

### Monorepo structure

| Name                       | Path                                               | Description                                                          |
| -------------------------- | -------------------------------------------------- | -------------------------------------------------------------------- |
| `@notesnook/web`           | [/apps/web](/apps/web)                             | Web client                                                           |
| `@notesnook/desktop`       | [/apps/desktop](/apps/desktop)                     | Desktop client                                                       |
| `@notesnook/mobile`        | [/apps/mobile](/apps/mobile)                       | Android/iOS clients                                                  |
| `@notesnook/monograph`     | [/apps/monograph](/apps/monograph)                 | Monograph, for publishing notes publicly                             |
| `@notesnook/theme-builder` | [/apps/theme-builder](/apps/theme-builder)         | Theme builder for creating Notesnook themes                          |
| `@notesnook/vericrypt`     | [/apps/vericrypt](/apps/vericrypt)                 | Tool to verify Notesnook's encryption claims                         |
| `@notesnook/web-clipper`   | [/extensions/web-clipper](/extensions/web-clipper) | Web clipper                                                          |
| `@notesnook/core`          | [/packages/core](/packages/core)                   | Shared core between all platforms                                    |
| `@notesnook/crypto`        | [/packages/crypto](/packages/crypto)               | Cryptography library wrapper around libsodium                        |
| `@notesnook/clipper`       | [/packages/clipper](/packages/clipper)             | Web clipper core handling everything related to actual page clipping |
| `@notesnook/editor`        | [/packages/editor](/packages/editor)               | Notesnook editor + all extensions                                    |
| `@notesnook/editor-mobile` | [/packages/editor-mobile](/packages/editor-mobile) | A very thin wrapper around `@notesnook/editor` for mobile clients    |
| `@notesnook/logger`        | [/packages/logger](/packages/logger)               | Simple & pluggable logger                                            |
| `@notesnook/sodium`        | [/packages/sodium](/packages/sodium)               | Wrapper around libsodium to support Node.js & Browser                |
| `@notesnook/streamable-fs` | [/packages/streamable-fs](/packages/streamable-fs) | Streaming interface around an IndexedDB based file system            |
| `@notesnook/theme`         | [/packages/theme](/packages/theme)                 | The core theme used in web & desktop clients                         |

### Contributing guidelines

If you are interested in contributing to Notesnook, I highly recommend checking out the [contributing guidelines](/CONTRIBUTING.md). You'll find all the relevant information such as [style guideline](/CONTRIBUTING.md#style-guidelines), [how to make a PR](/CONTRIBUTING.md#opening--submitting-a-pull-request), [how to commit](/CONTRIBUTING.md#commit-guidelines) etc., there.

### Support & help

You can reach out to us via:

1. [Email](mailto:support@streetwriters.co)
2. [Discord](https://discord.gg/5davZnhw3V)
3. [Twitter](https://twitter.com/notesnook)
4. [Create an issue](https://github.com/streetwriters/notesnook/issues/new)

We take all queries, issues and bug reports that you might have. Feel free to ask.

## Additional Resources

- [Migrating & Importing your data from other apps — Importer](https://notesnook.com/help/importing-notes)
- [Privacy policy](https://notesnook.com/privacy) & [Terms of service](https://notesnook.com/terms)
- [Verify Notesnook encryption claims yourself — Vericrypt](https://vericrypt.notesnook.com/)
- [Why Notesnook requires an email address?](https://blog.notesnook.com/why-notesnook-requires-an-email-address/)
