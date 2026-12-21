# Building

## macOS

`npm run dist:mac` (`scripts/build-mac.sh`) makes `dist/asta-<version>-mac.dmg`:
one universal app for Apple silicon and Intel Macs, signed with the Developer ID
certificate and notarized, so it opens on any Mac without a security warning. It
checks the certificate and the notarization credentials before anything, then
builds (a few minutes, notarization included). Nothing is uploaded.

| Command                | What it makes                                                            |
| ---------------------- | ------------------------------------------------------------------------ |
| `npm run dist:mac`     | The signed, notarized `.dmg` to install or give to someone               |
| `npm run release:mac`  | The same, uploaded to a draft GitHub release (see Updates)               |
| `npm run build:mac`    | A quick local build: signed when the certificate is there, not notarized |
| `npm run build:unpack` | Only the `.app` in `dist/`, no `.dmg`                                    |

### What it needs

The same keychain items as Stempy (see its `docs/RELEASING.md` for how they were
made):

- a **Developer ID Application** certificate in the login keychain;
- **notarization credentials** under the keychain profile `stempy-notary`. One Apple
  account notarizes all its apps, so Asta uses the same profile. To use another, set
  `ASTA_NOTARY_PROFILE`.

### Checking a build

```bash
spctl -a -vvv -t exec dist/mac-universal/Asta.app
# accepted, source=Notarized Developer ID
xcrun stapler validate dist/mac-universal/Asta.app
npx @electron/fuses read --app dist/mac-universal/Asta.app
```

### What goes in the app

Only `out/` (the built code), `resources/` and `package.json`, plus the packages in
`dependencies`. Those are the only packages the main process loads at run time
(electron-vite leaves them out of its bundle); everything the renderer uses is
bundled by Vite, so it belongs in `devDependencies`. A new package imported by
`src/main` goes in `dependencies`, or the packaged app fails to start.

### Fuses

`electronFuses` in `electron-builder.yml` locks the packaged app: it cannot be run
as Node (`ELECTRON_RUN_AS_NODE`, `NODE_OPTIONS`, `--inspect`), and it loads only its
own `app.asar`, checked against the hash in the signed app. The `file://` privileges
fuse stays on: the windows load their pages from `file://`.

### Markdown files

`fileAssociations` lists Asta under Open With for `.md`, `.markdown`, `.mdown` and
`.mkd` files. It does not make Asta the default app: choose it in Finder's Get Info window,
under Open with, then Change All.

## Updates

**Check for Updates...** (the Asta menu on macOS, Help on Windows, and the command
bar) asks GitHub for the latest release of `yoankervadec/asta-md`
(`publish` in `electron-builder.yml`). If it is newer than the running app, it
downloads it and offers to restart; declined, the update installs when Asta quits.
Nothing is checked at launch. In `npm run dev` it only says that updates are for the
installed app. The code is `src/main/update/AppUpdater.ts` (electron-updater).

On macOS the update is the `.zip` beside the `.dmg`, described by
`latest-mac.yml`; both are built by `dist:mac`. macOS installs it only if it is
signed with the same Developer ID as the running app.

To release a version:

1. Raise `version` in `package.json` and commit: the app compares versions, and the
   release is named after it (`v1.0.1`).
2. `npm run release:mac`. It uploads with the GitHub token kept in the login
   keychain under `asta-github-token` (or `GH_TOKEN`, if set). The script refuses
   uncommitted changes.
3. On GitHub, publish the draft release it made. Apps see only published releases.

The token is a fine-grained personal access token (GitHub: Settings, Developer
settings, Personal access tokens, Fine-grained tokens) for the `asta-md` repository
only, with Contents: Read and write. To store it, paste it at both prompts of:

```bash
security add-generic-password -a "$USER" -s asta-github-token -w
```

To replace it, first `security delete-generic-password -s asta-github-token`.

Without a token, run `npm run dist:mac` and upload `asta-<version>-mac.zip`, its
`.blockmap`, `latest-mac.yml` and the `.dmg` from `dist/` to a release tagged
`v<version>` by hand.

## Icons

`npm run icons` (`scripts/make-icons.cjs`, macOS only) makes `build/icon.icns`,
`build/icon.ico`, `build/icon.png` and `resources/icon.png` from
`resources/icon.svg`. Draw the SVG on a 512 viewBox with the shape a 480 square at 16;
the script puts it on Apple's icon grid for the `.icns`. The current icon is a
placeholder.

## Windows

`npm run build:win` makes an NSIS installer, not signed. Not tried yet.

## Data folder

The app is named Asta (`productName`), so its settings live in
`~/Library/Application Support/Asta`, for builds and for `npm run dev` alike.
