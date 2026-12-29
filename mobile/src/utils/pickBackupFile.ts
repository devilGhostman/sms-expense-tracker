import {
  errorCodes,
  isErrorWithCode,
  keepLocalCopy,
  pick,
  types,
} from '@react-native-documents/picker';
import ReactNativeBlobUtil from 'react-native-blob-util';

/**
 * Opens the system file manager, lets the user pick a Ledger backup JSON,
 * and returns its UTF-8 contents. Returns null if the user cancels.
 */
export async function pickBackupJsonContents(): Promise<string | null> {
  try {
    const [file] = await pick({
      type: [types.json, types.plainText, 'application/octet-stream'],
      allowMultiSelection: false,
      mode: 'import',
    });
    if (!file?.uri) {
      throw new Error('No file selected');
    }

    const fileName = file.name?.endsWith('.json')
      ? file.name
      : `ledger-backup-${Date.now()}.json`;

    const [localCopy] = await keepLocalCopy({
      files: [
        {
          uri: file.uri,
          fileName,
        },
      ],
      destination: 'cachesDirectory',
    });

    if (localCopy.status !== 'success' || !localCopy.localUri) {
      throw new Error(
        localCopy.status === 'error'
          ? localCopy.copyError || 'Could not read the selected file'
          : 'Could not read the selected file',
      );
    }

    const path = localCopy.localUri.replace(/^file:\/\//, '');
    return ReactNativeBlobUtil.fs.readFile(path, 'utf8');
  } catch (error) {
    if (
      isErrorWithCode(error) &&
      error.code === errorCodes.OPERATION_CANCELED
    ) {
      return null;
    }
    throw error instanceof Error ? error : new Error(String(error));
  }
}
