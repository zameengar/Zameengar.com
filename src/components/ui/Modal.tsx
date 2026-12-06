import React, { useEffect } from 'react';
import { X } from 'lucide-react';

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);

    return (
        <div className="fixed inset-0 z-[150] flex items-end justify-center bg-ink/60 p-4 backdrop-blur-sm sm:items-center" onMouseDown={onClose}>
            <div role="dialog" aria-modal="true" aria-label={title}
                className="max-h-[90vh] w-full max-w-md animate-fade-up overflow-y-auto rounded-2xl bg-white p-6 shadow-lift"
                onMouseDown={e => e.stopPropagation()}>
                <div className="mb-4 flex items-center justify-between gap-4">
                    <h3 className="text-lg font-bold">{title}</h3>
                    <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
                        <X className="h-5 w-5" />
                    </button>
                </div>
                {children}
            </div>
        </div>
    );
}
