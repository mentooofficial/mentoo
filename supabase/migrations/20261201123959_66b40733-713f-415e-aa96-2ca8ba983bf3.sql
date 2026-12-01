CREATE TABLE public.profiles (
  id uuid NOT NULL PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL DEFAULT '' CHECK (char_length(name) <= 100),
  email text NOT NULL DEFAULT '' CHECK (char_length(email) <= 255),
  interests text[] NOT NULL DEFAULT '{}' CHECK (cardinality(interests) = 0 OR cardinality(interests) BETWEEN 2 AND 60),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read their own profile"
ON public.profiles FOR SELECT TO authenticated
USING ((select auth.uid()) = id);

CREATE POLICY "Users can create their own profile"
ON public.profiles FOR INSERT TO authenticated
WITH CHECK ((select auth.uid()) = id);

CREATE POLICY "Users can update their own profile"
ON public.profiles FOR UPDATE TO authenticated
USING ((select auth.uid()) = id) WITH CHECK ((select auth.uid()) = id);

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER update_profiles_updated_at
BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Creates the profile from the sign-up form's answers. It never blocks a sign-up:
-- anything unusable is left empty and the app asks the user to complete it.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _name text := '';
  _interests text[] := '{}';
BEGIN
  BEGIN
    _name := left(btrim(coalesce(NEW.raw_user_meta_data ->> 'name', '')), 100);
    IF jsonb_typeof(NEW.raw_user_meta_data -> 'interests') = 'array' THEN
      SELECT coalesce(array_agg(DISTINCT left(v, 100)), '{}') INTO _interests
      FROM jsonb_array_elements_text(NEW.raw_user_meta_data -> 'interests') AS t(v);
    END IF;
    IF cardinality(_interests) < 2 OR cardinality(_interests) > 60 THEN
      _interests := '{}';
    END IF;
    INSERT INTO public.profiles (id, name, email, interests)
    VALUES (NEW.id, _name, left(coalesce(NEW.email, ''), 255), _interests)
    ON CONFLICT (id) DO NOTHING;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'handle_new_user failed for %: %', NEW.id, SQLERRM;
  END;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM public, anon, authenticated;

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- The account-less form is replaced by sign-up: stop accepting new rows, keep the existing ones.
DROP POLICY "Anyone can submit the mentee form" ON public.mentees;
REVOKE INSERT ON public.mentees FROM anon, authenticated;