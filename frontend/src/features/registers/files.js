export const MAX_FILES = 10;
export function fileSize(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return Math.round(bytes / 1024) + ' KB';
  return (bytes / 1024 / 1024).toFixed(1) + ' MB';
}
/** The reason a chosen file cannot be used, or an empty string. */
export function fileProblem(file) {
  if (!/\.(pdf|png|jpe?g)$/i.test(file.name)) return 'Choose a PDF, PNG or JPEG file.';
  if (!file.size) return 'This file is empty.';
  if (file.size > 10 * 1024 * 1024) return 'This file is larger than 10 MB.';
  return '';
}
export const countFiles = (n, noun = 'file') => n + ' ' + noun + (n === 1 ? '' : 's');
