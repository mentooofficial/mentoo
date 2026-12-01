CREATE POLICY "No app access to the retired mentee form table"
ON public.mentees FOR ALL TO anon, authenticated
USING (false) WITH CHECK (false);