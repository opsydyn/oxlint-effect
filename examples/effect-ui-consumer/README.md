# Effect UI Strict Consumer

This fixture pins [Effect UI 85b64f6](https://github.com/Effect-TS/ui/tree/85b64f6fd521ad0254246dc75e8c0c28d61ae455)
with Effect 4.1.6. It is not a running app. Both files are valid TypeScript:
[bad](src/pure-callbacks.bad.ts) has five intentional lint errors and
[good](src/pure-callbacks.good.ts) has zero under `effectUiStrict`.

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
