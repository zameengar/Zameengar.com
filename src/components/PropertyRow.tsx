import { Link } from 'react-router-dom';
import { Heart, BedDouble, Bath, Ruler, BadgeCheck, GitCompareArrows, Camera, Building2, Mail } from 'lucide-react';
import type { Property } from '../lib/types';
import { formatPrice, locationLine, priceSuffix, sortedImages, timeAgo } from '../lib/format';
import { useFavorites } from '../contexts/FavoritesContext';
import { useCompare } from './PropertyCard';
import { ContactButtons } from './ContactButtons';
import { listingBadge } from '../lib/features';

/** Horizontal listing used by the search results, the way large portals present them. */
export function PropertyRow({ property }: { property: Property & { owner?: { full_name: string | null; phone: string | null } | null } }) {
    const { isFavorite, toggleFavorite } = useFavorites();
    const compare = useCompare();
    const images = sortedImages(property.property_images);
    const saved = isFavorite(property.id);
    const comparing = compare.ids.includes(property.id);
    const link = `/properties/${property.id}`;

    return (
        <article className={`card group flex flex-col overflow-hidden transition hover:shadow-lift sm:flex-row ${property.is_featured ? 'ring-2 ring-accent-300' : ''}`}>
            <Link to={link} className="relative block aspect-[4/3] shrink-0 overflow-hidden bg-slate-100 sm:aspect-auto sm:w-72" aria-label={property.title}>
                {images[0] ? (
                    <img src={images[0].image_url} alt={property.title} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-105" />
                ) : (
                    <span className="absolute inset-0 grid place-items-center text-slate-300"><Building2 className="h-12 w-12" /></span>
                )}
                <span className="absolute left-3 top-3 flex gap-1.5">
                    {property.is_featured && <span className="badge bg-accent-400 text-ink">Featured</span>}
                    {listingBadge(property) && <span className={`badge ${listingBadge(property)!.style}`}>{listingBadge(property)!.label}</span>}
                    {property.is_verified && <span className="badge bg-brand-600 text-white"><BadgeCheck className="h-3.5 w-3.5" /> Verified</span>}
                </span>
                {images.length > 1 && (
                    <span className="badge absolute bottom-3 left-3 bg-black/60 text-white"><Camera className="h-3.5 w-3.5" /> {images.length}</span>
                )}
            </Link>

            <div className="flex min-w-0 flex-1 flex-col p-4 sm:p-5">
                <div className="flex items-start justify-between gap-3">
                    <div className="text-2xl font-extrabold text-brand-800">
                        {formatPrice(property.price)}<span className="text-sm font-semibold text-slate-400">{priceSuffix(property)}</span>
                    </div>
                    <div className="flex gap-1.5">
                        <button type="button" onClick={() => compare.toggle(property.id)} aria-pressed={comparing} title="Compare" aria-label="Compare"
                            className={`grid h-9 w-9 place-items-center rounded-full border ${comparing ? 'border-brand-700 bg-brand-700 text-white' : 'border-slate-200 text-slate-500 hover:text-brand-700'}`}>
                            <GitCompareArrows className="h-4 w-4" />
                        </button>
                        <button type="button" onClick={() => toggleFavorite(property.id)} aria-pressed={saved} aria-label={saved ? 'Remove from saved' : 'Save property'}
                            className={`grid h-9 w-9 place-items-center rounded-full border ${saved ? 'border-red-500 bg-red-500 text-white' : 'border-slate-200 text-slate-500 hover:text-red-500'}`}>
                            <Heart className={`h-4 w-4 ${saved ? 'fill-current' : ''}`} />
                        </button>
                    </div>
                </div>

                <p className="mt-1 line-clamp-1 text-sm text-slate-500">{locationLine(property)}</p>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold text-slate-600">
                    {!!property.bedrooms && <span className="flex items-center gap-1.5"><BedDouble className="h-4 w-4 text-slate-400" />{property.bedrooms} Beds</span>}
                    {!!property.bathrooms && <span className="flex items-center gap-1.5"><Bath className="h-4 w-4 text-slate-400" />{property.bathrooms} Baths</span>}
                    <span className="flex items-center gap-1.5"><Ruler className="h-4 w-4 text-slate-400" />{property.area_value} {property.area_unit}</span>
                </div>
                <h3 className="mt-3 line-clamp-1 text-base font-bold"><Link to={link} className="hover:text-brand-700">{property.title}</Link></h3>
                {property.description && <p className="mt-1 line-clamp-2 text-sm text-slate-500">{property.description}</p>}

                <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
                    {property.owner?.phone && <ContactButtons phone={property.owner.phone} property={property} />}
                    <Link to={`${link}#contact`} className="btn-outline btn-sm"><Mail className="h-4 w-4" /> Email</Link>
                    <span className="ml-auto text-xs text-slate-400">Added {timeAgo(property.created_at).toLowerCase()}</span>
                </div>
            </div>
        </article>
    );
}
