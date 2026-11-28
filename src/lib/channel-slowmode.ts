// A channel's slow mode, client side (agentes-chat's channel cooldown, on Whilo's channel shape): how long one
// person must wait between two messages of their own. The math lives in `shared/channel-slowmode.ts` so the
// server holds a send by exactly the rule this picker edits; this module is the client's door to it.

export {
  SLOWMODE_MAX_SECONDS,
  SLOWMODE_STEPS,
  isSlowmodeSeconds,
  lastOwnMessageAt,
  slowmodeWaitLabel,
  slowmodeWaitMs,
  slowmodeWaitSeconds,
} from "../../shared/channel-slowmode";