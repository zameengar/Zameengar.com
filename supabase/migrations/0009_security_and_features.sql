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

NOTIFY pgrst, 'reload schema';
