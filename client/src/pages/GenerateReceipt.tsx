import { useState } from 'react';
import { Receipt } from '../api';
import ReceiptForm from '../components/ReceiptForm';
import ReceiptActions from '../components/ReceiptActions';
import { PageTitle } from '../components/ui';
import { inr } from '../api';

export default function GenerateReceipt() {
  const [last, setLast] = useState<Receipt | null>(null);
  return (<div className="mx-auto max-w-3xl">
    <PageTitle>Generate Receipt</PageTitle>
    {last && <div className="card mb-4 border-emerald-300 bg-emerald-50">
      <p className="mb-2 text-sm font-medium text-emerald-900">Receipt #{last.receiptNumber} saved — {last.donor.name}, {inr(last.amount)}</p>
      <ReceiptActions r={last} /></div>}
    <ReceiptForm onSaved={setLast} />
  </div>);
}
