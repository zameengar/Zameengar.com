import { Link } from 'react-router-dom';
import SEO from '../components/SEO';

export default function NotFound() {
    return (
        <div className="container-x py-24 text-center">
            <SEO title="Page not found" description="This page does not exist." url="https://zameengar.com/404" noIndex />
            <div className="text-7xl font-extrabold text-brand-200">404</div>
            <h1 className="mt-3 text-2xl font-extrabold">We could not find that page</h1>
            <p className="mt-2 text-slate-500">The link may be old or mistyped.</p>
            <div className="mt-6 flex justify-center gap-3">
                <Link to="/" className="btn-primary">Go home</Link>
                <Link to="/properties" className="btn-outline">Browse properties</Link>
            </div>
        </div>
    );
}
