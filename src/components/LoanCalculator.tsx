import { useState } from 'react';
import { formatPrice, monthlyInstallment } from '../lib/format';

export function LoanCalculator({ price }: { price?: number }) {
    const [amount, setAmount] = useState(String(price ?? 10_000_000));
    const [down, setDown] = useState(30);
    const [rate, setRate] = useState('14');
    const [years, setYears] = useState(15);

    const total = Math.max(0, Number(amount) || 0);
    const downPayment = (total * down) / 100;
    const loan = total - downPayment;
    const monthly = monthlyInstallment(loan, Math.max(0, Number(rate) || 0), years);
    const interest = Math.max(0, monthly * years * 12 - loan);

    return (
        <div className="grid gap-6 md:grid-cols-2">
            <div className="space-y-4">
                <label className="block"><span className="label">Property price (PKR) · {formatPrice(total)}</span>
                    <input className="input" type="number" min={0} value={amount} onChange={e => setAmount(e.target.value)} />
                </label>
                <label className="block"><span className="label">Down payment · {down}% ({formatPrice(downPayment)})</span>
                    <input type="range" className="w-full accent-brand-700" min={10} max={90} step={5} value={down} onChange={e => setDown(Number(e.target.value))} />
                </label>
                <label className="block"><span className="label">Loan period · {years} years</span>
                    <input type="range" className="w-full accent-brand-700" min={1} max={25} value={years} onChange={e => setYears(Number(e.target.value))} />
                </label>
                <label className="block"><span className="label">Annual markup rate (%)</span>
                    <input className="input" type="number" min={0} step="0.25" value={rate} onChange={e => setRate(e.target.value)} />
                </label>
            </div>
            <div className="flex flex-col justify-center rounded-2xl bg-brand-950 p-6 text-white">
                <div className="text-sm text-brand-200">Estimated monthly installment</div>
                <div className="mt-1 text-3xl font-extrabold">{formatPrice(Math.round(monthly))}</div>
                <dl className="mt-5 space-y-2 border-t border-white/10 pt-4 text-sm">
                    {[['Down payment', downPayment], ['Loan amount', loan], ['Total markup', interest], ['Total payable', downPayment + loan + interest]].map(([label, value]) => (
                        <div key={label} className="flex justify-between gap-3">
                            <dt className="text-brand-200">{label}</dt>
                            <dd className="font-bold">{formatPrice(Math.round(value as number))}</dd>
                        </div>
                    ))}
                </dl>
                <p className="mt-4 text-xs text-brand-200/70">An estimate only. Banks set their own rates and terms.</p>
            </div>
        </div>
    );
}
