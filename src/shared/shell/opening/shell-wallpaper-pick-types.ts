export const MAX_WALLPAPER_IMAGE_UPLOAD_BYTES = 20 * 1024 * 1024

export type WallpaperImagePickResult =
  | { ok: true; dataUrl: string; fileName: string }
  | { ok: false; reason: 'unsupported' | 'too-large' }
  | null
