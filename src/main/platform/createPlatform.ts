import { MacPlatform } from './MacPlatform'
import type { Platform } from './Platform'
import { WindowsPlatform } from './WindowsPlatform'

export function createPlatform(nodePlatform: NodeJS.Platform = process.platform): Platform {
  switch (nodePlatform) {
    case 'darwin':
      return new MacPlatform()
    case 'win32':
      return new WindowsPlatform('windows')
    default:
      // Linux gets the Windows behaviour until it needs its own class.
      return new WindowsPlatform('linux')
  }
}
