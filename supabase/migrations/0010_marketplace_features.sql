-- =============================================
-- RUN THIS IN YOUR SUPABASE SQL EDITOR, AFTER 0009
-- Safe to run more than once.
-- =============================================
-- Adds: reviews, message threads,
-- listing analytics, trending badges, recycle bin, listing claims, newsletter,
-- custom pages and custom listing fields.

BEGIN;

-- ---------- Listing columns ----------
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS trending_score INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS previous_status TEXT;
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS custom_values JSONB NOT NULL DEFAULT '{}'::jsonb;

-- Same rules as 0009, plus the recycle bin ('trashed' status)
CREATE OR REPLACE FUNCTION public.enforce_property_rules()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  max_allowed INTEGER;
  active_count INTEGER;
BEGIN
  IF current_setting('app.counting_view', true) = 'on' THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND NEW.status = 'trashed' AND OLD.status <> 'trashed' THEN
    NEW.previous_status := OLD.status;
  END IF;

  IF auth.uid() IS NULL OR public.is_admin() THEN
    RETURN NEW;
  END IF;

  IF public.is_suspended() THEN
    RAISE EXCEPTION 'Your account is suspended.';
  END IF;

  IF TG_OP = 'INSERT' OR (OLD.status IN ('sold', 'trashed') AND NEW.status NOT IN ('sold', 'trashed')) THEN
    SELECT COALESCE(
      (SELECT property_limit_override FROM public.profiles WHERE id = auth.uid()),
      (SELECT value::INTEGER FROM public.platform_settings WHERE key = 'property_listing_limit'),
      5
    ) INTO max_allowed;
    SELECT COUNT(*) INTO active_count FROM public.properties
      WHERE owner_id = auth.uid() AND status NOT IN ('sold', 'trashed') AND id <> NEW.id;
    IF active_count >= max_allowed THEN
      RAISE EXCEPTION 'Listing limit of % reached.', max_allowed;
    END IF;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.status := 'pending';
    NEW.rejection_reason := NULL;
    NEW.is_featured := FALSE;
    NEW.is_verified := FALSE;
    NEW.views_count := 0;
    NEW.trending_score := 0;
    NEW.previous_status := NULL;
    NEW.published_at := NULL;
  ELSE
    NEW.owner_id := OLD.owner_id;
    NEW.ad_id := OLD.ad_id;
    NEW.is_featured := OLD.is_featured;
    NEW.is_verified := OLD.is_verified;
    NEW.views_count := OLD.views_count;
    NEW.trending_score := OLD.trending_score;
    NEW.published_at := OLD.published_at;
    NEW.created_at := OLD.created_at;
    IF NEW.status <> 'trashed' THEN
      NEW.previous_status := OLD.previous_status;
    END IF;
    IF NEW.status IS DISTINCT FROM OLD.status AND NOT (
      NEW.status = 'trashed' OR
      (OLD.status = 'trashed' AND NEW.status = 'pending') OR
      (OLD.status = 'approved' AND NEW.status = 'sold') OR
      (OLD.status IN ('sold', 'rejected') AND NEW.status = 'pending')
    ) THEN
      NEW.status := OLD.status;
    END IF;
    IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
      NEW.rejection_reason := OLD.rejection_reason;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- ---------- Analytics ----------
CREATE TABLE IF NOT EXISTS public.listing_events (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('view', 'call', 'whatsapp')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_listing_events ON public.listing_events(property_id, created_at);
ALTER TABLE public.listing_events ENABLE ROW LEVEL SECURITY;   -- no policies: only via functions

CREATE OR REPLACE FUNCTION public.track_listing_event(property_id UUID, kind TEXT)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
#variable_conflict use_column
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.properties p WHERE p.id = track_listing_event.property_id AND p.status = 'approved') THEN
    RETURN;
  END IF;
  INSERT INTO public.listing_events (property_id, kind)
    VALUES (track_listing_event.property_id, track_listing_event.kind);
  IF track_listing_event.kind = 'view' THEN
    PERFORM set_config('app.counting_view', 'on', true);
    UPDATE public.properties p SET
      views_count = p.views_count + 1,
      trending_score = (SELECT COUNT(*) FROM public.listing_events e
        WHERE e.property_id = p.id AND e.kind = 'view' AND e.created_at > NOW() - INTERVAL '7 days')
      WHERE p.id = track_listing_event.property_id;
    -- Listings nobody opened for a week stop trending
    UPDATE public.properties p SET trending_score = 0
      WHERE p.trending_score > 0 AND NOT EXISTS (SELECT 1 FROM public.listing_events e
        WHERE e.property_id = p.id AND e.kind = 'view' AND e.created_at > NOW() - INTERVAL '7 days');
    PERFORM set_config('app.counting_view', 'off', true);
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.increment_property_views(property_id UUID)
RETURNS VOID LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  SELECT public.track_listing_event(increment_property_views.property_id, 'view');
$$;

-- Owners see their own numbers, admins see everything
CREATE OR REPLACE FUNCTION public.listing_stats(days INTEGER DEFAULT 30)
RETURNS TABLE (property_id UUID, title TEXT, day DATE, kind TEXT, total BIGINT)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT e.property_id, p.title, e.created_at::date, e.kind, COUNT(*)
  FROM public.listing_events e JOIN public.properties p ON p.id = e.property_id
  WHERE e.created_at > NOW() - make_interval(days => LEAST(days, 365))
    AND (public.is_admin() OR p.owner_id = auth.uid())
  GROUP BY 1, 2, 3, 4;
$$;

-- ---------- Reviews ----------
CREATE TABLE IF NOT EXISTS public.reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT NOT NULL CHECK (char_length(comment) BETWEEN 5 AND 1000),
  reply TEXT CHECK (char_length(reply) <= 1000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (profile_id, author_id),
  CHECK (profile_id <> author_id)
);
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Reviews are public" ON public.reviews;
CREATE POLICY "Reviews are public" ON public.reviews FOR SELECT USING (true);
DROP POLICY IF EXISTS "Members write reviews" ON public.reviews;
CREATE POLICY "Members write reviews" ON public.reviews FOR INSERT
  WITH CHECK (auth.uid() = author_id AND reply IS NULL AND NOT public.is_suspended());
DROP POLICY IF EXISTS "Author or reviewed member updates" ON public.reviews;
CREATE POLICY "Author or reviewed member updates" ON public.reviews FOR UPDATE
  USING (auth.uid() IN (author_id, profile_id) OR public.is_admin());
DROP POLICY IF EXISTS "Author or admin deletes review" ON public.reviews;
CREATE POLICY "Author or admin deletes review" ON public.reviews FOR DELETE
  USING (auth.uid() = author_id OR public.is_admin());

-- The reviewed member may only reply; the author may not write the reply
CREATE OR REPLACE FUNCTION public.protect_review()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR public.is_admin() THEN RETURN NEW; END IF;
  NEW.profile_id := OLD.profile_id;
  NEW.author_id := OLD.author_id;
  NEW.created_at := OLD.created_at;
  IF auth.uid() = OLD.profile_id THEN
    NEW.rating := OLD.rating;
    NEW.comment := OLD.comment;
  ELSE
    NEW.reply := OLD.reply;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS protect_review ON public.reviews;
CREATE TRIGGER protect_review BEFORE UPDATE ON public.reviews
  FOR EACH ROW EXECUTE FUNCTION public.protect_review();

-- ---------- Message threads on inquiries ----------
ALTER TABLE public.inquiries ADD COLUMN IF NOT EXISTS sender_unread BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS public.inquiry_replies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  inquiry_id UUID NOT NULL REFERENCES public.inquiries(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.inquiry_replies ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Participants read replies" ON public.inquiry_replies;
CREATE POLICY "Participants read replies" ON public.inquiry_replies FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.inquiries i WHERE i.id = inquiry_id AND auth.uid() IN (i.sender_id, i.receiver_id))
);
DROP POLICY IF EXISTS "Participants send replies" ON public.inquiry_replies;
CREATE POLICY "Participants send replies" ON public.inquiry_replies FOR INSERT WITH CHECK (
  auth.uid() = sender_id AND NOT public.is_suspended()
  AND EXISTS (SELECT 1 FROM public.inquiries i WHERE i.id = inquiry_id AND auth.uid() IN (i.sender_id, i.receiver_id))
);

CREATE OR REPLACE FUNCTION public.on_inquiry_reply()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.inquiries SET
    status = CASE WHEN receiver_id = NEW.sender_id THEN 'replied' ELSE 'new' END,
    sender_unread = (receiver_id = NEW.sender_id),
    updated_at = NOW()
  WHERE id = NEW.inquiry_id;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS on_inquiry_reply ON public.inquiry_replies;
CREATE TRIGGER on_inquiry_reply AFTER INSERT ON public.inquiry_replies
  FOR EACH ROW EXECUTE FUNCTION public.on_inquiry_reply();

CREATE OR REPLACE FUNCTION public.mark_inquiry_seen(inquiry UUID)
RETURNS VOID LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.inquiries SET sender_unread = FALSE WHERE id = inquiry AND sender_id = auth.uid();
$$;

-- ---------- Claim a listing ----------
CREATE TABLE IF NOT EXISTS public.listing_claims (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  message TEXT NOT NULL CHECK (char_length(message) BETWEEN 10 AND 1000),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (property_id, user_id)
);
ALTER TABLE public.listing_claims ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Own claims or admin" ON public.listing_claims;
CREATE POLICY "Own claims or admin" ON public.listing_claims FOR SELECT USING (auth.uid() = user_id OR public.is_admin());
DROP POLICY IF EXISTS "Members file claims" ON public.listing_claims;
CREATE POLICY "Members file claims" ON public.listing_claims FOR INSERT
  WITH CHECK (auth.uid() = user_id AND status = 'pending' AND NOT public.is_suspended());
CREATE OR REPLACE FUNCTION public.review_claim(claim_id UUID, approve BOOLEAN)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c public.listing_claims;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admins only.'; END IF;
  SELECT * INTO c FROM public.listing_claims WHERE id = claim_id AND status = 'pending' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Claim already reviewed.'; END IF;
  UPDATE public.listing_claims SET status = CASE WHEN approve THEN 'approved' ELSE 'rejected' END WHERE id = claim_id;
  IF approve THEN
    UPDATE public.properties SET owner_id = c.user_id WHERE id = c.property_id;
  END IF;
END;
$$;

-- ---------- Newsletter ----------
CREATE TABLE IF NOT EXISTS public.subscribers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE CHECK (email = lower(email) AND email ~ '^[^@ ]+@[^@ ]+\.[^@ ]+$' AND char_length(email) <= 200),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.subscribers ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Anyone can subscribe" ON public.subscribers;
CREATE POLICY "Anyone can subscribe" ON public.subscribers FOR INSERT WITH CHECK (true);
DROP POLICY IF EXISTS "Admins manage subscribers" ON public.subscribers;
CREATE POLICY "Admins manage subscribers" ON public.subscribers FOR ALL USING (public.is_admin());

-- ---------- Custom pages and custom listing fields ----------
CREATE TABLE IF NOT EXISTS public.pages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9-]+$'),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  show_in_footer BOOLEAN NOT NULL DEFAULT TRUE,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.pages ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Published pages are public" ON public.pages;
CREATE POLICY "Published pages are public" ON public.pages FOR SELECT USING (is_published OR public.is_admin());
DROP POLICY IF EXISTS "Admins manage pages" ON public.pages;
CREATE POLICY "Admins manage pages" ON public.pages FOR ALL USING (public.is_admin());

CREATE TABLE IF NOT EXISTS public.custom_fields (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  field_type TEXT NOT NULL DEFAULT 'text' CHECK (field_type IN ('text', 'number', 'date')),
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.custom_fields ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Custom fields are public" ON public.custom_fields;
CREATE POLICY "Custom fields are public" ON public.custom_fields FOR SELECT USING (true);
DROP POLICY IF EXISTS "Admins manage custom fields" ON public.custom_fields;
CREATE POLICY "Admins manage custom fields" ON public.custom_fields FOR ALL USING (public.is_admin());

-- ---------- Grants (row level security above still applies) ----------
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.reviews, public.inquiry_replies, public.listing_claims, public.subscribers, public.pages, public.custom_fields
  TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.track_listing_event(UUID, TEXT), public.increment_property_views(UUID) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.listing_stats(INTEGER), public.mark_inquiry_seen(UUID), public.review_claim(UUID, BOOLEAN) TO authenticated;

COMMIT;

NOTIFY pgrst, 'reload schema';
