import { Link } from 'react-router-dom';
import { ShieldCheck, Wallet, Smartphone, Search, Phone, ImagePlus } from 'lucide-react';
import SEO from '../components/SEO';

const OFFERS = [
    { icon: Search, title: 'Advanced search', text: 'Filter by location, property type, price range, area size, bedrooms and more.' },
    { icon: Phone, title: 'Direct contact', text: 'Connect with advertisers by phone, WhatsApp or message, with no hidden charges.' },
    { icon: ImagePlus, title: 'Free listings', text: 'List your property free of charge with up to 10 images.' },
    { icon: ShieldCheck, title: 'Reviewed listings', text: 'Every listing is reviewed by our admin team before it goes live.' },
    { icon: Wallet, title: '100% free', text: 'No hidden fees for listing or searching properties.' },
    { icon: Smartphone, title: 'Modern & easy', text: 'An interface designed to work well on every device.' },
];

export default function AboutUs() {
    return (
        <div>
            <SEO title="About Us" description="Learn about Zameengar, Pakistan's trusted real estate marketplace connecting buyers and sellers." url="https://zameengar.com/about" />
            <section className="bg-brand-950 px-4 py-16 text-center">
                <h1 className="text-3xl font-extrabold text-white sm:text-4xl">About Zameengar</h1>
                <p className="mx-auto mt-4 max-w-2xl text-brand-100/80">
                    Zameengar is Pakistan's trusted real estate marketplace, connecting property buyers, sellers and renters in a seamless, transparent and efficient way.
                </p>
            </section>
            <div className="container-x max-w-5xl space-y-10 py-12">
                <div className="grid gap-5 md:grid-cols-2">
                    <div className="card p-6">
                        <h2 className="text-xl font-extrabold">Our Mission</h2>
                        <p className="mt-3 leading-relaxed">To revolutionize the Pakistani real estate market with a modern digital platform where people can list, search and discover properties across every major city with confidence, and to remove the information gap that has long affected property transactions.</p>
                    </div>
                    <div className="card p-6">
                        <h2 className="text-xl font-extrabold">Our Vision</h2>
                        <p className="mt-3 leading-relaxed">A future where every Pakistani has reliable, transparent and easy-to-use tools for their property needs, whether buying a first home, renting a commercial space or investing for the future.</p>
                    </div>
                </div>
                <div>
                    <h2 className="section-title mb-5">What we offer</h2>
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        {OFFERS.map(({ icon: Icon, title, text }) => (
                            <div key={title} className="card p-5">
                                <Icon className="h-7 w-7 text-brand-600" />
                                <h3 className="mt-3 font-extrabold">{title}</h3>
                                <p className="mt-1 text-sm text-slate-500">{text}</p>
                            </div>
                        ))}
                    </div>
                </div>
                <div className="text-center">
                    <Link to="/properties" className="btn-primary !px-8 !py-3">Explore properties</Link>
                </div>
            </div>
        </div>
    );
}
