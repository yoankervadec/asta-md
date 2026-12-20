import type { ComponentLanguage } from '@shared/components/ComponentDefinition'

/**
 * Written to a new component's file. The guide is in YAML comments, inside the
 * front matter, so none of it reaches the component's output.
 */
export function componentTemplate(name: string, language: ComponentLanguage): string {
  const cssClass = name.replace(/(?<=[a-z0-9])(?=[A-Z])/g, '-').toLowerCase()
  const guide = `---
# The <${name}> component. Use it in a document:
#
#   <${name} title="Week 3" />
#   <${name} title="Week 3">Text between the tags goes to {{ children }}.</${name}>
#
# Parameters, under "params:":
#   title:                  required
#   date: "2026"            optional, with this default
#   by: "{{ doc.author }}"  a default may read the document's front matter
#   level: { required: true, default: "", description: Shown in completion }
#
# In the template below: {{ title }} (a parameter), {{ doc.author }} (the
# document's front matter), {{ children }} (the text between the tags).
${
  language === 'html'
    ? `# Values are HTML-escaped. A <style> block is added to the page once, however
# many times the component is used: prefix its classes with the component's name.`
    : `# Values are inserted as written, so they may contain Markdown.`
}
#
# Save to apply: documents using <${name}> update at once.
description: What <${name}> is for
params:
  title:
---
`
  if (language === 'markdown') return `${guide}**{{ title }}**\n\n{{ children }}\n`
  return `${guide}<style>
  .${cssClass} {
    border-left: 3px solid currentColor;
    padding-left: 12px;
  }
</style>
<div class="${cssClass}">
  <strong>{{ title }}</strong>
  {{ children }}
</div>
`
}
