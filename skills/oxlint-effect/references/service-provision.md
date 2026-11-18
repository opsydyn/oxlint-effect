# Service Provision And Environment Pinning

Use this when an operation looks up a service and passes that same instance to
`Effect.provideService`. This is a review question, not a new lint rule. Matching
tag and instance identities tell you what was passed, not whether the child
would otherwise run with that instance.

## Identify The Owner

- **Ambient dependency:** Keep the service in the operation's requirements
  (`R`) when the caller should choose it at execution. Compose its implementing
  Layer at the application or test boundary. In the immediate, same-environment
  example, using `readAmbient` instead of yielding and re-providing the instance
  preserves both the result and the dependency requirement.
- **Intentional pin:** Preserve provision when a returned operation or layer-built
  method should retain the instance selected at construction. The capture still
  requires `Client`, but its returned operation has `R = never`. Removing
  provision changes that inner requirement to `Client` and lets a later caller's
  environment change the implementation. A layer's construction dependency is
  not necessarily available to its consumers.
- **Local override:** Keep narrowly scoped replacements, such as per-request
  clients and test doubles. The surrounding environment should still resolve its
  original implementation when the override finishes.

Do not remove sole provision based on spelling, binding identity, or a passing
test that always uses the same environment. Leave escaped operations, opaque
helpers, callbacks, context updates and layer-local dependencies review-only
unless their execution context and the consumer contract are established. Even
in apparently redundant cases, check requirement types, failure behaviour,
resource ownership and callers before suggesting a change. Do not apply an
autofix or widen an API's requirements simply to remove a provision.

## Pinning Does Not Extend Scope

Provision selects an implementation. It does not keep an acquired resource open
after its owning scope closes. Keep acquisition, use and release in the owning
scope, or have a longer-lived owner supply the service. A returned Effect can
have `R = never` and still contain a reference to a closed resource.

## Examples And Regression Checks

| Major | Review-only counterexamples | Valid alternatives | Contracts |
| --- | --- | --- | --- |
| Effect 4 | [review](../assets/effect4/service-provision.review.ts) | [good](../assets/effect4/service-provision.good.ts) | [runtime](../assets/effect4/service-provision.contracts.ts), [types](../assets/effect4/service-provision.types.ts) |
| Legacy Effect 3 | [review](../assets/service-provision.review.ts) | [good](../assets/service-provision.good.ts) | [runtime](../assets/service-provision.contracts.ts), [types](../assets/service-provision.types.ts) |

The runtime checks exercise different construction and execution environments,
an intentionally unpinned control, override restoration, and a finalized
resource that remains closed even through a pin. The compile-only checks
distinguish the capture requirement, the returned operation's requirement, and
its typed failure channel. `REVIEW-ONLY` comments identify reasoning examples,
not expected diagnostics.

See the official [Effect 4 services](https://effect.website/docs/v4/requirements-management/services),
[Effect 3 services](https://effect.website/docs/v3/requirements-management/services),
and [Scope](https://effect.website/docs/v4/resource-management/scope) guides.
