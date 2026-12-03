import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

import { loadEnv } from "vite";

const SITE_URL = "https://gaecchimounet.fr";
const DEFAULT_IMAGE = `${SITE_URL}/img/bg_img/DSC045421.webp`;
const distDirectory = resolve("dist");
const seoDirectory = resolve(distDirectory, "_seo");
const recipeSeoDirectory = resolve(seoDirectory, "recipes");

const staticPages = [
    {
        path: "/",
        file: "index.html",
        title: "GAEC Chimounet — Maraîchers bio à Trébons",
        description:
            "Le GAEC Chimounet cultive des légumes biologiques et de saison à Trébons, dans les Hautes-Pyrénées.",
    },
    {
        path: "/galerie",
        file: "galerie.html",
        title: "Galerie de l’exploitation | GAEC Chimounet",
        description:
            "Découvrez en images notre exploitation maraîchère biologique, nos cultures et nos légumes de saison à Trébons.",
    },
    {
        path: "/recettes",
        file: "recettes.html",
        title: "Recettes de saison | GAEC Chimounet",
        description:
            "Des recettes simples et généreuses pour cuisiner les légumes biologiques au fil des saisons.",
    },
    {
        path: "/produits",
        file: "produits.html",
        title: "Légumes bio et produits de saison | GAEC Chimounet",
        description:
            "Consultez les légumes biologiques et produits de saison disponibles au GAEC Chimounet.",
    },
    {
        path: "/contact",
        file: "contact.html",
        title: "Contact et points de vente | GAEC Chimounet",
        description:
            "Contactez le GAEC Chimounet et retrouvez nos marchés, points de distribution et horaires dans les Hautes-Pyrénées.",
    },
    {
        path: "/mentions-legales",
        file: "mentions-legales.html",
        title: "Mentions légales | GAEC Chimounet",
        description: "Informations légales relatives au site du GAEC Chimounet.",
    },
    {
        path: "/politique-de-confidentialite",
        file: "politique-de-confidentialite.html",
        title: "Politique de confidentialité | GAEC Chimounet",
        description:
            "Consultez la politique de confidentialité et les informations relatives aux données du site GAEC Chimounet.",
    },
];

function escapeHtml(value) {
    return String(value)
        .replaceAll("&", "&amp;")
        .replaceAll('"', "&quot;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;");
}

function escapeXml(value) {
    return escapeHtml(value).replaceAll("'", "&apos;");
}

function absoluteMediaUrl(path, supabaseUrl) {
    if (!path) return DEFAULT_IMAGE;
    if (/^https?:\/\//.test(path)) return path;
    if (path.startsWith("/")) return `${SITE_URL}${path}`;

    const encodedPath = path
        .split("/")
        .map((segment) => encodeURIComponent(segment))
        .join("/");

    return `${supabaseUrl}/storage/v1/object/public/medias/${encodedPath}`;
}

function withMetadata(source, { title, description, canonical, image, type = "website" }) {
    const metadata = [
        `    <link rel="canonical" href="${escapeHtml(canonical)}" />`,
        `    <link rel="sitemap" type="application/xml" href="${SITE_URL}/sitemap.xml" />`,
        `    <meta property="og:locale" content="fr_FR" />`,
        `    <meta property="og:site_name" content="GAEC Chimounet" />`,
        `    <meta property="og:type" content="${type}" />`,
        `    <meta property="og:title" content="${escapeHtml(title)}" />`,
        `    <meta property="og:description" content="${escapeHtml(description)}" />`,
        `    <meta property="og:url" content="${escapeHtml(canonical)}" />`,
        `    <meta property="og:image" content="${escapeHtml(image)}" />`,
        `    <meta name="twitter:card" content="summary_large_image" />`,
        `    <meta name="twitter:title" content="${escapeHtml(title)}" />`,
        `    <meta name="twitter:description" content="${escapeHtml(description)}" />`,
        `    <meta name="twitter:image" content="${escapeHtml(image)}" />`,
    ].join("\n");

    return source
        .replace(/<title>.*?<\/title>/s, `<title>${escapeHtml(title)}</title>`)
        .replace(
            /<meta name="description" content="[^"]*" \/>/,
            `<meta name="description" content="${escapeHtml(description)}" />`,
        )
        .replace(/\s*<link rel="canonical"[^>]*>/g, "")
        .replace(/\s*<link rel="sitemap"[^>]*>/g, "")
        .replace(/\s*<meta property="og:[^>]*>/g, "")
        .replace(/\s*<meta name="twitter:[^>]*>/g, "")
        .replace(/\s*<title>/, `\n${metadata}\n    <title>`);
}

async function fetchPublishedRecipes() {
    const env = loadEnv("production", process.cwd(), "");
    const supabaseUrl = env.VITE_SUPABASE_URL || process.env.VITE_SUPABASE_URL;
    const anonKey = env.VITE_SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;

    if (!supabaseUrl || !anonKey) {
        throw new Error("Les variables Supabase sont requises pour générer le sitemap.");
    }

    const query = new URLSearchParams({
        select: "slug,title,summary,image_path,updated_at",
        is_published: "eq.true",
        order: "position.asc,created_at.desc",
    });
    const response = await fetch(`${supabaseUrl}/rest/v1/recipes?${query}`, {
        headers: {
            apikey: anonKey,
            Authorization: `Bearer ${anonKey}`,
        },
    });

    if (!response.ok) {
        throw new Error(`Impossible de charger les recettes (${response.status}).`);
    }

    return {
        recipes: await response.json(),
        supabaseUrl,
    };
}

const baseHtml = await readFile(resolve(distDirectory, "index.html"), "utf8");
const { recipes, supabaseUrl } = await fetchPublishedRecipes();

await mkdir(recipeSeoDirectory, { recursive: true });

for (const page of staticPages) {
    const html = withMetadata(baseHtml, {
        title: page.title,
        description: page.description,
        canonical: `${SITE_URL}${page.path}`,
        image: DEFAULT_IMAGE,
    });
    const outputPath =
        page.path === "/"
            ? resolve(distDirectory, "index.html")
            : resolve(seoDirectory, page.file);

    await mkdir(resolve(outputPath, ".."), { recursive: true });
    await writeFile(outputPath, html);
}

for (const recipe of recipes) {
    const canonical = `${SITE_URL}/recettes/${recipe.slug}`;
    const html = withMetadata(baseHtml, {
        title: `${recipe.title} | Recette GAEC Chimounet`,
        description: recipe.summary,
        canonical,
        image: absoluteMediaUrl(recipe.image_path, supabaseUrl),
        type: "article",
    });

    await writeFile(resolve(recipeSeoDirectory, `${recipe.slug}.html`), html);
}

const sitemapEntries = [
    ...staticPages.map((page) => ({ loc: `${SITE_URL}${page.path}` })),
    ...recipes.map((recipe) => ({
        loc: `${SITE_URL}/recettes/${recipe.slug}`,
        lastmod: recipe.updated_at?.slice(0, 10),
        image: absoluteMediaUrl(recipe.image_path, supabaseUrl),
        imageTitle: recipe.title,
    })),
];
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${sitemapEntries
    .map(
        (entry) => `  <url>
    <loc>${escapeXml(entry.loc)}</loc>${entry.lastmod ? `\n    <lastmod>${entry.lastmod}</lastmod>` : ""}${entry.image ? `\n    <image:image>\n      <image:loc>${escapeXml(entry.image)}</image:loc>\n      <image:title>${escapeXml(entry.imageTitle)}</image:title>\n    </image:image>` : ""}
  </url>`,
    )
    .join("\n")}
</urlset>
`;

await writeFile(resolve(distDirectory, "sitemap.xml"), sitemap);
await writeFile(
    resolve(distDirectory, "robots.txt"),
    `User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /_seo/\nSitemap: ${SITE_URL}/sitemap.xml\n`,
);

console.log(
    `SEO généré : ${staticPages.length} pages, ${recipes.length} recettes et sitemap.xml.`,
);
