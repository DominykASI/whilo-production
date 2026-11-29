// The "Made with Whilo" growth loop: one referral link shape, and a read-only capture of the
// `ref` param so a future backend can attribute a signup. There is no referral backend yet —
// nothing here claims a join count or stores the param anywhere.

/** Where a shared referral link points. Override per deployment by editing this one constant. */
export const REFERRAL_BASE = "https://whilo.onerall.com/?ref=";

const REF_CODE = /^[A-Za-z0-9_-]{1,80}$/;

/** The link a person shares. `code` is the sharer's own id once a backend issues one; until then
 *  every link is the bare base, which is honest: it attributes nothing it cannot prove. */
export function referralLink(code?: string | null): string {
  const clean = code && REF_CODE.test(code) ? code : "";
  return `${REFERRAL_BASE}${clean}`;
}

/** Reads `?ref=` off the current address without removing it — capture is the backend's job. */
export function referralParamFromLocation(search: string = window.location.search): string | null {
  const value = new URLSearchParams(search).get("ref")?.trim() ?? "";
  return REF_CODE.test(value) ? value : null;
}
