import { Platform } from 'react-native';
import ReactNativeBlobUtil from 'react-native-blob-util';
import Share from 'react-native-share';

type TextFileOptions = {
  filename: string;
  contents: string;
  mimeType: string;
  title: string;
};

/**
 * Writes text to a cache file and opens the system share sheet.
 * Avoids Android Binder limits that break Share.share({ message }) for large CSV/JSON.
 */
export async function shareTextFile(options: TextFileOptions): Promise<void> {
  const path = `${ReactNativeBlobUtil.fs.dirs.CacheDir}/${options.filename}`;
  await ReactNativeBlobUtil.fs.writeFile(path, options.contents, 'utf8');

  try {
    await Share.open({
      title: options.title,
      subject: options.title,
      url: Platform.OS === 'android' ? `file://${path}` : path,
      type: options.mimeType,
      filename: options.filename.replace(/\.[^.]+$/, ''),
      failOnCancel: false,
    });
  } catch (error) {
    const message = shareErrorMessage(error);
    if (/cancel/i.test(message)) return;
    throw error instanceof Error ? error : new Error(message);
  }
}

/**
 * Saves text to the device Downloads folder (Android) or Documents (iOS).
 * Returns the absolute path where the file was written.
 */
export async function downloadTextFile(
  options: TextFileOptions,
): Promise<string> {
  if (Platform.OS === 'android') {
    return downloadAndroid(options);
  }
  return downloadIos(options);
}

async function downloadAndroid(options: TextFileOptions): Promise<string> {
  const cachePath = `${ReactNativeBlobUtil.fs.dirs.CacheDir}/${options.filename}`;
  await ReactNativeBlobUtil.fs.writeFile(cachePath, options.contents, 'utf8');

  try {
    const mediaPath = await ReactNativeBlobUtil.MediaCollection.copyToMediaStore(
      {
        name: options.filename,
        parentFolder: '',
        mimeType: options.mimeType,
      },
      'Download',
      cachePath,
    );
    return mediaPath || `${ReactNativeBlobUtil.fs.dirs.DownloadDir}/${options.filename}`;
  } catch {
    const dest = `${ReactNativeBlobUtil.fs.dirs.DownloadDir}/${options.filename}`;
    await ReactNativeBlobUtil.fs.writeFile(dest, options.contents, 'utf8');
    try {
      await ReactNativeBlobUtil.fs.scanFile([
        { path: dest, mime: options.mimeType },
      ]);
    } catch {
      // scan is best-effort on older Android
    }
    return dest;
  }
}

async function downloadIos(options: TextFileOptions): Promise<string> {
  const dest = `${ReactNativeBlobUtil.fs.dirs.DocumentDir}/${options.filename}`;
  await ReactNativeBlobUtil.fs.writeFile(dest, options.contents, 'utf8');
  try {
    await Share.open({
      url: dest,
      type: options.mimeType,
      filename: options.filename.replace(/\.[^.]+$/, ''),
      saveToFiles: true,
      failOnCancel: false,
    });
  } catch (error) {
    const message = shareErrorMessage(error);
    if (!/cancel/i.test(message)) {
      // File is still saved in app Documents even if Files picker fails/cancels
    }
  }
  return dest;
}

function shareErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (
    typeof error === 'object' &&
    error &&
    'message' in error &&
    typeof (error as { message: unknown }).message === 'string'
  ) {
    return (error as { message: string }).message;
  }
  return String(error);
}
