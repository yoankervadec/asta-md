# Asta

A bare, keyboard-driven Markdown editor for taking notes, for macOS. It sits between
TextEdit and the VS Code editor: a blank window, with every feature reached through a
command.

## Development

Needs Node.js.

```bash
npm install
npm run dev
```

| Command             | What it does                                    |
| ------------------- | ----------------------------------------------- |
| `npm run dev`       | Runs the app with hot reload                    |
| `npm test`          | Unit tests (Vitest)                             |
| `npm run lint`      | ESLint                                          |
| `npm run typecheck` | TypeScript, main process and renderer           |
| `npm run build:mac` | A local macOS build in `dist/`, not notarized   |
| `npm run dist:mac`  | A signed, notarized universal `.dmg` in `dist/` |
| `npm run icons`     | The app icons, from `resources/icon.svg`        |

More in `docs/`:

- [ARCHITECTURE.md](docs/ARCHITECTURE.md): how the code is organized, goals and roadmap
- [BUILDING.md](docs/BUILDING.md): building, signing and notarizing the app

## License

[MIT](LICENSE)
