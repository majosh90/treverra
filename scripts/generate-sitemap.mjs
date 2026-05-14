// Generates public/sitemap.xml at build/dev start.
// Mirrors the logic in supabase/functions/sitemap/index.ts.
import { writeFileSync, mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const BASE_URL = "https://treverra.com";
const SUPABASE_URL = "https://cxqcdjbuxetwecztmkxe.supabase.co";
const SUPABASE_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN4cWNkamJ1eGV0d2VjenRta3hlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzYyODQzOTAsImV4cCI6MjA5MTg2MDM5MH0.pPW_ceWTgcDS5CxvAMMexGBGjMfZGME4ujOfTkJDgJs";

function escapeXml(s) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

async function fetchPosts() {
  const url = `${SUPABASE_URL}/rest/v1/posts?select=slug,updated_at&published_at=not.is.null&published_at=lte.${encodeURIComponent(
    new Date().toISOString(),
  )}&order=updated_at.desc&limit=5000`;
  try {
    const res = await fetch(url, {
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      },
    });
    if (!res.ok) {
      console.warn(`[sitemap] Supabase ${res.status}; skipping post URLs`);
      return [];
    }
    return await res.json();
  } catch (e) {
    console.warn(`[sitemap] fetch failed: ${e?.message ?? e}`);
    return [];
  }
}

async function main() {
  const posts = await fetchPosts();
  const urls = [
    `<url><loc>${BASE_URL}/</loc><changefreq>weekly</changefreq><priority>1.0</priority></url>`,
    `<url><loc>${BASE_URL}/blog</loc><changefreq>weekly</changefreq><priority>0.9</priority></url>`,
  ];
  for (const row of posts) {
    const slug = escapeXml(row.slug);
    const lastmod = new Date(row.updated_at).toISOString();
    urls.push(
      `<url><loc>${BASE_URL}/blog/${slug}</loc><lastmod>${lastmod}</lastmod><changefreq>weekly</changefreq><priority>0.8</priority></url>`,
    );
  }
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join("\n")}
</urlset>
`;
  const __dirname = dirname(fileURLToPath(import.meta.url));
  const outPath = resolve(__dirname, "..", "public", "sitemap.xml");
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, xml);
  console.log(`[sitemap] wrote ${outPath} (${urls.length} urls)`);
}

main();
