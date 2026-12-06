-- =============================================
-- RUN THIS IN YOUR SUPABASE SQL EDITOR
-- Safe to run more than once.
-- =============================================
-- Fixes:
--   * any user could make themselves admin
--   * owners could approve / feature / verify their own listings
--   * listing limit and suspension were only checked in the browser
--   * any logged-in user could delete other people's photos
--   * signed-out visitors could read every user's email address
-- Adds: view counter, contact messages, new projects.

BEGIN;

-- ---------- Helpers ----------
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin');
$$;

CREATE OR REPLACE FUNCTION public.is_suspended()
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND status = 'suspended');
$$;

-- ---------- 1. Users cannot change their own privileges ----------
-- auth.uid() is NULL in the SQL editor, so you can still promote an admin there.
CREATE OR REPLACE FUNCTION public.protect_profile_columns()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    NEW.id := OLD.id;
    NEW.email := OLD.email;
    NEW.role := OLD.role;
    NEW.status := OLD.status;
    NEW.property_limit_override := OLD.property_limit_override;
    NEW.created_at := OLD.created_at;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_profile_columns ON public.profiles;
CREATE TRIGGER protect_profile_columns BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_columns();

-- ---------- 2. Listing rules ----------
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS views_count INTEGER NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION public.enforce_property_rules()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  max_allowed INTEGER;
  active_count INTEGER;
BEGIN
  IF auth.uid() IS NULL OR public.is_admin() OR current_setting('app.counting_view', true) = 'on' THEN
    RETURN NEW;
  END IF;

  IF public.is_suspended() THEN
    RAISE EXCEPTION 'Your account is suspended.';
  END IF;

  -- New listings and relisted (sold) listings count against the limit
  IF TG_OP = 'INSERT' OR (OLD.status = 'sold' AND NEW.status <> 'sold') THEN
    SELECT COALESCE(
      (SELECT property_limit_override FROM public.profiles WHERE id = auth.uid()),
      (SELECT value::INTEGER FROM public.platform_settings WHERE key = 'property_listing_limit'),
      5
    ) INTO max_allowed;
    SELECT COUNT(*) INTO active_count FROM public.properties
      WHERE owner_id = auth.uid() AND status <> 'sold' AND id <> NEW.id;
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
    NEW.published_at := NULL;
  ELSE
    NEW.owner_id := OLD.owner_id;
    NEW.ad_id := OLD.ad_id;
    NEW.is_featured := OLD.is_featured;
    NEW.is_verified := OLD.is_verified;
    NEW.views_count := OLD.views_count;
    NEW.published_at := OLD.published_at;
    NEW.created_at := OLD.created_at;
    -- Owners may only: close a live listing, or send a closed / rejected one back for review
    IF NEW.status IS DISTINCT FROM OLD.status AND NOT (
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

DROP TRIGGER IF EXISTS enforce_property_rules ON public.properties;
CREATE TRIGGER enforce_property_rules BEFORE INSERT OR UPDATE ON public.properties
  FOR EACH ROW EXECUTE FUNCTION public.enforce_property_rules();

CREATE OR REPLACE FUNCTION public.increment_property_views(property_id UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM set_config('app.counting_view', 'on', true);
  UPDATE public.properties SET views_count = views_count + 1
    WHERE id = increment_property_views.property_id AND status = 'approved';
  PERFORM set_config('app.counting_view', 'off', true);
END;
$$;
GRANT EXECUTE ON FUNCTION public.increment_property_views(UUID) TO anon, authenticated;

-- ---------- 3. Inquiries must go to the real owner ----------
DROP POLICY IF EXISTS "Users can insert inquiries." ON public.inquiries;
CREATE POLICY "Users can insert inquiries." ON public.inquiries FOR INSERT WITH CHECK (
  auth.uid() = sender_id
  AND NOT public.is_suspended()
  AND EXISTS (SELECT 1 FROM public.properties p WHERE p.id = property_id AND p.owner_id = receiver_id)
);

-- ---------- 4. Hide email addresses from signed-out visitors ----------
REVOKE SELECT ON public.profiles FROM anon;
GRANT SELECT (id, full_name, avatar_url, bio, city, phone, account_type, role, status, created_at)
  ON public.profiles TO anon;

-- ---------- 5. Storage: only your own files ----------
DROP POLICY IF EXISTS "Authenticated users upload property images" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users update property images" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users delete property images" ON storage.objects;
DROP POLICY IF EXISTS "Owners manage property images" ON storage.objects;
CREATE POLICY "Owners manage property images" ON storage.objects FOR ALL TO authenticated
  USING (
    bucket_id = 'property-images' AND (
      public.is_admin() OR EXISTS (
        SELECT 1 FROM public.properties p
        WHERE p.id::text = (storage.foldername(objects.name))[1] AND p.owner_id = auth.uid()
      )
    )
  )
  WITH CHECK (
    bucket_id = 'property-images' AND (
      public.is_admin() OR EXISTS (
        SELECT 1 FROM public.properties p
        WHERE p.id::text = (storage.foldername(objects.name))[1] AND p.owner_id = auth.uid()
      )
    )
  );

DROP POLICY IF EXISTS "Authenticated users upload avatars" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users update avatars" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users delete avatars" ON storage.objects;
DROP POLICY IF EXISTS "Users manage own avatar folder" ON storage.objects;
CREATE POLICY "Users manage own avatar folder" ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text)
  WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);

-- ---------- 6. Contact form messages ----------
CREATE TABLE IF NOT EXISTS public.contact_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (char_length(name) <= 120),
  email TEXT NOT NULL CHECK (char_length(email) <= 200),
  subject TEXT NOT NULL CHECK (char_length(subject) <= 200),
  message TEXT NOT NULL CHECK (char_length(message) BETWEEN 15 AND 4000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.contact_messages ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Anyone can send a message" ON public.contact_messages;
CREATE POLICY "Anyone can send a message" ON public.contact_messages FOR INSERT WITH CHECK (true);
DROP POLICY IF EXISTS "Admins manage messages" ON public.contact_messages;
CREATE POLICY "Admins manage messages" ON public.contact_messages FOR ALL USING (public.is_admin());

-- ---------- 7. New projects ----------
CREATE TABLE IF NOT EXISTS public.projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  developer TEXT,
  city TEXT NOT NULL,
  location TEXT,
  description TEXT,
  starting_price NUMERIC,
  image_url TEXT,
  contact_phone TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Active projects are public" ON public.projects;
CREATE POLICY "Active projects are public" ON public.projects FOR SELECT USING (is_active OR public.is_admin());
DROP POLICY IF EXISTS "Admins manage projects" ON public.projects;
CREATE POLICY "Admins manage projects" ON public.projects FOR ALL USING (public.is_admin());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.contact_messages, public.projects TO anon, authenticated;

COMMIT;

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

-- =============================================
-- RUN THIS IN YOUR SUPABASE SQL EDITOR (after run_this_once.sql)
-- Safe to run more than once.
-- =============================================
-- Adds: staff roles (admin, moderator, editor), admin controls for photos and
-- approvals, verified agencies, user deletion, activity log, cities & localities.

BEGIN;

-- ---------- Settings ----------
INSERT INTO public.platform_settings (key, value, description) VALUES
  ('require_approval', 'true', 'New listings wait for review'),
  ('max_images', '10', 'Photos allowed per listing'),
  ('max_image_mb', '15', 'Largest photo accepted, in MB')
ON CONFLICT (key) DO NOTHING;

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS photo_limit_override INTEGER;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_verified_agency BOOLEAN NOT NULL DEFAULT FALSE;
GRANT SELECT (is_verified_agency) ON public.profiles TO anon;

-- ---------- Staff roles ----------
-- admin: everything. moderator: listings, reports, reviews, claims, messages.
-- editor: locations, projects, pages, custom fields, subscribers.
CREATE OR REPLACE FUNCTION public.can_manage(section TEXT)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = auth.uid() AND status IS DISTINCT FROM 'suspended' AND (
      role = 'admin'
      OR (role = 'moderator' AND section IN ('listings', 'moderation'))
      OR (role = 'editor' AND section = 'content')
    )
  );
$$;
GRANT EXECUTE ON FUNCTION public.can_manage(TEXT) TO anon, authenticated;

DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('properties', 'listings'), ('property_images', 'listings'), ('property_features', 'listings'),
    ('property_reports', 'moderation'), ('contact_messages', 'moderation'), ('reviews', 'moderation'), ('listing_claims', 'moderation'),
    ('locations', 'content'), ('projects', 'content'), ('pages', 'content'), ('custom_fields', 'content'), ('subscribers', 'content')
  ) AS t(tbl, section)
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS "Staff manage" ON public.%I', r.tbl);
    EXECUTE format('CREATE POLICY "Staff manage" ON public.%I FOR ALL TO authenticated USING (public.can_manage(%L)) WITH CHECK (public.can_manage(%L))', r.tbl, r.section, r.section);
  END LOOP;
END $$;

DROP POLICY IF EXISTS "Staff manage property photos" ON storage.objects;
CREATE POLICY "Staff manage property photos" ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'property-images' AND public.can_manage('listings'))
  WITH CHECK (bucket_id = 'property-images' AND public.can_manage('listings'));

-- Only admins change roles and limits; an admin cannot demote or suspend themselves by accident
CREATE OR REPLACE FUNCTION public.protect_profile_columns()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RETURN NEW; END IF;
  IF NOT public.is_admin() THEN
    NEW.id := OLD.id;
    NEW.email := OLD.email;
    NEW.role := OLD.role;
    NEW.status := OLD.status;
    NEW.property_limit_override := OLD.property_limit_override;
    NEW.photo_limit_override := OLD.photo_limit_override;
    NEW.is_verified_agency := OLD.is_verified_agency;
    NEW.created_at := OLD.created_at;
  ELSIF OLD.id = auth.uid() THEN
    NEW.role := OLD.role;
    NEW.status := OLD.status;
  END IF;
  RETURN NEW;
END;
$$;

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

  IF auth.uid() IS NULL OR public.can_manage('listings') THEN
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
    -- The admin can switch review off under Settings
    NEW.status := CASE WHEN (SELECT value FROM public.platform_settings WHERE key = 'require_approval') = 'false'
      THEN 'approved' ELSE 'pending' END;
    NEW.rejection_reason := NULL;
    NEW.is_featured := FALSE;
    NEW.is_verified := FALSE;
    NEW.views_count := 0;
    NEW.trending_score := 0;
    NEW.previous_status := NULL;
    NEW.published_at := CASE WHEN NEW.status = 'approved' THEN NOW() END;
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

-- ---------- Photo limit ----------
CREATE OR REPLACE FUNCTION public.enforce_photo_limit()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE max_allowed INTEGER;
BEGIN
  IF auth.uid() IS NULL OR public.can_manage('listings') THEN RETURN NEW; END IF;
  SELECT COALESCE(
    (SELECT photo_limit_override FROM public.profiles WHERE id = auth.uid()),
    (SELECT NULLIF(value, '')::INTEGER FROM public.platform_settings WHERE key = 'max_images'),
    10
  ) INTO max_allowed;
  IF (SELECT COUNT(*) FROM public.property_images WHERE property_id = NEW.property_id) >= max_allowed THEN
    RAISE EXCEPTION 'Photo limit of % per listing reached.', max_allowed;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS enforce_photo_limit ON public.property_images;
CREATE TRIGGER enforce_photo_limit BEFORE INSERT ON public.property_images
  FOR EACH ROW EXECUTE FUNCTION public.enforce_photo_limit();

-- ---------- Moderators can decide claims ----------
CREATE OR REPLACE FUNCTION public.review_claim(claim_id UUID, approve BOOLEAN)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c public.listing_claims;
BEGIN
  IF NOT public.can_manage('moderation') THEN RAISE EXCEPTION 'Staff only.'; END IF;
  SELECT * INTO c FROM public.listing_claims WHERE id = claim_id AND status = 'pending' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Claim already reviewed.'; END IF;
  UPDATE public.listing_claims SET status = CASE WHEN approve THEN 'approved' ELSE 'rejected' END WHERE id = claim_id;
  IF approve THEN
    UPDATE public.properties SET owner_id = c.user_id WHERE id = c.property_id;
  END IF;
END;
$$;

-- ---------- Delete a user (admin only, never another admin) ----------
CREATE OR REPLACE FUNCTION public.admin_delete_user(target UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admins only.'; END IF;
  IF target = auth.uid() OR EXISTS (SELECT 1 FROM public.profiles WHERE id = target AND role = 'admin') THEN
    RAISE EXCEPTION 'Administrator accounts cannot be deleted here.';
  END IF;
  DELETE FROM auth.users WHERE id = target;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_delete_user(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_delete_user(UUID) TO authenticated;

-- ---------- Activity log of staff actions ----------
CREATE OR REPLACE FUNCTION public.log_staff_action()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  old_row JSONB := to_jsonb(OLD);
  new_row JSONB := CASE WHEN TG_OP = 'DELETE' THEN NULL ELSE to_jsonb(NEW) END;
  changes TEXT;
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role IN ('admin', 'moderator', 'editor')) THEN
    RETURN NULL;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    SELECT string_agg(k || ': ' || COALESCE(old_row ->> k, '-') || ' → ' || COALESCE(new_row ->> k, '-'), ', ') INTO changes
    FROM unnest(ARRAY['status', 'is_featured', 'is_verified', 'owner_id', 'role', 'property_limit_override', 'photo_limit_override', 'is_verified_agency']) AS k
    WHERE (old_row ->> k) IS DISTINCT FROM (new_row ->> k);
    IF changes IS NULL THEN RETURN NULL; END IF;
  END IF;
  INSERT INTO public.admin_logs (admin_id, action, entity_type, entity_id, description)
  VALUES (auth.uid(), lower(TG_OP), TG_TABLE_NAME, (old_row ->> 'id')::UUID,
    concat_ws(' — ', COALESCE(old_row ->> 'title', old_row ->> 'full_name', old_row ->> 'email'), changes));
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS log_staff_action ON public.properties;
CREATE TRIGGER log_staff_action AFTER UPDATE OR DELETE ON public.properties
  FOR EACH ROW EXECUTE FUNCTION public.log_staff_action();
DROP TRIGGER IF EXISTS log_staff_action ON public.profiles;
CREATE TRIGGER log_staff_action AFTER UPDATE OR DELETE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.log_staff_action();

-- ---------- Cities and localities ----------
-- A row with no area is the city itself; rows with an area are its localities.
DELETE FROM public.locations a USING public.locations b
  WHERE a.ctid > b.ctid AND lower(a.city) = lower(b.city) AND lower(coalesce(a.area, '')) = lower(coalesce(b.area, ''))
    AND lower(coalesce(a.society, '')) = lower(coalesce(b.society, '')) AND lower(coalesce(a.block, '')) = lower(coalesce(b.block, ''));
CREATE UNIQUE INDEX IF NOT EXISTS locations_unique ON public.locations
  (lower(city), lower(coalesce(area, '')), lower(coalesce(society, '')), lower(coalesce(block, '')));

INSERT INTO public.locations (city, area)
SELECT v.city, NULLIF(a.area, '')
FROM (VALUES
  ('Karachi', 'DHA Defence|Clifton|Bahria Town Karachi|Gulshan-e-Iqbal|Gulistan-e-Jauhar|North Nazimabad|Nazimabad|Federal B Area|PECHS|Bahadurabad|Scheme 33|North Karachi|New Karachi|Surjani Town|Malir|Malir Cantonment|Korangi|Landhi|Saddar|Garden|Liaquatabad|Orangi Town|Baldia Town|SITE Area|Keamari|Shah Faisal Town|Model Colony|Cantt|Gadap Town|DHA City Karachi|Gulshan-e-Maymar|Gulshan-e-Hadeed|KDA Scheme 1|Navy Housing Scheme|Tariq Road|Shahrah-e-Faisal|I. I. Chundrigar Road|Jamshed Town|Pakistan Chowk|Superhighway|ASF Towers|Askari|Falcon Complex|Manzoor Colony|Mehmoodabad|Buffer Zone|Sohrab Goth|Jinnah Avenue'),
  ('Lahore', 'DHA Defence|Bahria Town|Gulberg|Johar Town|Model Town|Allama Iqbal Town|Garden Town|Faisal Town|Wapda Town|Valencia Town|Lake City|Askari|Cantt|Paragon City|State Life Housing Society|EME Society|LDA Avenue|Bahria Orchard|Al Raheem Garden|Park View City|Central Park Housing Scheme|Raiwind Road|Ferozepur Road|Multan Road|Canal Road|Jail Road|Township|Green Town|Samanabad|Sabzazar|Iqbal Town|Muslim Town|Ichhra|Shadman|Gulshan-e-Ravi|Shahdara|Mughalpura|Harbanspura|GT Road|Walled City|PCSIR Housing Scheme|Punjab Coop Housing|NFC Society|Revenue Society|Architects Engineers Society|Eden City|Sui Gas Society|New Lahore City|Lahore Smart City|Al-Kabir Town|Tajpura|Cavalry Ground|Mall Road|Anarkali'),
  ('Islamabad', 'DHA Defence|Bahria Town|E-7|E-11|F-6|F-7|F-8|F-10|F-11|F-15|F-17|G-6|G-7|G-8|G-9|G-10|G-11|G-13|G-14|G-15|G-16|H-13|I-8|I-9|I-10|I-11|I-14|I-16|D-12|D-17|B-17 Multi Gardens|Blue Area|Gulberg Greens|Gulberg Residencia|Bani Gala|Chak Shahzad|Park View City|Top City 1|Capital Smart City|Mumtaz City|PWD Housing Scheme|Soan Garden|CBR Town|Ghauri Town|Bhara Kahu|Tarlai|Koral|Park Road|Lehtrar Road|Murree Expressway|Islamabad Expressway|Diplomatic Enclave|Naval Anchorage|River Garden|Jinnah Garden'),
  ('Rawalpindi', 'DHA Defence|Bahria Town|Saddar|Cantt|Satellite Town|Chaklala Scheme 3|Westridge|Gulraiz Housing Scheme|Adiala Road|Airport Housing Society|Askari|Peshawar Road|Range Road|Chakri Road|Rawat|Gulzar-e-Quaid|Commercial Market|Murree Road|Lalazar|Sadiqabad|Dhoke Kala Khan|Shamsabad|Raja Bazaar|Misrial Road|Girja Road|New City Phase 2|Rudn Enclave|Warsak Road|Tench Bhata|Morgah|Kahuta Road|GT Road|Liaquat Bagh|Khayaban-e-Sir Syed|Media Town|Police Foundation'),
  ('Faisalabad', 'D Ground|Peoples Colony|Madina Town|Gulberg|Jinnah Colony|Civil Lines|Susan Road|Satiana Road|Jaranwala Road|Sargodha Road|Sheikhupura Road|Millat Town|Canal Road|Wapda City|Citi Housing|Eden Valley|Amin Town|Samanabad|Ghulam Muhammad Abad|Batala Colony|Model Town|Khayaban Colony|FDA City|Sitara Valley|Lyallpur Galleria|Kohinoor City|Jhang Road|Narwala Road|Officers Colony|Muslim Town'),
  ('Multan', 'DHA Defence|Bosan Road|Cantt|Gulgasht Colony|Shah Rukn-e-Alam Colony|Wapda Town|Buch Villas|Model Town|New Multan|Mumtazabad|Garden Town|Northern Bypass|Askari|Royal Orchard|Sher Shah Road|Vehari Road|Khanewal Road|Zakariya Town|Peer Khurshid Colony|MDA Officers Colony|Fort Colony|Hussain Agahi'),
  ('Peshawar', 'Hayatabad|DHA Defence|University Town|Saddar|Cantt|Warsak Road|Ring Road|GT Road|Gulbahar|Regi Model Town|Dalazak Road|Kohat Road|Charsadda Road|Jamrud Road|Faqirabad|Hashtnagri|Tehkal|Board Bazaar|Askari|Shami Road|Defence Colony|Nasir Bagh Road|Pishtakhara|Qissa Khwani'),
  ('Quetta', 'Cantt|Satellite Town|Jinnah Town|Samungli Road|Airport Road|Sariab Road|Zarghoon Road|Brewery Road|Model Town|Chiltan Housing|Shahbaz Town|DHA Quetta|Joint Road|Prince Road|Sabzal Road|Hazara Town'),
  ('Gujranwala', 'DHA Defence|Satellite Town|Model Town|Wapda Town|Citi Housing|Peoples Colony|Master City|GT Road|Rahwali Cantt|Garden Town|DC Colony|Sialkot Road|Pasrur Road|Gulshan Colony'),
  ('Sialkot', 'Cantt|Model Town|Citi Housing|Paris Road|Defence Road|Daska Road|Wazirabad Road|Kashmir Road|Rang Pura|Shahab Pura|Muradpur|Hajipura|Sambrial|Ugoki'),
  ('Hyderabad', 'Latifabad|Qasimabad|Saddar|Cantt|Autobahn Road|Gulistan-e-Sajjad|Citizen Colony|Hirabad|Jamshoro Road|Bypass|Defence|Wadhu Wah Road'),
  ('Bahawalpur', 'Model Town|Satellite Town|DHA Defence|Cantt|Yazman Road|Ahmadpur Road|Cheema Town|Shahdrah|Gulberg'),
  ('Sargodha', 'Satellite Town|Cantt|University Road|Lahore Road|Faisalabad Road|Model Town|Khayaban-e-Naveed'),
  ('Abbottabad', 'Jinnahabad|Mandian|Supply|Kakul|Nawan Shehr|Murree Road|Cantt|PMA Link Road|Sir Syed Colony|Havelian'),
  ('Mardan', 'Cantt|Sheikh Maltoon Town|Bank Road|Nowshera Road|Par Hoti|Bagh-e-Aram'),
  ('Sukkur', 'Military Road|Barrage Colony|Minara Road|Airport Road|Shikarpur Road|Society Area'),
  ('Larkana', 'Station Road|VIP Road|Resham Gali|Airport Road'),
  ('Nawabshah', 'Society Area|Sakrand Road|Housing Society'),
  ('Mirpur Khas', 'Satellite Town|Hyderabad Road'),
  ('Sahiwal', 'Farid Town|Fateh Sher Colony|Canal Colony|Jinnah Road'),
  ('Okara', 'Government Colony|Depalpur Road|Cantt'),
  ('Jhelum', 'Cantt|Citi Housing|GT Road|Bilal Town|Machine Mohalla'),
  ('Gujrat', 'GT Road|Bhimber Road|Jalalpur Jattan Road|Marghazar Colony|Rehman Shaheed Road'),
  ('Sheikhupura', 'Civil Lines|Housing Colony|Lahore Road|Jandiala Road'),
  ('Kasur', 'Ferozepur Road|Kot Radha Kishan|Khudian'),
  ('Rahim Yar Khan', 'Model Town|Gulshan-e-Iqbal|Airport Road|Abu Dhabi Road'),
  ('Dera Ghazi Khan', 'Model Town|Block 17|Jampur Road'),
  ('Jhang', 'Satellite Town|Gojra Road|Saddar'),
  ('Chakwal', 'Talagang Road|Bhoun Road'),
  ('Attock', 'Cantt|Kamra Road'),
  ('Wah', 'Wah Cantt|Model Town|GT Road'),
  ('Taxila', 'GT Road|HMC Road'),
  ('Kohat', 'Cantt|KDA|Hangu Road'),
  ('Swat', 'Mingora|Saidu Sharif|Kalam|Bahrain|Fizagat'),
  ('Mansehra', 'Shinkiari Road|Lari Adda|Ghazikot Township'),
  ('Dera Ismail Khan', 'Cantt|Circular Road'),
  ('Nowshera', 'Cantt|Risalpur|Jahangira'),
  ('Swabi', 'Topi|Ghazi Road'),
  ('Chitral', 'Chitral Town|Booni'),
  ('Murree', 'Mall Road|Bhurban|Expressway|Patriata|Jhika Gali|Kashmir Point'),
  ('Gilgit', 'Jutial|Danyore|Konodas|Zulfiqarabad|Airport Road|Kashrote|Nomal|Sakwar|River View Road'),
  ('Skardu', 'Satpara Road|Hussainabad|Airport Road|Alamdar Road|Shigar'),
  ('Hunza', 'Karimabad|Aliabad|Gulmit|Passu|Altit'),
  ('Gawadar', 'New Town|Jinnah Avenue|Marine Drive|Sur Bandar|Pishukan|GDA Scheme|Airport Road'),
  ('Muzaffarabad', 'Upper Chattar|Lower Plate|Gojra|Chehla Bandi'),
  ('Mirpur', 'Sector B|Sector C|Sector D|Sector F|New City|Allama Iqbal Road'),
  ('Thatta', 'Makli|Gharo')
) AS v(city, areas)
CROSS JOIN LATERAL unnest(ARRAY[''] || string_to_array(v.areas, '|')) AS a(area)
ON CONFLICT DO NOTHING;

COMMIT;

NOTIFY pgrst, 'reload schema';
