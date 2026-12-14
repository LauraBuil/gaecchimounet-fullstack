const baseUrl = (process.argv[2] || "").replace(/\/$/, "");

if (!baseUrl.startsWith("https://")) {
    throw new Error("Indiquez l’adresse HTTPS du site à vérifier.");
}

const isStaging = new URL(baseUrl).hostname.startsWith("staging.");
const publicRoutes = [
    { path: "/", canonical: "https://gaecchimounet.fr/" },
    { path: "/galerie", canonical: "https://gaecchimounet.fr/galerie" },
    { path: "/recettes", canonical: "https://gaecchimounet.fr/recettes" },
    {
        path: "/recettes/omelette-blettes-herbes-fraiches",
        canonical:
            "https://gaecchimounet.fr/recettes/omelette-blettes-herbes-fraiches",
    },
    { path: "/produits", canonical: "https://gaecchimounet.fr/produits" },
    { path: "/contact", canonical: "https://gaecchimounet.fr/contact" },
    {
        path: "/mentions-legales",
        canonical: "https://gaecchimounet.fr/mentions-legales",
    },
    {
        path: "/politique-de-confidentialite",
        canonical: "https://gaecchimounet.fr/politique-de-confidentialite",
    },
];

for (const route of publicRoutes) {
    const response = await fetch(`${baseUrl}${route.path}`, { redirect: "error" });
    const html = await response.text();

    if (!response.ok) {
        throw new Error(`${route.path} répond avec le statut ${response.status}.`);
    }

    if (!response.headers.get("content-type")?.includes("text/html")) {
        throw new Error(`${route.path} ne renvoie pas une page HTML.`);
    }

    if (!html.includes('id="root"')) {
        throw new Error(
            `${route.path} ne contient pas le point de montage de l’application.`,
        );
    }

    if (!html.includes(`rel="canonical" href="${route.canonical}"`)) {
        throw new Error(`${route.path} ne contient pas sa bonne URL canonique.`);
    }

    const expectsNoIndex = isStaging;
    if ((html.includes("noindex, nofollow")) !== expectsNoIndex) {
        throw new Error(`${route.path} a une directive d’indexation incorrecte.`);
    }
}

const adminResponse = await fetch(`${baseUrl}/admin/connexion`, {
    redirect: "error",
});

if (!adminResponse.ok) {
    throw new Error(
        `/admin/connexion répond avec le statut ${adminResponse.status}.`,
    );
}

if (!adminResponse.headers.get("x-robots-tag")?.includes("noindex")) {
    throw new Error("Le back-office n’est pas protégé de l’indexation.");
}

const missingResponse = await fetch(`${baseUrl}/page-seo-inexistante`, {
    redirect: "error",
});

if (missingResponse.status !== 404) {
    throw new Error(
        `Une adresse inexistante répond ${missingResponse.status} au lieu de 404.`,
    );
}

const robotsResponse = await fetch(`${baseUrl}/robots.txt`, { redirect: "error" });
const robots = await robotsResponse.text();

if (!robotsResponse.ok || !robotsResponse.headers.get("content-type")?.includes("text/plain")) {
    throw new Error("robots.txt n’est pas servi comme un fichier texte valide.");
}

if (isStaging ? !robots.includes("Disallow: /") : !robots.includes("Sitemap:")) {
    throw new Error("robots.txt ne contient pas les bonnes directives.");
}

if (!isStaging) {
    for (const [path, destination] of [
        ["/apropos.html", "/contact"],
        ["/mentionslegales", "/mentions-legales"],
        ["/index.html", "/"],
    ]) {
        const response = await fetch(`${baseUrl}${path}`, { redirect: "manual" });
        const location = response.headers.get("location");
        if (response.status !== 301 || !location || new URL(location, baseUrl).href !== `${baseUrl}${destination}`) {
            throw new Error(`${path} ne redirige pas de façon permanente vers ${destination}.`);
        }
    }

    const sitemapResponse = await fetch(`${baseUrl}/sitemap.xml`, {
        redirect: "error",
    });
    const sitemap = await sitemapResponse.text();

    if (!sitemapResponse.ok || !sitemap.includes("<urlset")) {
        throw new Error("sitemap.xml n’est pas accessible ou n’est pas valide.");
    }

    if (!sitemap.includes("/recettes/omelette-blettes-herbes-fraiches")) {
        throw new Error("Le sitemap ne contient pas les recettes publiées.");
    }

    const wwwResponse = await fetch("https://www.gaecchimounet.fr/", {
        redirect: "manual",
    });

    if (
        wwwResponse.status !== 301 ||
        wwwResponse.headers.get("location") !== "https://gaecchimounet.fr/"
    ) {
        throw new Error("Le domaine www ne redirige pas vers le domaine principal.");
    }
}

const imageResponse = await fetch(
    `${baseUrl}/img/recipes/omelette-blettes-herbes-fraiches.webp?v=1`,
);

if (!imageResponse.ok) {
    throw new Error(`L’image témoin répond avec le statut ${imageResponse.status}.`);
}

if (imageResponse.headers.get("content-type") !== "image/webp") {
    throw new Error("L’image témoin n’est pas servie au format WebP.");
}

const cacheControl = imageResponse.headers.get("cache-control") || "";

if (!cacheControl.includes("max-age=31536000")) {
    throw new Error("Le cache longue durée des images n’est pas actif.");
}

console.log(
    `Test réussi sur ${baseUrl} : ${publicRoutes.length} pages, l’indexation et l’image témoin sont conformes.`,
);
