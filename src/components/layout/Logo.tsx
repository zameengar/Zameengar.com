import { Link } from 'react-router-dom';

/** Multi-colour mark: a house between two towers. Keep in step with public/favicon.svg. */
export const LogoMark = ({ className = 'h-10 w-10' }: { className?: string }) => (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
        <rect x="3" y="21" width="13" height="25" rx="3" fill="#3b82f6" />
        <rect x="32" y="10" width="13" height="36" rx="3" fill="#f59e0b" />
        <path d="M11 29 24 18l13 11v14a3 3 0 0 1-3 3H14a3 3 0 0 1-3-3Z" fill="#10b981" />
        <path d="M8 30 24 16.5 40 30" fill="none" stroke="#f43f5e" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M20 46V36a4 4 0 0 1 8 0v10Z" fill="#fff" />
        <circle cx="13" cy="9" r="5" fill="#8b5cf6" />
        <path d="M36.5 16h4m-4 7h4M7.5 27h4m-4 7h4" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
);

/** `light` means the logo sits on a dark background, whatever the theme. */
export const Logo = ({ light = false }: { light?: boolean }) => (
    <Link to="/" className={`logo flex items-center gap-2 ${light ? 'logo-on-dark' : ''}`} aria-label="Zameengar home">
        <LogoMark />
        <span className="text-[22px] font-extrabold leading-none tracking-tight">
            <span className="logo-word-1">Zameen</span><span className="logo-word-2">gar</span>
        </span>
    </Link>
);
