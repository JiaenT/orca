import { BrowserWindow } from 'electron'
import { readFile, stat } from 'node:fs/promises'
import { basename, extname } from 'node:path'
import { translateMain } from '../../i18n/main-i18n'
import {
  MAX_WALLPAPER_IMAGE_UPLOAD_BYTES,
  type WallpaperImagePickResult
} from '../../../shared/shell/opening/shell-wallpaper-pick-types'
import { showSingleFlightOpenDialog } from '../dialogs/single-flight-open-dialog'
import type { IpcHandleRegistrar } from '../lazy-ipc-handle-group'

const WALLPAPER_MIME_TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.bmp': 'image/bmp'
}

export function registerShellWallpaperPickerHandler(ipc: IpcHandleRegistrar): void {
  ipc.handle('shell:pickWallpaperImage', async (event): Promise<WallpaperImagePickResult> => {
    const result = await showSingleFlightOpenDialog(
      {
        properties: ['openFile'],
        filters: [
          {
            name: translateMain('native.dialog.images', 'Images'),
            extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp']
          }
        ]
      },
      BrowserWindow.fromWebContents(event.sender)
    )
    if (result.canceled || result.filePaths.length === 0) {
      return null
    }

    const filePath = result.filePaths[0]
    const extension = extname(filePath).toLowerCase()
    const mimeType = WALLPAPER_MIME_TYPES[extension]
    if (!mimeType) {
      return { ok: false, reason: 'unsupported' }
    }

    const stats = await stat(filePath)
    if (stats.size > MAX_WALLPAPER_IMAGE_UPLOAD_BYTES) {
      return { ok: false, reason: 'too-large' }
    }

    const buffer = await readFile(filePath)
    return {
      ok: true,
      dataUrl: `data:${mimeType};base64,${buffer.toString('base64')}`,
      fileName: basename(filePath)
    }
  })
}
