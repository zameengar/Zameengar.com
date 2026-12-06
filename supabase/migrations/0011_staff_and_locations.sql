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
