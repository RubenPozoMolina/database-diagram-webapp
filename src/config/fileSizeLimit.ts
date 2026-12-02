/**
 * Maximum allowed file size for JSON diagram imports.
 *
 * Configurable per FR-28: the application should reject files above a
 * configurable size limit (default 10 MB) with a clear message.
 *
 * Change this constant to adjust the limit. The default is 10 MB.
 */
export const MAX_IMPORT_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

/**
 * Human-readable description of the max import file size.
 */
export function maxImportFileSizeDescription(): string {
  const mb = MAX_IMPORT_FILE_SIZE / (1024 * 1024);
  return `${Number.isInteger(mb) ? mb : mb.toFixed(1)} MB`;
}
