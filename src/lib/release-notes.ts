/** Highlights the update toast lists for a version, newest first. Keys are the bundle's own `x.y.z`
 * (`appVersion()`); a version without an entry shows its number and no notes. Entries describe what
 * actually shipped — keep them to three short lines a person can scan in a toast. */
const RELEASE_HIGHLIGHTS: Record<string, readonly string[]> = {
  "0.1.146": [
    "Whilo rebrand: new name, logo and icon across the app",
    "New pricing page with Individual, Teams and Enterprise plans",
    "Linux installs get a working auto-update feed",
  ],
  "0.1.145": [
    "Whilo Cloud: hosted cloud desktops sized by plan tier",
    "Messaging connections for Telegram, iMessage and WhatsApp",
    "Global search across every surface, from the command palette",
  ],
};

export function releaseHighlightsFor(version: string, max = 3): string[] {
  const notes = RELEASE_HIGHLIGHTS[version.trim().replace(/^v/, "")];
  return notes ? notes.slice(0, max) : [];
}
