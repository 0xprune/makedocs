"use client";

export type StoredCitation = {
  excerpt: string;
  label: string;
  pageNumber?: number;
  sourceFile?: "left" | "right" | "single";
};

export type StoredChatMessage = {
  citations?: StoredCitation[];
  id: string;
  role: "assistant" | "user";
  text: string;
};

const STORAGE_KEY = "lenieky-document-chat-memory";
const MAX_DOCS = 18;

function canUseStorage() {
  return typeof window !== "undefined" && typeof localStorage !== "undefined";
}

export function readDocumentChatMemory(documentKey: string) {
  if (!canUseStorage()) {
    return [] as StoredChatMessage[];
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, StoredChatMessage[]>) : {};
    const messages = parsed[documentKey];
    return Array.isArray(messages) ? messages : [];
  } catch {
    return [] as StoredChatMessage[];
  }
}

export function writeDocumentChatMemory(documentKey: string, messages: StoredChatMessage[]) {
  if (!canUseStorage()) {
    return;
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, StoredChatMessage[]>) : {};
    const nextKeys = [documentKey, ...Object.keys(parsed).filter((key) => key !== documentKey)].slice(
      0,
      MAX_DOCS,
    );
    const nextStore = nextKeys.reduce<Record<string, StoredChatMessage[]>>((all, key) => {
      if (key === documentKey) {
        all[key] = messages;
        return all;
      }

      all[key] = parsed[key];
      return all;
    }, {});

    localStorage.setItem(STORAGE_KEY, JSON.stringify(nextStore));
  } catch {
    // Ignore storage issues silently for local-first chat memory.
  }
}

export function clearDocumentChatMemory(documentKey: string) {
  if (!canUseStorage()) {
    return;
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, StoredChatMessage[]>) : {};
    delete parsed[documentKey];
    localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
  } catch {
    // Ignore storage issues silently.
  }
}
