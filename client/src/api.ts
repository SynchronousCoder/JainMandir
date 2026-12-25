import axios from 'axios';

export const api = axios.create({ baseURL: '/api' });
api.interceptors.request.use((c) => { const t = localStorage.getItem('token'); if (t) c.headers.Authorization = `Bearer ${t}`; return c; });
api.interceptors.response.use((r) => r, (e) => {
  if (e.response?.status === 401 && !e.config.url?.includes('/auth/login')) { localStorage.removeItem('token'); localStorage.removeItem('user'); location.href = '/login'; }
  return Promise.reject(e);
});
export const errMsg = (e: any): string => {
  const d = e?.response?.data;
  if (d?.details?.length && d.details[0]?.message) return d.details.map((x: any) => x.message).join('; ');
  return d?.error || e?.message || 'Something went wrong';
};

export const inr = (n: number) => '₹' + (n ?? 0).toLocaleString('en-IN');
export const fmtDate = (d: string | Date) => { const x = new Date(d); return `${String(x.getUTCDate()).padStart(2, '0')}/${String(x.getUTCMonth() + 1).padStart(2, '0')}/${x.getUTCFullYear()}`; };
export const isoDate = (d: string | Date) => new Date(d).toISOString().slice(0, 10);

export const CATEGORIES = ['Temple Construction', 'Monthly Donation', 'Puja Material', 'Other'];

export interface Receipt {
  _id: string; receiptNumber: number; receiptDate: string; donorId?: string;
  donor: { name: string; fatherOrHusbandName?: string; address?: string; mobileNumber?: string; email?: string };
  donationCategory: string; donationDescription?: string; amount: number; amountInWords: string; receivedBy?: string;
  status: 'ACTIVE' | 'CANCELLED'; cancelReason?: string;
}
export interface Donor { _id: string; name: string; fatherOrHusbandName?: string; address?: string; mobileNumber?: string; email?: string; totalDonations: number; totalReceipts: number; lastDonationDate?: string }

export async function fetchBlob(url: string, opts: { method?: 'get' | 'post'; data?: any } = {}) {
  const r = await api.request({ url, method: opts.method || 'get', data: opts.data, responseType: 'blob' });
  return r.data as Blob;
}
export async function openPdf(id: string, o: { duplicate?: boolean; size?: 'A4' | 'A5' } = {}) {
  const b = await fetchBlob(`/receipts/${id}/pdf?${new URLSearchParams({ ...(o.duplicate ? { duplicate: '1' } : {}), ...(o.size ? { size: o.size } : {}) })}`);
  window.open(URL.createObjectURL(b), '_blank');
}
export async function downloadFile(url: string, filename: string) {
  const b = await fetchBlob(url);
  const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export const downloadPdf = (r: Receipt, o: { duplicate?: boolean; size?: 'A4' | 'A5' } = {}) =>
  downloadFile(`/receipts/${r._id}/pdf?download=1${o.duplicate ? '&duplicate=1' : ''}${o.size ? '&size=' + o.size : ''}`, `receipt-${r.receiptNumber}${o.duplicate ? '-duplicate' : ''}.pdf`);
export async function printPdf(id: string, o: { duplicate?: boolean; size?: 'A4' | 'A5' } = {}) {
  const b = await fetchBlob(`/receipts/${id}/pdf?${new URLSearchParams({ ...(o.duplicate ? { duplicate: '1' } : {}), ...(o.size ? { size: o.size } : {}) })}`);
  const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'; f.src = URL.createObjectURL(b);
  f.onload = () => { f.contentWindow?.focus(); f.contentWindow?.print(); setTimeout(() => f.remove(), 60000); };
  document.body.appendChild(f);
}
