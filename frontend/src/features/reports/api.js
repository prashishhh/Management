import { readRegister, errorText } from '../registers/api.js';
import { reportPath } from './model/report.js';
export const requestReport = (period, signal) => readRegister(reportPath(period), signal);
export async function exportReport(report, type) {
  const response = await fetch('/api/v1/' + reportPath(report, type), {
    cache: 'no-store',
    redirect: 'error',
  });
  if (response.status === 403) window.dispatchEvent(new Event('office-session-check'));
  if (!response.ok) {
    const details = await response.json().catch(() => null);
    throw Error(
      details ? errorText(details) : 'Unable to export. Check your connection and try again.',
    );
  }
  const file = await response.blob();
  const mime =
    type === 'pdf'
      ? 'application/pdf'
      : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  if (!file.size || !file.type.startsWith(mime))
    throw Error('The report service returned an invalid file. Please retry.');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = 'office-' + report.from + '-' + report.to + '.' + type;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
