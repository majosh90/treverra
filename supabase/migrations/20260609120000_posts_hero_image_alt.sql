-- Build #10 (SEO rendering / indexability) Phase 0
-- Add hero image alt text for accessibility + image SEO.
-- The polisher already generates hero_image_alt in frontmatter; import-post.js now persists it,
-- BlogPost.tsx renders it, and the SEO edge Worker emits it for crawlers.
alter table public.posts add column if not exists hero_image_alt text;

comment on column public.posts.hero_image_alt is
  'Alt text for the hero image (accessibility + image SEO). Populated by import-post.js from frontmatter hero_image_alt; rendered by BlogPost.tsx and the SEO edge Worker.';
