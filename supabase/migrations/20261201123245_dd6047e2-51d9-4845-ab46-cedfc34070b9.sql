CREATE TABLE public.mentees (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 100),
  email text NOT NULL CHECK (char_length(email) BETWEEN 3 AND 255 AND email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  interests text[] NOT NULL CHECK (array_length(interests, 1) BETWEEN 2 AND 60),
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT INSERT ON public.mentees TO anon, authenticated;
GRANT ALL ON public.mentees TO service_role;

ALTER TABLE public.mentees ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can submit the mentee form"
ON public.mentees FOR INSERT TO anon, authenticated
WITH CHECK (true);