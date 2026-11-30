# Effect UI Strict Consumer

This fixture pins [Effect UI 85b64f6](https://github.com/Effect-TS/ui/tree/85b64f6fd521ad0254246dc75e8c0c28d61ae455)
with Effect 4.1.6. It is not a running app. All fixtures typecheck under
their locked dependencies:

| Fixture | Expected under `effectUiStrict` |
| --- | --- |
| [Direct host I/O](src/pure-callbacks.bad.ts) | Five `no-effect-ui-io-in-pure-callbacks` errors |
| [Direct Effect runners](src/runtime-escape.bad.ts) | Five `no-effect-ui-runtime-escape` errors |
| [Eager boundary arguments](src/eager-boundary-io.bad.ts) | Six `no-effect-ui-eager-boundary-io` errors across Command, Subscription, Mount, Query, and Layer |
| [Managed boundaries and host startup](src/pure-callbacks.good.ts) | Zero errors |

From the repository root, after installing root dependencies:

```sh
bun install --cwd examples/effect-ui-consumer --frozen-lockfile --ignore-scripts
bunx --no-install tsc -p examples/effect-ui-consumer/tsconfig.json
bun test tests/effect-ui.test.ts
```

The general Effect 4 packed suite also lints these exact files against the
packed plugin. It does not depend on the snapshot server: these files are
copied after the ordinary Effect 4.0 consumer typecheck, so the preview API is
typechecked separately against its own locked dependencies.
