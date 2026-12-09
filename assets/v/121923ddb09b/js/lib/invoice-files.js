/**
 * Files the invoices pages hand the customer: an invoice's PDF, made out to
 * their billing details by the API, and the list as CSV, built here from the
 * rows on screen.
 */
import { api } from '../api.js';
import { invoiceNumber } from './invoices.js';

function save(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Revoked a moment later: a URL revoked in the same task can cancel the download.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Download `invoice` as the PDF `GET portal/invoices/{id}/pdf` renders. Throws what the API refused with. */
export async function downloadInvoicePdf(invoice) {
  const blob = await api.getBlob(`portal/invoices/${invoice.id}/pdf`);
  save(blob, `${invoiceNumber(invoice) || `invoice-${invoice.id}`}.pdf`);
}

/** Save `text` as a CSV file. The byte order mark lets a spreadsheet read it as UTF-8. */
export function saveCsv(text, filename) {
  save(new Blob(['\ufeff', text], { type: 'text/csv;charset=utf-8' }), filename);
}
