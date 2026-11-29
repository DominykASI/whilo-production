import type { BrowserShortcut } from "./ChromeRow";

/** One-tap sites for a person driving a browser by hand: the accounts a connector would have covered. */
export const PERSON_SITE_SHORTCUTS: readonly BrowserShortcut[] = [
  { id: "instagram", label: "Instagram", url: "https://www.instagram.com/" },
  { id: "tiktok", label: "TikTok", url: "https://www.tiktok.com/" },
  { id: "reddit", label: "Reddit", url: "https://www.reddit.com/" },
  { id: "x", label: "X", url: "https://x.com/" },
  { id: "youtube", label: "YouTube", url: "https://www.youtube.com/" },
  { id: "facebook", label: "Facebook", url: "https://www.facebook.com/" },
];
