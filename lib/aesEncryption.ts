import crypto from 'crypto';

function encryptDotNetPassword(password: string) {
  const encryptionKey = 'MAKV2SPBNI99212';
  const salt = Buffer.from([
    0x49, 0x76, 0x61, 0x6e, 0x20, 0x4d, 0x65, 0x64, 0x76, 0x65, 0x64, 0x65,
    0x76,
  ]);

  const clearBytes = Buffer.from(password, 'utf16le');
  const derived = crypto.pbkdf2Sync(encryptionKey, salt, 1000, 48, 'sha1');
  const aesKey = derived.subarray(0, 32);
  const iv = derived.subarray(32, 48);
  const cipher = crypto.createCipheriv('aes-256-cbc', aesKey, iv);

  return Buffer.concat([cipher.update(clearBytes), cipher.final()]).toString(
    'base64',
  );
}

/**
 * Decrypt password encrypted with .NET AES encryption
 */
export function decryptPassword(encryptedPassword: string): string | null {
  const trimmed = encryptedPassword.trim();
  if (!trimmed) return null;

  try {
    const encryptionKey = 'MAKV2SPBNI99212';
    const salt = Buffer.from([
      0x49, 0x76, 0x61, 0x6e, 0x20, 0x4d, 0x65, 0x64, 0x76, 0x65, 0x64, 0x65,
      0x76,
    ]);

    const encryptedBytes = Buffer.from(trimmed, 'base64');
    const derived = crypto.pbkdf2Sync(encryptionKey, salt, 1000, 48, 'sha1');
    const aesKey = derived.subarray(0, 32);
    const iv = derived.subarray(32, 48);
    const decipher = crypto.createDecipheriv('aes-256-cbc', aesKey, iv);

    return Buffer.concat([decipher.update(encryptedBytes), decipher.final()]).toString(
      'utf16le',
    );
  } catch {
    // Return null if decryption fails (password might not be encrypted)
    return null;
  }
}

export function comparePassword(password: string, storedPassword: string) {
  const trimmedStoredPassword = storedPassword.trim();

  return (
    password === trimmedStoredPassword ||
    encryptDotNetPassword(password) === trimmedStoredPassword
  );
}
