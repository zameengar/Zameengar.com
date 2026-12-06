import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Calculator, Ruler, HardHat } from 'lucide-react';
import SEO from '../components/SEO';
import { LoanCalculator } from '../components/LoanCalculator';
import { AREA_UNITS } from '../lib/constants';
import { convertArea, formatPrice, SQFT_PER_UNIT } from '../lib/format';

function AreaConverter() {
    const [value, setValue] = useState('10');
    const [from, setFrom] = useState('Marla');
    const n = Math.max(0, Number(value) || 0);

    return (
        <div className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-2">
                <label><span className="label">Value</span><input className="input" type="number" min={0} value={value} onChange={e => setValue(e.target.value)} /></label>
                <label><span className="label">Unit</span>
                    <select className="input" value={from} onChange={e => setFrom(e.target.value)}>{AREA_UNITS.map(u => <option key={u}>{u}</option>)}</select>
                </label>
            </div>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                {AREA_UNITS.map(u => (
                    <div key={u} className={`rounded-2xl p-4 ${u === from ? 'bg-brand-950 text-white' : 'bg-slate-50'}`}>
                        <div className="text-xs font-bold uppercase opacity-60">{u}</div>
                        <div className="mt-1 break-all text-xl font-extrabold">{convertArea(n, from, u).toLocaleString('en-PK', { maximumFractionDigits: 3 })}</div>
                    </div>
                ))}
            </div>
            <p className="text-xs text-slate-400">Uses 1 Marla = {SQFT_PER_UNIT.Marla} sq. ft. and 1 Kanal = 20 Marla. Some areas measure a Marla as 272.25 sq. ft., so check locally.</p>
        </div>
    );
}

// Default grey-structure and finishing rates per covered sq. ft. Editable because market rates change.
const QUALITY = { Standard: 5500, Premium: 7000, Luxury: 9500 };

function ConstructionCalculator() {
    const [plot, setPlot] = useState('5');
    const [unit, setUnit] = useState('Marla');
    const [floors, setFloors] = useState(2);
    const [rate, setRate] = useState(String(QUALITY.Standard));
    const covered = convertArea(Math.max(0, Number(plot) || 0), unit, 'Sq. Ft.') * 0.8 * floors;
    const total = covered * Math.max(0, Number(rate) || 0);

    return (
        <div className="grid gap-6 md:grid-cols-2">
            <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                    <label><span className="label">Plot size</span><input className="input" type="number" min={0} value={plot} onChange={e => setPlot(e.target.value)} /></label>
                    <label><span className="label">Unit</span><select className="input" value={unit} onChange={e => setUnit(e.target.value)}>{AREA_UNITS.map(u => <option key={u}>{u}</option>)}</select></label>
                </div>
                <label className="block"><span className="label">Floors</span>
                    <select className="input" value={floors} onChange={e => setFloors(Number(e.target.value))}>{[1, 2, 3, 4].map(f => <option key={f}>{f}</option>)}</select>
                </label>
                <div>
                    <span className="label">Quality</span>
                    <div className="flex flex-wrap gap-2">
                        {Object.entries(QUALITY).map(([label, r]) => (
                            <button key={label} type="button" onClick={() => setRate(String(r))} className={rate === String(r) ? 'chip-on' : 'chip-off'}>{label}</button>
                        ))}
                    </div>
                </div>
                <label className="block"><span className="label">Rate per covered sq. ft. (PKR)</span>
                    <input className="input" type="number" min={0} value={rate} onChange={e => setRate(e.target.value)} />
                </label>
            </div>
            <div className="flex flex-col justify-center rounded-2xl bg-brand-950 p-6 text-white">
                <div className="text-sm text-brand-200">Estimated construction cost</div>
                <div className="mt-1 text-3xl font-extrabold">{formatPrice(Math.round(total))}</div>
                <p className="mt-3 text-sm text-brand-200">Covered area ≈ {Math.round(covered).toLocaleString('en-PK')} sq. ft. (80% of the plot × {floors} floors)</p>
                <p className="mt-4 text-xs text-brand-200/70">Rough planning figure only. Default rates are placeholders, so enter your contractor’s current rate.</p>
            </div>
        </div>
    );
}

const TOOLS = [
    { key: 'loan', label: 'Home Loan', icon: Calculator, render: () => <LoanCalculator /> },
    { key: 'area', label: 'Area Converter', icon: Ruler, render: () => <AreaConverter /> },
    { key: 'construction', label: 'Construction Cost', icon: HardHat, render: () => <ConstructionCalculator /> },
];

export default function Tools() {
    const [params, setParams] = useSearchParams();
    const active = TOOLS.find(t => t.key === params.get('tool')) ?? TOOLS[0];

    return (
        <div className="container-x max-w-4xl py-8">
            <SEO title="Property Tools & Calculators" description="Home loan calculator, area unit converter and construction cost estimator." url="https://zameengar.com/tools" />
            <h1 className="section-title">Property Tools</h1>
            <div className="mt-5 flex gap-2 overflow-x-auto pb-1">
                {TOOLS.map(({ key, label, icon: Icon }) => (
                    <button key={key} onClick={() => setParams({ tool: key }, { replace: true })} className={`shrink-0 ${active.key === key ? 'chip-on' : 'chip-off'}`}>
                        <Icon className="h-4 w-4" /> {label}
                    </button>
                ))}
            </div>
            <div className="card mt-5 p-5 sm:p-7">
                <h2 className="mb-5 text-xl font-extrabold">{active.label}</h2>
                {active.render()}
            </div>
        </div>
    );
}
