import { Receipt, Donor } from '../models';
import { rangeMatch, istToday } from '../utils/dates';

const TZ = 'UTC'; // receiptDate is stored as a date-only value at UTC midnight
type Group = 'day' | 'month' | 'year' | 'category' | 'donor';

export async function series(group: Group, range: { from?: Date; to?: Date }, limit = 0) {
  const fmt = { day: '%Y-%m-%d', month: '%Y-%m', year: '%Y' } as const;
  const key = group === 'category' ? '$donationCategory'
    : group === 'donor' ? { id: '$donorId', name: '$donor.name', mobile: '$donor.mobileNumber' }
    : { $dateToString: { format: fmt[group], date: '$receiptDate', timezone: TZ } };
  const pipeline: any[] = [
    { $match: rangeMatch(range) },
    { $group: { _id: key, total: { $sum: '$amount' }, count: { $sum: 1 } } },
    { $sort: group === 'donor' || group === 'category' ? { total: -1 } : { _id: 1 } },
  ];
  if (limit) pipeline.push({ $limit: limit });
  const rows = await Receipt.aggregate(pipeline);
  return rows.map((x) => group === 'donor'
    ? { key: String(x._id.id ?? x._id.name), label: x._id.name, mobile: x._id.mobile, total: x.total, count: x.count }
    : { key: x._id, label: x._id, total: x.total, count: x.count });
}

export async function dashboard(range: { from?: Date; to?: Date }) {
  const today = istToday();
  const month = today.slice(0, 7), year = today.slice(0, 4);
  const sumFor = async (from: Date, to: Date) => {
    const [a] = await Receipt.aggregate([{ $match: { status: 'ACTIVE', receiptDate: { $gte: from, $lte: to } } }, { $group: { _id: null, t: { $sum: '$amount' } } }]);
    return a?.t ?? 0;
  };
  const d0 = new Date(today + 'T00:00:00Z');
  const m0 = new Date(`${month}-01T00:00:00Z`);
  const y0 = new Date(`${year}-01-01T00:00:00Z`);
  const end = new Date(Date.UTC(Number(year) + 1, 0, 1) - 1);
  const [totalReceipts, [all], todayTotal, monthTotal, yearTotal, donors, recent, monthly, yearly, category, topDonors] = await Promise.all([
    Receipt.countDocuments(),
    Receipt.aggregate([{ $match: { status: 'ACTIVE' } }, { $group: { _id: null, t: { $sum: '$amount' } } }]),
    sumFor(d0, new Date(d0.getTime() + 864e5 - 1)), sumFor(m0, end), sumFor(y0, end),
    Donor.countDocuments(),
    Receipt.find().sort({ receiptNumber: -1 }).limit(8).lean(),
    series('month', range), series('year', {}), series('category', range), series('donor', range, 10),
  ]);
  return {
    cards: { totalReceipts, totalDonations: all?.t ?? 0, today: todayTotal, month: monthTotal, year: yearTotal, uniqueDonors: donors },
    recent, monthly, yearly, category, topDonors,
  };
}
