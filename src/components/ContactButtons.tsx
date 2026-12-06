import { Phone, MessageCircle } from 'lucide-react';
import type { Property } from '../lib/types';
import { formatPrice, whatsappNumber } from '../lib/format';
import { trackEvent } from '../lib/features';

export function whatsappLink(phone: string, property: Pick<Property, 'id' | 'title' | 'price'>) {
    const text = `Hi, I am interested in your property on Zameengar:\n*${property.title}*\nPrice: ${formatPrice(property.price)}\nLink: ${window.location.origin}/properties/${property.id}`;
    return `https://wa.me/${whatsappNumber(phone)}?text=${encodeURIComponent(text)}`;
}

export function ContactButtons({ phone, property, size = 'sm' }: {
    phone: string; property: Pick<Property, 'id' | 'title' | 'price'>; size?: 'sm' | 'md';
}) {
    const sizing = size === 'sm' ? 'btn-sm' : 'flex-1';
    return (
        <>
            <a href={`tel:${phone.replace(/[^\d+]/g, '')}`} className={`btn-primary ${sizing}`} onClick={() => trackEvent(property.id, 'call')}>
                <Phone className="h-4 w-4" /> Call
            </a>
            <a href={whatsappLink(phone, property)} target="_blank" rel="noopener noreferrer" onClick={() => trackEvent(property.id, 'whatsapp')}
                className={`btn ${sizing} bg-[#25D366] text-white hover:bg-[#1fb959]`}>
                <MessageCircle className="h-4 w-4" /> WhatsApp
            </a>
        </>
    );
}
