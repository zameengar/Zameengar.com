import { Link } from 'react-router-dom';
import { Heart, MapPin, BedDouble, Bath, Ruler, BadgeCheck, GitCompareArrows, Camera, Building2 } from 'lucide-react';
import type { Property } from '../lib/types';
import { formatPrice, locationLine, priceSuffix, sortedImages, timeAgo } from '../lib/format';
import { useFavorites } from '../contexts/FavoritesContext';
import { useUI } from '../contexts/UIContext';
import { COMPARE_KEY, MAX_COMPARE, useLocalList } from '../lib/localStore';
import { listingBadge } from '../lib/features';

export function useCompare() {
    const [ids, update] = useLocalList<string>(COMPARE_KEY);
    const { toast } = useUI();
    const toggle = (id: string) => {
        if (ids.includes(id)) update(list => list.filter(i => i !== id));
        else if (ids.length >= MAX_COMPARE) toast(`You can compare up to ${MAX_COMPARE} properties at a time.`, 'info');
        else update(list => [...list, id]);
    };
    return { ids, toggle, clear: () => update(() => []), remove: (id: string) => update(list => list.filter(i => i !== id)) };
}

export function PropertyCard({ property }: { property: Property }) {
    const { isFavorite, toggleFavorite } = useFavorites();
    const compare = useCompare();
    const images = sortedImages(property.property_images);
    const saved = isFavorite(property.id);
    const comparing = compare.ids.includes(property.id);
    const badge = listingBadge(property);

    return (
        <article className="card group relative flex flex-col overflow-hidden transition hover:-translate-y-1 hover:shadow-lift">
            <div className="relative aspect-[4/3] overflow-hidden bg-slate-100">
                {images[0] ? (
                    <img src={images[0].image_url} alt={property.title} loading="lazy" decoding="async"
                        className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
                ) : (
                    <div className="grid h-full place-items-center text-slate-300"><Building2 className="h-12 w-12" /></div>
                )}
                <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/50 to-transparent" />
                <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                    <span className="badge bg-white text-ink">For {property.purpose}</span>
                    {property.is_featured && <span className="badge bg-accent-400 text-ink">Featured</span>}
                    {badge && <span className={`badge ${badge.style}`}>{badge.label}</span>}
                </div>
                {images.length > 1 && (
                    <span className="absolute bottom-3 right-3 flex items-center gap-1 text-xs font-semibold text-white">
                        <Camera className="h-4 w-4" /> {images.length}
                    </span>
                )}
                {property.is_verified && (
                    <span className="badge absolute bottom-3 left-3 bg-brand-600 text-white"><BadgeCheck className="h-3.5 w-3.5" /> Verified</span>
                )}
            </div>

            <div className="flex flex-1 flex-col p-4">
                <div className="flex items-baseline justify-between gap-2">
                    <div className="text-xl font-extrabold text-brand-800">
                        {formatPrice(property.price)}<span className="text-xs font-semibold text-slate-400">{priceSuffix(property)}</span>
                    </div>
                    <span className="shrink-0 text-xs text-slate-400">{timeAgo(property.created_at)}</span>
                </div>
                <h3 className="mt-1 line-clamp-1 font-bold">
                    {/* Stretched link: the whole card is clickable, the buttons below sit above it */}
                    <Link to={`/properties/${property.id}`} className="after:absolute after:inset-0">{property.title}</Link>
                </h3>
                <p className="mt-1 flex items-center gap-1 text-sm text-slate-500">
                    <MapPin className="h-4 w-4 shrink-0" /> <span className="line-clamp-1">{locationLine(property)}</span>
                </p>
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t border-slate-100 pt-3 text-sm font-semibold text-slate-600">
                    {!!property.bedrooms && <span className="flex items-center gap-1.5"><BedDouble className="h-4 w-4 text-slate-400" />{property.bedrooms}</span>}
                    {!!property.bathrooms && <span className="flex items-center gap-1.5"><Bath className="h-4 w-4 text-slate-400" />{property.bathrooms}</span>}
                    <span className="flex items-center gap-1.5"><Ruler className="h-4 w-4 text-slate-400" />{property.area_value} {property.area_unit}</span>
                </div>
            </div>

            <div className="absolute right-3 top-3 z-10 flex flex-col gap-2">
                <button type="button" onClick={() => toggleFavorite(property.id)}
                    aria-label={saved ? 'Remove from saved' : 'Save property'} aria-pressed={saved}
                    className={`grid h-9 w-9 place-items-center rounded-full shadow transition hover:scale-110 ${saved ? 'bg-red-500 text-white' : 'bg-white/95 text-slate-600'}`}>
                    <Heart className={`h-4 w-4 ${saved ? 'fill-current' : ''}`} />
                </button>
                <button type="button" onClick={() => compare.toggle(property.id)}
                    aria-label={comparing ? 'Remove from compare' : 'Add to compare'} aria-pressed={comparing} title="Compare"
                    className={`grid h-9 w-9 place-items-center rounded-full shadow transition hover:scale-110 ${comparing ? 'bg-brand-700 text-white' : 'bg-white/95 text-slate-600'}`}>
                    <GitCompareArrows className="h-4 w-4" />
                </button>
            </div>
        </article>
    );
}
