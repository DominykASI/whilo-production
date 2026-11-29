import { buyOfferAllowed, type CloudPlanView } from "./cloud-plan";

export interface AlwaysOnOfferFacts {
  /** This page is a Cloud home already: its computers are the product, so there is no hosted plan to sell. */
  cloudHome: boolean;
  /** The signed-in viewer's home is a Cloud (the hosted page). */
  viewerCloudHome: boolean;
  /** The account's plan view; null while there is no bridge or it has not answered. */
  view: CloudPlanView | null;
  /** `firstReplyPending` (src/lib/corner-popup.ts): true until a bot or room finishes a turn, null until known. */
  firstReplyPending: boolean | null;
  /** The person already dismissed the offer (notices.ts `noticeSeen`). */
  seen: boolean;
  /** A bot move is quieting promos (src/lib/cloud-send.ts `moveQuietUntil`): null while unknown. */
  moveQuiet: boolean | null;
}

/**
 * The MyClaw-style moment: the person has seen a bot finish real work on this computer, so "your bots stop when this
 * app closes" lands as a fact, not a pitch. Due only off a Cloud home, only while the account can still buy (signed
 * out or free — never paid, connecting or unknown), and never again once dismissed. `null` while the move-quiet
 * answer is still out, like the sibling notices, so the queue waits rather than flashing.
 */
export function alwaysOnOfferDue(facts: AlwaysOnOfferFacts): boolean | null {
  if (facts.cloudHome || facts.viewerCloudHome || facts.seen || !facts.view) return false;
  if (facts.firstReplyPending !== false) return false;
  if (!buyOfferAllowed(facts.view)) return false;
  if (facts.moveQuiet === null) return null;
  if (facts.moveQuiet) return false;
  return true;
}
