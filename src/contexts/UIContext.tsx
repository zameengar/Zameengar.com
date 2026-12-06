import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { Modal } from '../components/ui/Modal';

type Tone = 'success' | 'error' | 'info';
interface Toast { id: number; message: string; tone: Tone }

interface DialogOptions {
    title: string;
    message?: string;
    confirmLabel?: string;
    danger?: boolean;
    input?: { label: string; placeholder?: string; type?: string; defaultValue?: string };
}

interface UIContextType {
    toast: (message: string, tone?: Tone) => void;
    /** Resolves true when confirmed. */
    confirm: (options: DialogOptions) => Promise<boolean>;
    /** Resolves the entered text, or null when cancelled. */
    prompt: (options: DialogOptions) => Promise<string | null>;
}

const UIContext = createContext<UIContextType | undefined>(undefined);

export function UIProvider({ children }: { children: React.ReactNode }) {
    const [toasts, setToasts] = useState<Toast[]>([]);
    const [dialog, setDialog] = useState<DialogOptions | null>(null);
    const [value, setValue] = useState('');
    const resolver = useRef<(result: string | null) => void>(() => {});
    const nextId = useRef(0);

    const dismiss = (id: number) => setToasts(list => list.filter(t => t.id !== id));

    const toast = useCallback((message: string, tone: Tone = 'success') => {
        const id = ++nextId.current;
        setToasts(list => [...list.slice(-3), { id, message, tone }]);
        setTimeout(() => dismiss(id), tone === 'error' ? 7000 : 4000);
    }, []);

    const open = useCallback((options: DialogOptions) => {
        setValue(options.input?.defaultValue ?? '');
        setDialog(options);
        return new Promise<string | null>(resolve => { resolver.current = resolve; });
    }, []);

    const api = useMemo<UIContextType>(() => ({
        toast,
        confirm: async options => (await open(options)) !== null,
        prompt: open,
    }), [toast, open]);

    const close = (result: string | null) => {
        resolver.current(result);
        setDialog(null);
    };

    return (
        <UIContext.Provider value={api}>
            {children}

            {dialog && (
                <Modal title={dialog.title} onClose={() => close(null)}>
                    <form
                        onSubmit={e => { e.preventDefault(); close(value); }}
                        className="space-y-4"
                    >
                        {dialog.message && <p className="text-sm text-slate-600">{dialog.message}</p>}
                        {dialog.input && (
                            <label className="block">
                                <span className="label">{dialog.input.label}</span>
                                <input autoFocus className="input" type={dialog.input.type ?? 'text'} min={0}
                                    placeholder={dialog.input.placeholder} value={value} onChange={e => setValue(e.target.value)} />
                            </label>
                        )}
                        <div className="flex justify-end gap-2">
                            <button type="button" className="btn-outline" onClick={() => close(null)}>Cancel</button>
                            <button type="submit" className={dialog.danger ? 'btn-danger' : 'btn-primary'}>
                                {dialog.confirmLabel ?? 'Confirm'}
                            </button>
                        </div>
                    </form>
                </Modal>
            )}

            <div className="pointer-events-none fixed inset-x-4 bottom-4 z-[200] flex flex-col items-center gap-2 sm:left-auto sm:right-6 sm:items-end" role="status" aria-live="polite">
                {toasts.map(t => (
                    <div key={t.id} className="pointer-events-auto flex w-full max-w-sm animate-fade-up items-start gap-3 rounded-2xl bg-ink px-4 py-3 text-sm text-white shadow-lift">
                        {t.tone === 'success' && <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-brand-400" />}
                        {t.tone === 'error' && <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-400" />}
                        {t.tone === 'info' && <Info className="mt-0.5 h-5 w-5 shrink-0 text-accent-400" />}
                        <span className="flex-1">{t.message}</span>
                        <button onClick={() => dismiss(t.id)} aria-label="Dismiss"><X className="h-4 w-4 text-white/60" /></button>
                    </div>
                ))}
            </div>
        </UIContext.Provider>
    );
}

export const useUI = () => {
    const context = useContext(UIContext);
    if (!context) throw new Error('useUI must be used within a UIProvider');
    return context;
};
