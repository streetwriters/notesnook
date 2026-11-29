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

// What the web app's browser can do, probed once at startup
// (`initializeFeatureChecks`) and read through `environment.features`.
const FEATURE_CHECKS = {
  opfs: false,
  cache: false,
  indexedDB: false,
  clonableCryptoKey: false,
  applePaySupported: false,
  transferableStreams: false
};

export function isTransferableStreamsSupported() {
  try {
    const readable = new ReadableStream({
      pull(controller) {
        controller.enqueue(new Uint8Array([1, 2, 3]));
        controller.close();
      }
    });
    window.postMessage(readable, window.location.origin, [readable]);
    FEATURE_CHECKS.transferableStreams = true;
    return true;
  } catch (e) {
    console.log("Transferable streams not supported", e);
    FEATURE_CHECKS.transferableStreams = false;
    return false;
  }
}

async function isApplePaySupported() {
  try {
    FEATURE_CHECKS.applePaySupported =
      !!(await window.ApplePaySession?.canMakePayments());
  } catch {
    FEATURE_CHECKS.applePaySupported = false;
  }
}

async function isOPFSSupported() {
  const hasGetDirectory =
    "getDirectory" in window.navigator.storage &&
    typeof window.navigator.storage.getDirectory === "function";
  return (
    hasGetDirectory &&
    (await window.navigator.storage
      .getDirectory()
      .then(() => (FEATURE_CHECKS.opfs = true))
      .catch(() => (FEATURE_CHECKS.opfs = false)))
  );
}

async function isCacheSupported() {
  const hasCacheStorage =
    "CacheStorage" in window &&
    "caches" in window &&
    window.caches instanceof CacheStorage;
  return (
    hasCacheStorage &&
    (await window.caches
      .has("something")
      .then(() => (FEATURE_CHECKS.cache = true))
      .catch(() => (FEATURE_CHECKS.cache = false)))
  );
}

async function isIndexedDBSupported() {
  const hasIndexedDB = "indexedDB" in window;
  return (
    hasIndexedDB &&
    (await new Promise((resolve, reject) => {
      const request = indexedDB.open("checkIDBSupport");
      request.onsuccess = () => {
        request.result.close();
        resolve(undefined);
      };
      request.onerror = reject;
    })
      .then(() => (FEATURE_CHECKS.indexedDB = true))
      .catch(() => (FEATURE_CHECKS.indexedDB = false)))
  );
}

async function isCryptoKeyClonable() {
  const key = await window.crypto.subtle.generateKey(
    { name: "AES-KW", length: 256 },
    false,
    ["wrapKey", "unwrapKey"]
  );
  try {
    structuredClone(key);
    FEATURE_CHECKS.clonableCryptoKey = true;
  } catch {
    FEATURE_CHECKS.clonableCryptoKey = false;
  }
}

export async function initializeFeatureChecks() {
  await Promise.allSettled([
    isTransferableStreamsSupported(),
    isOPFSSupported(),
    isCacheSupported(),
    isIndexedDBSupported(),
    isCryptoKeyClonable(),
    isApplePaySupported()
  ]);
}

function isFeatureSupported(key: keyof typeof FEATURE_CHECKS) {
  return FEATURE_CHECKS[key];
}

export { isFeatureSupported };
