import { Commands } from '@shared/commands/commands'
import type { DocumentExporter } from '../export/DocumentExporter'
import type { CommandContribution, CommandService } from './CommandService'

export class ExportCommands implements CommandContribution {
  constructor(private readonly exporter: DocumentExporter) {}

  register(commands: CommandService): void {
    commands.register(Commands.exportHtml.id, ({ window }) =>
      window ? this.exporter.export(window, 'html') : undefined
    )
    commands.register(Commands.exportPdf.id, ({ window }) =>
      window ? this.exporter.export(window, 'pdf') : undefined
    )
  }
}
