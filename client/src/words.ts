const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
const b100 = (n: number) => (n < 20 ? ones[n] : tens[Math.floor(n / 10)] + (n % 10 ? ' ' + ones[n % 10] : ''));
const b1000 = (n: number) => (n >= 100 ? ones[Math.floor(n / 100)] + ' Hundred' + (n % 100 ? ' ' : '') : '') + (n % 100 ? b100(n % 100) : '');
export function amountToWords(amount: number): string {
  if (!Number.isInteger(amount) || amount <= 0) return '';
  let n = amount; const p: string[] = [];
  const cr = Math.floor(n / 1e7); n %= 1e7; const la = Math.floor(n / 1e5); n %= 1e5; const th = Math.floor(n / 1e3); n %= 1e3;
  if (cr) p.push((cr >= 100 ? amountToWords(cr).replace(/ Rupees? Only$/, '') : b1000(cr)) + ' Crore');
  if (la) p.push(b100(la) + ' Lakh'); if (th) p.push(b100(th) + ' Thousand'); if (n) p.push(b1000(n));
  return p.join(' ') + (amount === 1 ? ' Rupee Only' : ' Rupees Only');
}
