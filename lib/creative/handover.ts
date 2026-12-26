/**
 * Words carried from the chat to the first page. In this tab's storage, never
 * in the address: an address is kept in histories and logs.
 */
const KEY = "studio:handover";
export const FEELING_MAX = 2000;

export function handOver(words: string): void {
  try {
    window.sessionStorage.setItem(KEY, words.trim().slice(0, FEELING_MAX));
  } catch {
    // Storage blocked: the page opens empty.
  }
}

/** What was carried over, once. */
export function takeHandover(): string | null {
  try {
    const words = window.sessionStorage.getItem(KEY);
    window.sessionStorage.removeItem(KEY);
    return words;
  } catch {
    return null;
  }
}
