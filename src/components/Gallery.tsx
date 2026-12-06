import { useEffect, useRef, useState } from 'react';
import { X, ChevronLeft, ChevronRight, Images, Building2 } from 'lucide-react';

export function Gallery({ images, title }: { images: string[]; title: string }) {
    const [index, setIndex] = useState<number | null>(null);
    const touchX = useRef(0);
    const open = index !== null;
    const step = (by: number) => setIndex(i => (i === null ? i : (i + by + images.length) % images.length));

    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setIndex(null);
            if (e.key === 'ArrowLeft') step(-1);
            if (e.key === 'ArrowRight') step(1);
        };
        window.addEventListener('keydown', onKey);
        document.body.style.overflow = 'hidden';
        return () => {
            window.removeEventListener('keydown', onKey);
            document.body.style.overflow = '';
        };
    }, [open, images.length]); // eslint-disable-line react-hooks/exhaustive-deps

    if (!images.length) {
        return (
            <div className="grid h-64 place-items-center rounded-2xl bg-slate-100 text-slate-400">
                <div className="text-center"><Building2 className="mx-auto h-12 w-12" /><p className="mt-2 text-sm">No photos yet</p></div>
            </div>
        );
    }

    const side = images.slice(1, 3);

    return (
        <>
            <div className={`relative grid h-64 gap-2 overflow-hidden rounded-2xl sm:h-[420px] ${side.length ? 'md:grid-cols-3' : ''}`}>
                <button type="button" onClick={() => setIndex(0)} className={`h-full min-h-0 overflow-hidden bg-slate-100 ${side.length ? 'md:col-span-2' : ''}`}>
                    <img src={images[0]} alt={title} className="h-full w-full object-cover transition hover:scale-105" />
                </button>
                {side.length > 0 && (
                    <div className="hidden min-h-0 gap-2 md:grid" style={{ gridTemplateRows: `repeat(${side.length}, minmax(0, 1fr))` }}>
                        {side.map((src, i) => (
                            <button type="button" key={src} onClick={() => setIndex(i + 1)} className="min-h-0 overflow-hidden bg-slate-100">
                                <img src={src} alt={`${title} – photo ${i + 2}`} className="h-full w-full object-cover transition hover:scale-105" />
                            </button>
                        ))}
                    </div>
                )}
                <button type="button" onClick={() => setIndex(0)} className="no-print btn absolute bottom-3 right-3 bg-white/95 text-ink shadow btn-sm">
                    <Images className="h-4 w-4" /> {images.length === 1 ? 'View photo' : `View all ${images.length} photos`}
                </button>
            </div>

            {index !== null && (
                <div className="fixed inset-0 z-[160] flex flex-col bg-black/95" role="dialog" aria-modal="true" aria-label="Photo viewer">
                    <div className="flex items-center justify-between p-4 text-white">
                        <span className="text-sm font-semibold">{index + 1} / {images.length}</span>
                        <button onClick={() => setIndex(null)} aria-label="Close" className="rounded-full p-2 hover:bg-white/10"><X className="h-7 w-7" /></button>
                    </div>
                    <div className="relative flex min-h-0 flex-1 items-center justify-center px-2"
                        onTouchStart={e => { touchX.current = e.touches[0].clientX; }}
                        onTouchEnd={e => {
                            const dx = e.changedTouches[0].clientX - touchX.current;
                            if (Math.abs(dx) > 50) step(dx > 0 ? -1 : 1);
                        }}>
                        <img src={images[index]} alt={`${title} – photo ${index + 1}`} className="max-h-full max-w-full select-none object-contain" />
                        {images.length > 1 && (
                            <>
                                <button onClick={() => step(-1)} aria-label="Previous photo" className="absolute left-3 rounded-full bg-white/10 p-3 text-white hover:bg-white/25"><ChevronLeft className="h-7 w-7" /></button>
                                <button onClick={() => step(1)} aria-label="Next photo" className="absolute right-3 rounded-full bg-white/10 p-3 text-white hover:bg-white/25"><ChevronRight className="h-7 w-7" /></button>
                            </>
                        )}
                    </div>
                    <div className="flex justify-start gap-2 overflow-x-auto p-4 sm:justify-center">
                        {images.map((src, i) => (
                            <button key={src} onClick={() => setIndex(i)} className={`h-14 w-20 shrink-0 overflow-hidden rounded-lg border-2 ${i === index ? 'border-brand-400' : 'border-transparent opacity-50'}`}>
                                <img src={src} alt="" className="h-full w-full object-cover" />
                            </button>
                        ))}
                    </div>
                </div>
            )}
        </>
    );
}
