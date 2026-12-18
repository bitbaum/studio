import { readStoredStudioWorks, type StudioWork } from "@/lib/creative/works";

/**
 * Works brought over from OrangeCat's Studio when it moved here. OrangeCat's
 * /studio reads the works kept on that device (its localStorage, which this
 * origin cannot see) and opens the Studio at `#import=<base64url JSON>`. The
 * fragment never reaches a server. Every work is validated like a stored one;
 * anything that does not read as a work is dropped.
 */
export const IMPORT_PREFIX = "#import=";

export function encodeImport(works: unknown[]): string {
  const bytes = new TextEncoder().encode(JSON.stringify(works));
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return `${IMPORT_PREFIX}${btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")}`;
}

export function readImportedWorks(hash: string): StudioWork[] | null {
  if (!hash.startsWith(IMPORT_PREFIX)) return null;
  try {
    const b64 = hash.slice(IMPORT_PREFIX.length).replace(/-/g, "+").replace(/_/g, "/");
    const binary = atob(b64);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    const works = readStoredStudioWorks(new TextDecoder().decode(bytes));
    return works.length ? works : null;
  } catch {
    return null;
  }
}
