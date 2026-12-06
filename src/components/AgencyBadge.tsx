import { useEffect, useState } from 'react';
import { BadgeCheck } from 'lucide-react';
import { supabase } from '../lib/supabase';

export function AgencyBadge({ profileId }: { profileId: string }) {
    const [verified, setVerified] = useState(false);
    useEffect(() => {
        supabase.from('profiles').select('is_verified_agency').eq('id', profileId).maybeSingle()
            .then(({ data }) => setVerified(!!data?.is_verified_agency));
    }, [profileId]);
    return verified ? <span className="badge my-1 bg-brand-100 text-brand-800"><BadgeCheck className="h-3.5 w-3.5" /> Verified agency</span> : null;
}
