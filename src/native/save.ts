/**
 * Saving a backup in the installed app: browser downloads do nothing inside the native
 * web view, so the file is written to the app's cache and handed to the iOS share sheet.
 */
import type { SaveOutcome } from '../lib/download';

export async function nativeSaveFile(file: File, title: string): Promise<SaveOutcome> {
  const [{ Filesystem, Directory, Encoding }, { Share }] = await Promise.all([
    import('@capacitor/filesystem'),
    import('@capacitor/share'),
  ]);
  const written = await Filesystem.writeFile({
    path: file.name,
    directory: Directory.Cache,
    data: await file.text(),
    encoding: Encoding.UTF8,
  });
  try {
    await Share.share({ title, files: [written.uri] });
    return 'shared';
  } catch (e) {
    // The share sheet reports closing it as an error.
    if (e instanceof Error && /cancel/i.test(e.message)) return 'cancelled';
    throw e;
  }
}
