/** Written to a new environment's settings.json. */
export function environmentSettingsTemplate(name: string): string {
  return `// Settings for documents in the "${name}" environment.
// Anything set here overrides the global settings.json for those documents only;
// everything else keeps its global value. Changes apply as soon as you save.
//
// A document joins this environment with front matter at its very top:
//
//   ---
//   env: ${name}
//   ---
//
// or, for a whole folder and its subfolders, with a .asta.json file in it:
//
//   { "env": "${name}" }
//
// ("Set Folder Environment..." in the command bar writes that file for you.)
{
  // "editor.fontSize": 16,
  // "editor.maxWidth": 72
}
`
}

/** Written to a new environment's editor.css. */
export const ENVIRONMENT_CSS_TEMPLATE = `/*
 * Stylesheet for this environment. It applies after the global editor.css, so
 * its rules win, and it reloads as soon as you save.
 *
 * The global editor.css can also target an environment:
 *   [data-environment="lecture"] .tok-heading1 { ... }
 */
`

/** Written to a new environment's preview.css. */
export const ENVIRONMENT_PREVIEW_CSS_TEMPLATE = `/*
 * Preview stylesheet for this environment. It applies after the global
 * preview.css, so its rules win, and it reloads as soon as you save.
 *
 * The global preview.css can also target an environment:
 *   [data-environment="lecture"] .preview-content h1 { ... }
 */
`
