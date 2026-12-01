CREATE TABLE public.mentors (
  id uuid PRIMARY KEY,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 100),
  email text NOT NULL CHECK (char_length(email) BETWEEN 3 AND 255),
  phone text NOT NULL CHECK (phone ~ '^\+?[0-9]{8,15}$'),
  university text NOT NULL CHECK (char_length(btrim(university)) BETWEEN 1 AND 150),
  cv_path text NOT NULL,
  cv_file_name text NOT NULL CHECK (char_length(cv_file_name) BETWEEN 1 AND 255),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'verified', 'rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT mentors_cv_path_own_folder CHECK (cv_path = id::text || '/cv.pdf')
);

GRANT SELECT, DELETE ON public.mentors TO authenticated;
GRANT INSERT (id, name, email, phone, university, cv_path, cv_file_name) ON public.mentors TO authenticated;
GRANT UPDATE (name, email, phone, university, cv_path, cv_file_name) ON public.mentors TO authenticated;
GRANT ALL ON public.mentors TO service_role;

ALTER TABLE public.mentors ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Mentors can read their own data" ON public.mentors
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = id);
CREATE POLICY "Mentors can create their own data" ON public.mentors
  FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = id);
CREATE POLICY "Mentors can update their own data" ON public.mentors
  FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = id) WITH CHECK ((SELECT auth.uid()) = id);
CREATE POLICY "Mentors can delete their own data" ON public.mentors
  FOR DELETE TO authenticated USING ((SELECT auth.uid()) = id);

CREATE TRIGGER update_mentors_updated_at BEFORE UPDATE ON public.mentors
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.mentor_chatbots (
  mentor_id uuid PRIMARY KEY REFERENCES public.mentors(id) ON DELETE CASCADE,
  prompt text NOT NULL DEFAULT '' CHECK (char_length(prompt) <= 4000),
  personality text NOT NULL DEFAULT '' CHECK (char_length(personality) <= 1000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.mentor_chatbots TO authenticated;
GRANT ALL ON public.mentor_chatbots TO service_role;

ALTER TABLE public.mentor_chatbots ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Mentors can read their own chatbot" ON public.mentor_chatbots
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = mentor_id);
CREATE POLICY "Mentors can create their own chatbot" ON public.mentor_chatbots
  FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = mentor_id);
CREATE POLICY "Mentors can update their own chatbot" ON public.mentor_chatbots
  FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = mentor_id) WITH CHECK ((SELECT auth.uid()) = mentor_id);
CREATE POLICY "Mentors can delete their own chatbot" ON public.mentor_chatbots
  FOR DELETE TO authenticated USING ((SELECT auth.uid()) = mentor_id);

CREATE TRIGGER update_mentor_chatbots_updated_at BEFORE UPDATE ON public.mentor_chatbots
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.mentor_knowledge (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mentor_id uuid NOT NULL REFERENCES public.mentors(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 120),
  content text NOT NULL CHECK (char_length(btrim(content)) BETWEEN 1 AND 20000),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX mentor_knowledge_mentor_id_idx ON public.mentor_knowledge (mentor_id, created_at);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.mentor_knowledge TO authenticated;
GRANT ALL ON public.mentor_knowledge TO service_role;

ALTER TABLE public.mentor_knowledge ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Mentors can read their own knowledge" ON public.mentor_knowledge
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = mentor_id);
CREATE POLICY "Mentors can add their own knowledge" ON public.mentor_knowledge
  FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = mentor_id);
CREATE POLICY "Mentors can update their own knowledge" ON public.mentor_knowledge
  FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = mentor_id) WITH CHECK ((SELECT auth.uid()) = mentor_id);
CREATE POLICY "Mentors can delete their own knowledge" ON public.mentor_knowledge
  FOR DELETE TO authenticated USING ((SELECT auth.uid()) = mentor_id);

-- At most 10 knowledge entries per mentor.
CREATE OR REPLACE FUNCTION public.enforce_mentor_knowledge_limit()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF (SELECT count(*) FROM public.mentor_knowledge WHERE mentor_id = NEW.mentor_id) >= 10 THEN
    RAISE EXCEPTION 'mentor_knowledge_limit' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER mentor_knowledge_limit BEFORE INSERT ON public.mentor_knowledge
  FOR EACH ROW EXECUTE FUNCTION public.enforce_mentor_knowledge_limit();

-- CV files: each mentor reaches only the folder named after their own account.
CREATE POLICY "Mentors can read their own CV" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'mentor-cv' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);
CREATE POLICY "Mentors can upload their own CV" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'mentor-cv' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);
CREATE POLICY "Mentors can replace their own CV" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'mentor-cv' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text)
  WITH CHECK (bucket_id = 'mentor-cv' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);
CREATE POLICY "Mentors can delete their own CV" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'mentor-cv' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);