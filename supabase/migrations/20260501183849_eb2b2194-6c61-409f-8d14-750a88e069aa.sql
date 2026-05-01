-- =========================================================
-- ADMIN ALLOWLIST INFRASTRUCTURE
-- =========================================================

CREATE TABLE public.admin_emails (
  email text PRIMARY KEY,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.admin_emails ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.admin_emails
    WHERE lower(email) = lower(coalesce(auth.email(), ''))
  );
$$;

CREATE POLICY "Admins can view admin_emails"
  ON public.admin_emails FOR SELECT
  TO authenticated
  USING (public.is_admin());

CREATE POLICY "Admins can insert admin_emails"
  ON public.admin_emails FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "Admins can delete admin_emails"
  ON public.admin_emails FOR DELETE
  TO authenticated
  USING (public.is_admin());

INSERT INTO public.admin_emails (email) VALUES ('joshua.c.ma@gmail.com')
  ON CONFLICT (email) DO NOTHING;

-- =========================================================
-- POSTS
-- =========================================================

CREATE TABLE public.posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  body_markdown text NOT NULL DEFAULT '',
  hero_image_url text,
  meta_description text,
  og_image_url text,
  tags text[] NOT NULL DEFAULT '{}',
  faqs jsonb NOT NULL DEFAULT '[]'::jsonb,
  published_at timestamp with time zone,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.posts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Published posts are publicly readable"
  ON public.posts FOR SELECT
  TO anon, authenticated
  USING (published_at IS NOT NULL AND published_at <= now());

CREATE POLICY "Admins can view all posts"
  ON public.posts FOR SELECT
  TO authenticated
  USING (public.is_admin());

CREATE POLICY "Admins can insert posts"
  ON public.posts FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "Admins can update posts"
  ON public.posts FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "Admins can delete posts"
  ON public.posts FOR DELETE
  TO authenticated
  USING (public.is_admin());

CREATE INDEX posts_published_at_idx
  ON public.posts (published_at DESC)
  WHERE published_at IS NOT NULL;

CREATE INDEX posts_tags_idx ON public.posts USING GIN (tags);

CREATE TRIGGER update_posts_updated_at
  BEFORE UPDATE ON public.posts
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- =========================================================
-- POST_DESTINATIONS
-- =========================================================

CREATE TABLE public.post_destinations (
  post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  iata_code text NOT NULL REFERENCES public.airports(iata_code) ON DELETE CASCADE,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, iata_code)
);

ALTER TABLE public.post_destinations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Destination links to published posts are public"
  ON public.post_destinations FOR SELECT
  TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.posts p
      WHERE p.id = post_destinations.post_id
        AND p.published_at IS NOT NULL
        AND p.published_at <= now()
    )
  );

CREATE POLICY "Admins can view all post_destinations"
  ON public.post_destinations FOR SELECT
  TO authenticated
  USING (public.is_admin());

CREATE POLICY "Admins can insert post_destinations"
  ON public.post_destinations FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "Admins can delete post_destinations"
  ON public.post_destinations FOR DELETE
  TO authenticated
  USING (public.is_admin());

CREATE INDEX post_destinations_iata_code_idx
  ON public.post_destinations (iata_code);

-- =========================================================
-- SUBSCRIBERS
-- =========================================================

CREATE TABLE public.subscribers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  source_post_slug text,
  subscribed_at timestamp with time zone NOT NULL DEFAULT now(),
  confirmed boolean NOT NULL DEFAULT false,
  confirmation_token text,
  confirmed_at timestamp with time zone
);

ALTER TABLE public.subscribers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can subscribe"
  ON public.subscribers FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

CREATE UNIQUE INDEX IF NOT EXISTS subscribers_email_lower_idx
  ON public.subscribers (lower(email));