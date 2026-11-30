---
"@opsydyn/oxlint-effect": minor
---

Complete the opt-in Effect 4 `effectUiStrict` preset with
`no-effect-ui-eager-boundary-io`. Flag synchronous argument evaluation that
touches host resources or starts an Effect before a recognised Command,
Subscription, Mount, Query, or Layer can own it. Deferred callbacks and host
bootstrap remain valid. The default presets and Effect 3 are unchanged.
Raise the measured full bundle limit from 32 kB to 33 kB.
