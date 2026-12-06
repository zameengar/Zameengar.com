import { Link } from 'react-router-dom';
import { ChevronDown } from 'lucide-react';
import SEO from '../components/SEO';

const FAQS = [
    ['How do I post a property?', 'Create an account, open your dashboard and choose Add Property. Fill in the details, add up to 10 photos and submit.'],
    ['Why is my listing not visible yet?', 'New listings are reviewed by our team first. Their status shows as Pending under My Properties until approved.'],
    ['My listing was rejected. What now?', 'The reason is shown under My Properties. Edit the listing to fix it and it goes back for review.'],
    ['Is there a limit on listings?', 'Yes, each account has a listing limit set by the platform. Sold listings do not count towards it. Contact us if you need more.'],
    ['Does it cost anything?', 'No. Searching, listing and contacting advertisers are all free.'],
    ['How do I contact an advertiser?', 'Use the Call or WhatsApp buttons on a listing, or log in and send a message from the property page.'],
    ['How do I mark a property as sold?', 'Open My Properties and choose Mark as sold. It is then removed from public search.'],
    ['How do I stay safe?', 'Visit the property, verify ownership documents with the relevant authority or society, and never pay in advance. Report suspicious listings.'],
];

export default function Faq() {
    return (
        <div className="container-x max-w-3xl py-10">
            <SEO title="FAQs" description="Answers to common questions about buying, selling and renting on Zameengar." url="https://zameengar.com/faq" />
            <h1 className="section-title text-center">Frequently Asked Questions</h1>
            <div className="mt-8 space-y-3">
                {FAQS.map(([q, a]) => (
                    <details key={q} className="card group p-5">
                        <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-bold text-ink">
                            {q} <ChevronDown className="h-5 w-5 shrink-0 text-slate-400 transition group-open:rotate-180" />
                        </summary>
                        <p className="mt-3 text-sm leading-relaxed">{a}</p>
                    </details>
                ))}
            </div>
            <p className="mt-8 text-center text-sm">Still stuck? <Link to="/contact" className="font-bold text-brand-700 underline">Contact us</Link></p>
        </div>
    );
}
