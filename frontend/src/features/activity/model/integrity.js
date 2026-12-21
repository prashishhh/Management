export const issues = {
  database_check_failed: 'Database check failed',
  broken_link: 'A linked record is missing',
  archive_state: 'Archive status differs from the last event',
  missing_history: 'No record history available',
  snapshot_mismatch: 'Record differs from the latest snapshot',
  legacy_snapshot_unavailable: 'Earlier event has no snapshot',
  missing_record: 'Record missing from the register',
  unexpected_document_directory: 'Unexpected document directory',
  unlinked_file: 'File has no linked document',
  unexpected_path: 'Unexpected attachment path',
  checksum_mismatch: 'File contents differ from the stored checksum',
  missing_file: 'Attachment is missing',
  unreadable_file: 'Attachment could not be read',
};
export function groupIssues(results) {
  const groups = new Map();
  for (const item of results) groups.set(item.issue, (groups.get(item.issue) || 0) + 1);
  return Array.from(groups);
}
