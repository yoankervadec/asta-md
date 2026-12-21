---
title: Welcome to Asta
author: You
date: 2026-12-20
---

# Welcome to Asta

Asta is a bare, keyboard-driven Markdown editor for taking notes. You get a blank
window, and every feature is a command. Nothing stays on screen that you did not ask
for.

This document is a tour. Every section explains a feature, then shows it working
right here. This is your own copy, so edit anything you like: **Help > Welcome**
gives you a fresh one whenever you want to start again.

> **Before you go on:** press **Cmd+K V**. That opens the preview beside this window,
> and the second half of this tour only makes sense with the preview open.

The block at the very top of this file (between the two `---` lines) is the
**front matter**. It folds away when a document opens. Components can read it, as you
will see later.

## 1. The three keys to remember

If you remember nothing else, remember these:

| Key             | What it does                                                     |
| --------------- | ---------------------------------------------------------------- |
| `Cmd+Shift+P`   | **Command bar.** Every feature, searchable, with its shortcut     |
| `Cmd+K Cmd+R`   | **Keyboard Shortcuts.** Every shortcut on one sheet, filterable   |
| `Cmd+,`         | **Settings.** Opens `settings.json` in Asta itself               |

The command bar matches loosely: type `prev side` to find "Open Preview to the Side",
or `fold 2` to find "Fold Level 2". `F1` opens it too.

## 2. Moving around

### Go to Heading

Press **Cmd+Shift+O**. The headings of this document appear, indented by level, with
the one you are in highlighted. Type to filter, Enter to jump.

### The section trail

Look at the status bar at the bottom: it shows where the cursor is, as a trail of
headings (`Welcome to Asta > 2. Moving around > The section trail`). Click it to open
Go to Heading. Toggle the whole status bar from the command bar with "Status Bar".

### Folding

Every heading can collapse its section. Hover the left margin to see the chevrons.

- **Opt+Cmd+[** folds the section the cursor is in, **Opt+Cmd+]** unfolds it.
- **Cmd+K Cmd+1** to **Cmd+K Cmd+6** fold every heading of that level. Try
  **Cmd+K Cmd+2** now: this whole document shrinks to its outline.
- **Cmd+K Cmd+0** folds everything, **Cmd+K Cmd+J** unfolds everything.

### Links

**Cmd+click** a link to follow it (the link underlines while Cmd is held):

- To a heading in this document: [back to the three keys](#1-the-three-keys-to-remember)
- To another file: [your settings](../settings.json), which opens in Asta too
- To the web: <https://commonmark.org/help/>

Headings get the same anchors as on GitHub: lowercase, spaces become dashes,
punctuation goes away.

When you type a link, Asta helps. After `](`, it suggests files from this folder and
below; after `](#`, the headings of this document; after `](OTHER.md#`, that file's
headings. Try it on the empty line below:

[Try a link here](

### Recent files and the last session

**Cmd+P** lists the files you opened recently; picking one replaces the document in
this window (it offers to save first). When Asta quits and you reopen it within an
hour, your windows come back where they were (`window.restoreWindowsWithin`).

## 3. Writing

### Lines and cursors

These work like VS Code:

| Key                    | What it does                              |
| ---------------------- | ----------------------------------------- |
| `Opt+Up` / `Opt+Down`  | Move the line up or down                  |
| `Shift+Opt+Up / Down`  | Copy the line up or down                  |
| `Cmd+Shift+K`          | Delete the line                           |
| `Cmd+Enter`            | New line below, wherever the cursor is    |
| `Cmd+L`                | Select the line (again: the next one too) |
| `Cmd+D`                | Add the next occurrence of the selection  |
| `Cmd+Shift+L`          | Select every occurrence                   |
| `Opt+Cmd+Up / Down`    | Add a cursor above or below               |
| `Cmd+/`                | Toggle an HTML comment around the line    |

Select the word `apple` below and press **Cmd+D** three times, then type something:

apple, apple, apple, apple

With text selected, typing `*`, `_`, `~`, a backtick, `$`, a bracket or a quote
puts it on both sides instead of replacing the text, and the text stays selected:
select `important` below and type `*` twice to make it bold.

This is important.

### Lists

At the start of a list item, **Tab** nests it and **Shift+Tab** brings it back. Put the
cursor right after a dash below and press Tab:

- Groceries
- Milk
- Eggs
- Chores
- Laundry

### Tables

Inside a table, **Tab** moves to the next cell, **Shift+Tab** to the previous one, and
**Enter** adds a row. The table realigns itself as you go. Put the cursor in the last
cell and press Tab, then type:

| Fruit  | Colour | Price |
| ------ | ------ | ----: |
| Apple  | Red    |  1.20 |
| Banana | Yellow |  0.50 |

### Format Document

**Shift+Opt+F** tidies the document: tables are aligned, list markers made consistent,
blank lines put around headings and blocks. It also runs on every save
(`editor.formatOnSave`), as one undoable edit that leaves the cursor where it was.
Nothing inside code blocks, math, raw HTML or front matter is ever touched.

This messy table becomes a clean one on save:

|Messy|Table|
|-|-|
|a|bb|
|ccc|d|

### Images

Paste a screenshot or drop an image file into the editor. Asta saves it in an
`assets` folder next to the document (`markdown.images.folder`) and writes the link
for you. The document needs to be saved first so it has a folder.

Images can also point to a file on disk, relative to the document:

![The Asta icon](icon.png)

### Writing modes

From the View menu or the command bar:

- **Typewriter Mode** keeps the line you are typing in the middle of the window.
- **Focus Mode** fades everything but the paragraph you are in.
- **Word Wrap** (Opt+Z) wraps long lines at the window edge.

### Word count

The status bar counts words of prose only: no code, no front matter, no link
addresses. Select some text to see "12 of 840 words". Hover it for characters and
reading time, or run "Word Count" from the command bar.

### Spelling

Misspelled words are underlined; right-click one for suggestions. On macOS the context
menu also offers Writing Tools on the selection.

## 4. The preview

**Cmd+Shift+V** opens the preview in its own window (press it again there to come back).
**Cmd+K V** puts the document and its preview side by side, each on half the screen.

The two scroll together, both ways. The block holding your cursor gets a bar in the
preview's margin. **Double-click** anything in the preview to jump to that word in the
editor.

Everything below this point renders in the preview. Keep it open.

### Text

Plain Markdown: **bold**, *italic*, ~~struck~~, `inline code`, and a
[link](https://commonmark.org). A bare URL becomes a link too: https://example.com

> A quote.
>
> > A quote inside a quote.

---

### Task lists

Click a box **in the preview**: the editor ticks it in the text, as one undoable edit,
without moving your cursor.

- [x] Open this document in Asta
- [x] Open the preview with Cmd+K V
- [ ] Tick this box from the preview
- [ ] Create the two components of section 6

### Code

Fenced code blocks are coloured the same way in the editor and the preview. Give the
fence a language:

```typescript
interface Note {
  title: string
  tags: string[]
}

function summarise(note: Note): string {
  return `${note.title} (${note.tags.length} tags)` // a comment
}
```

```css
.preview-content h1 {
  border-bottom: 1px solid var(--preview-rule);
}
```

```bash
npm install && npm run dev
```

### Footnotes

Write a reference like this[^tour], and its note anywhere in the document. Notes are
listed at the end of the page, linked both ways[^why].

[^tour]: This is the note for the reference above. Click the arrow to go back.

[^why]: Footnotes keep asides out of the way of the main text.

### Math

Math is written in LaTeX and drawn with KaTeX. Inline, between single dollars: the
area of a circle is $A = \pi r^2$, and Euler's identity is $e^{i\pi} + 1 = 0$.

On its own, between double dollars:

$$
\int_{-\infty}^{\infty} e^{-x^2}\,dx = \sqrt{\pi}
$$

$$
\begin{aligned}
  \nabla \cdot \mathbf{E} &= \frac{\rho}{\varepsilon_0} \\
  \nabla \times \mathbf{B} &= \mu_0 \mathbf{J} + \mu_0 \varepsilon_0 \frac{\partial \mathbf{E}}{\partial t}
\end{aligned}
$$

A matrix:

$$
M = \begin{pmatrix} 1 & 0 & 0 \\ 0 & \cos\theta & -\sin\theta \\ 0 & \sin\theta & \cos\theta \end{pmatrix}
$$

Prices stay text: lunch costs $5 to $10. A closing dollar cannot follow a space or
come before a digit, so that is no formula. When a dollar must stay a dollar, write
`\$`: it costs \$3.

If you never write math, turn it off with `"markdown.math.enabled": false`.

### Diagrams

A fence with the language `mermaid` is drawn as a diagram. It follows the system's
light or dark appearance. A flowchart:

```mermaid
flowchart LR
  A[Write in Asta] --> B{Need a preview?}
  B -- Yes --> C[Cmd+K V]
  B -- No --> D[Keep writing]
  C --> E[Export as PDF]
```

A sequence diagram:

```mermaid
sequenceDiagram
  participant You
  participant Editor
  participant Preview
  You->>Editor: type
  Editor->>Preview: text, after a pause
  Preview-->>Editor: double-click: go to this word
```

A timeline of a week of notes:

```mermaid
gantt
  title A week of notes
  dateFormat YYYY-MM-DD
  section Lectures
  Thermodynamics :a1, 2026-01-12, 2d
  Revision       :after a1, 3d
  section Writing
  Essay draft    :2026-01-13, 4d
```

If Mermaid cannot read a diagram, its source stays visible with the error below it.

### Raw HTML

HTML is allowed in Markdown. Useful for things Markdown has no syntax for:

<details>
<summary>Click to open a collapsible section</summary>

Hidden until you open it. Markdown works in here, **like this**.

</details>

Press <kbd>Cmd</kbd>+<kbd>Shift</kbd>+<kbd>P</kbd> to open the command bar.

<mark>Highlighted text</mark>, H<sub>2</sub>O, E = mc<sup>2</sup>.

Scripts never run in the preview, so pasted HTML is safe to look at.

## 5. Sharing your work

- **Copy** puts rich text beside the Markdown. Paste into Mail, Pages or Word and you
  get the formatted text (tables, code colours, even math); paste into a plain text
  app and you get the Markdown. **Copy as Markdown** (command bar) copies the Markdown
  alone.
- **File > Export as HTML...** writes one standalone page, with its images, fonts
  and styles inside it.
- **File > Export as PDF...** prints that page (`markdown.export.pdf.pageSize`:
  `Letter`, `A4`...).

Exports look like the preview, with your own `preview.css` applied.

## 6. Custom components

A component is a reusable piece of Markdown or HTML with parameters, like a tiny
React component. Write it once, then use it in any document as a tag:

```markdown
<Callout type="tip" title="Remember">Text inside the callout.</Callout>
```

Components are files in the **components folder** (command bar: "Show Components
Folder"), named after the component. The name starts with a capital letter, which is
how Asta tells `<Callout>` (a component) from `<header>` (HTML). The extension decides
the language: `Callout.html` or `Signature.md`.

### Create your first component

1. Command bar: **New Component...**, type `Callout`, choose **HTML**. Or put the
   cursor on one of the `<Callout` tags further down, which the editor underlines
   as unknown, and press **Cmd+.** (Quick Fix): `Create <Callout>` asks the same
   questions and keeps the name.
2. Asta writes the file with a guide in its comments and opens it. Replace its
   content with this, then save:

```html
---
description: A coloured box with a title
params:
  title:
  type: { default: note, description: 'note, tip or warning' }
---

<style>
  .callout {
    border-left: 4px solid var(--callout-colour);
    background: color-mix(in srgb, var(--callout-colour) 10%, transparent);
    border-radius: 4px;
    padding: 8px 14px;
    margin: 1em 0;
  }
  .callout--note { --callout-colour: #3b82f6; }
  .callout--tip { --callout-colour: #16a34a; }
  .callout--warning { --callout-colour: #d97706; }
  .callout__title { font-weight: 600; margin-bottom: 4px; }
</style>
<div class="callout callout--{{ type }}">
  <div class="callout__title">{{ title }}</div>
  {{ children }}
</div>
```

How it reads:

- **Front matter** (the YAML between `---`): a description, shown in completion, and
  the parameters. `title:` with nothing after it is **required**; `type` has a
  **default**, so it can be left out.
- **Slots**: `{{ title }}` and `{{ type }}` are parameters, `{{ children }}` is
  whatever you write between the opening and closing tags. In an `.html` component,
  values are HTML-escaped.
- **Styles** live in the component itself, in a `<style>` block. It is added to the
  page once however many times the component is used, so prefix the classes with the
  component's name.

Once saved, these render as three coloured boxes in the preview, and the underlines
go away (before that, they show as plain text, and the editor underlines them as
unknown):

<Callout title="A note">
Notes take the default type. The text inside can use **Markdown**, and even `code`.
</Callout>

<Callout type="tip" title="Completion">
Type `<Ca` in the editor: Asta offers the component and fills in the required
parameters for you. Inside a tag, it offers the parameters not given yet.
</Callout>

<Callout type="warning" title="Typos are caught">
Leave out `title`, or misspell a parameter, and the editor underlines the tag. Hover
it to read why.
</Callout>

### A Markdown component that reads the front matter

Components can read the document's front matter through `{{ doc.key }}`. Create
`Signature` as a **Markdown** component:

```markdown
---
description: Who wrote this, and when
params:
  by: { default: '{{ doc.author }}', description: Defaults to the author }
  date: '{{ doc.date }}'
---

*Written by **{{ by }}** on {{ date }}.*
```

In a `.md` component values go in as written, so they may contain Markdown. A
Markdown component can also use other components.

This document's front matter says `author: You`, so this renders "Written by You":

<Signature />

And this one overrides the default:

<Signature by="Ada Lovelace" />

### Closing tags write themselves

Type `<Callout title="Hi"` then `>`: Asta adds `</Callout>` after the cursor, so
you can type the children straight away. Type `/>` instead for a component without
children. Turn it off with `"editor.autoClosingTags": false`.

### Parameters are optional

A component with no parameters, or only parameters with defaults, needs no
attributes: `<Signature />` or `<Signature/>` is enough, as above. `<Callout />`
would be underlined, because its `title` is required. To make it optional, give it
a default (`title: ''`). A component with no children is written self-closing
(`<Name />`); with children, it gets a closing tag (`<Name>...</Name>`).

### Finding your components

- **Hover** a component's name to read its description and parameters, as written
  in its front matter; hover an attribute for that parameter alone.
- **F12** (or **Go to Component...**) with the cursor on `<Callout` opens its file.
- Edit a component and save: every open document using it updates at once.
- A component inside a code block is just text, as in the examples above.

## 7. Settings

**Cmd+,** opens `settings.json` in Asta. Every setting is listed there with what it
does and its default, commented out: to change one, put the cursor on its line, press
**Cmd+/** to uncomment it, and edit the value. Changes apply as soon as you save.

- Start typing a name between the braces (`"edi`) for a list of settings; picking
  one adds it with its default value selected. After the colon, **Ctrl+Space** lists
  the values it accepts.
- Hover a setting's name to read what it does.
- A mistake (an unknown name, a value out of range, a missing comma) is underlined;
  hover it for the reason. A wrong value falls back to its default.

Here is an example of a file with a few settings changed:

```json
{
  // The editor
  "editor.fontFamily": "\"iA Writer Quattro S\", ui-monospace, monospace",
  "editor.fontSize": 15,
  "editor.lineHeight": 1.7,
  "editor.maxWidth": 72,          // characters; 0 uses the whole window
  "editor.padding": 32,
  "editor.wordWrap": "on",
  "editor.tabSize": 2,
  "editor.insertSpaces": true,
  "editor.autoClosingTags": true, // </Callout> when you type <Callout>
  "editor.cursorBlinking": "solid",
  "editor.renderLineHighlight": "none",
  "editor.formatOnSave": true,
  "editor.typewriterMode": false,
  "editor.focusMode": false,
  "editor.showFoldingControls": "always",

  // The window
  "window.opacity": 1,
  "window.pinnedOpacity": 0.85,       // while Always on Top (Ctrl+Cmd+T)
  "window.pinnedOverFullScreen": true,
  "window.restoreWindowsWithin": 120, // minutes; 0 never reopens

  // Markdown and the preview
  "markdown.images.folder": "images",
  "markdown.math.enabled": true,
  "markdown.copyRichText": true,
  "markdown.export.pdf.pageSize": "A4",
  "markdown.preview.scrollPreviewWithEditor": true,
  "markdown.preview.scrollEditorWithPreview": true,
  "markdown.preview.markEditorSelection": true,

  "workbench.statusBar.visible": true,
  "workbench.accentColor": "purple" // or pink, red, orange, yellow, green, graphite
}
```

**Cmd+=** and **Cmd+-** change the font size. With one window open they write
`editor.fontSize` here; with several, they change only the window in front.

### The window itself

- **Always on Top** (Ctrl+Cmd+T, or the pin in the title bar) keeps a note floating
  above other apps, at `window.pinnedOpacity`.
- **Ctrl+Opt+Left / Right** move the window to the left or right third of the screen,
  **Ctrl+Opt+Up** makes it full height, **Ctrl+Opt+Down** full width.

## 8. Styles

Two stylesheets sit next to `settings.json` and reload as soon as you save them.
Open them from the command bar: **Editor Stylesheet...** and **Preview
Stylesheet...**. Each starts with a guide listing every class and variable. Your rules
always win over the built-in look.

### editor.css: the writing window

Variables change colours everywhere at once; `.tok-*` classes target one kind of
Markdown:

```css
/* A warm, paper-like editor */
:root {
  --background: #fbf8f1;
  --foreground: #3a3631;
  --caret: #c2410c;
  --selection: #fde6c8;
  --active-line: transparent;
  --syntax-heading: #9a3412;
  --syntax-link: #0f766e;
}

/* Bigger headings, quieter markers */
.tok-heading1 { font-size: 1.5em; }
.tok-heading2 { font-size: 1.25em; }
.tok-mark { opacity: 0.35; }

/* Italic quotes */
.tok-quote { font-style: italic; }

/* Dark mode gets its own colours */
@media (prefers-color-scheme: dark) {
  :root {
    --background: #1c1b19;
    --foreground: #e7e2d8;
  }
}
```

### preview.css: the preview and exports

The preview is ordinary HTML inside `.preview-content`, so style it as any page:

```css
/* A book-like preview */
:root {
  --preview-font-family: "Iowan Old Style", Georgia, serif;
  --preview-heading-font-family: "Avenir Next", system-ui, sans-serif;
  --preview-font-size: 18px;
  --preview-line-height: 1.65;
  --preview-max-width: 38em;
  --preview-link: #0f766e;
}

.preview-content h1 {
  border-bottom: 1px solid var(--preview-rule);
  padding-bottom: 0.2em;
}

/* Restyle a component from outside it */
.callout { border-radius: 0; }

/* Mermaid diagrams take CSS variables too */
:root { --mermaid-font-family: var(--preview-font-family); }

/* Only in PDF exports */
@media print {
  .preview-content { font-size: 11pt; }
}
```

Code blocks in the preview use the same `--syntax-*` variables as the editor, but
`editor.css` does not reach the preview: set them in both files for one theme.

## 9. Environments

An environment is a kind of document (`lecture`, `journal`, `draft`) with its own
settings, stylesheets and components. Lecture notes can be in a serif font with a
narrow column, while your journal is in large type with focus mode on.

### Create one and use it

1. Command bar: **Change Environment...**, type a new name such as `journal`, and
   pick "new environment". Asta creates it and adds it to this document's front
   matter:

   ```yaml
   ---
   env: journal
   ---
   ```

2. **Open Environment Settings** and override only what differs:

   ```json
   {
     "editor.fontSize": 18,
     "editor.maxWidth": 64,
     "editor.focusMode": true,
     "editor.typewriterMode": true
   }
   ```

3. **Open Environment Stylesheet** and **Open Environment Preview Stylesheet** for
   its look. They apply after the global ones.

The status bar shows the environment of the document in front.

### For a whole folder

Instead of front matter in every file, **Set Folder Environment...** writes a
`.asta.json` in the document's folder:

```json
{ "env": "lecture" }
```

Every document in that folder and below uses it, unless its own front matter names
another.

### Components per environment

Each environment has its own `components` folder. A component there replaces the
global one of the same name, for that environment's documents only. So `<Header />`
can be a plain title in your notes and a full course banner in `lecture`.

**Show Environments Folder** reveals where all of this lives:

```
~/Library/Application Support/asta-md/
  settings.json
  editor.css
  preview.css
  components/
    Callout.html
    Signature.md
  environments/
    lecture/
      settings.json
      editor.css
      preview.css
      components/
        Header.html
```

## 10. Where to go from here

- [x] Read the tour
- [ ] Create `Callout` and `Signature`, and watch section 6 come alive
- [ ] Pick a font in `settings.json`
- [ ] Give the preview a look of your own in `preview.css`
- [ ] Make an environment for the kind of notes you write most

Lost? **Cmd+Shift+P** and type what you want to do.

<Signature />
