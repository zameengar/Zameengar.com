import { Link } from 'react-router-dom';
import { Bookmark, Search, Trash2 } from 'lucide-react';
import { EmptyState, PageHeader } from '../../components/ui/bits';
import { SEARCHES_KEY, useLocalList, type SavedSearch } from '../../lib/localStore';
import { formatDate } from '../../lib/format';

export default function SavedSearches() {
    const [searches, update] = useLocalList<SavedSearch>(SEARCHES_KEY);

    return (
        <>
            <PageHeader title="Saved searches" text="Stored in this browser." />
            {!searches.length ? (
                <EmptyState icon={Bookmark} title="No saved searches" text="Set filters on the search page and press Save search."
                    action={<Link to="/properties" className="btn-primary">Search properties</Link>} />
            ) : (
                <div className="space-y-3">
                    {searches.map(s => (
                        <div key={s.query} className="card flex items-center justify-between gap-3 p-4">
                            <div className="min-w-0">
                                <div className="truncate font-bold text-ink">{s.name}</div>
                                <div className="text-xs text-slate-400">Saved {formatDate(s.createdAt)}</div>
                            </div>
                            <div className="flex gap-2">
                                <Link to={`/properties?${s.query}`} className="btn-primary btn-sm"><Search className="h-4 w-4" /> Run</Link>
                                <button onClick={() => update(list => list.filter(i => i.query !== s.query))} className="btn-outline btn-sm !text-red-600" aria-label="Delete search"><Trash2 className="h-4 w-4" /></button>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </>
    );
}
