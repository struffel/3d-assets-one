export type Creator = { id: number; slug: string; name: string; url: string; license: "public-domain" | "open" | "other"; licenseUrl?: string };

// IDs match the original site, even though each implementation has its own database.
export const creators: Creator[] = [
  { id: 1, slug: "ambientcg", name: "ambientCG", url: "https://ambientcg.com", license: "public-domain", licenseUrl: "https://docs.ambientcg.com/license/" },
  { id: 2, slug: "polyhaven", name: "Poly Haven", url: "https://polyhaven.com", license: "public-domain", licenseUrl: "https://polyhaven.com/license" },
  { id: 3, slug: "sharetextures", name: "Share Textures", url: "https://www.sharetextures.com", license: "public-domain", licenseUrl: "https://www.sharetextures.com/p/license" },
  { id: 4, slug: "3d-textures", name: "3D Textures", url: "https://3dtextures.me", license: "public-domain", licenseUrl: "https://3dtextures.me/about/" },
  { id: 6, slug: "texturecan", name: "Texture Can", url: "https://www.texturecan.com", license: "public-domain", licenseUrl: "https://www.texturecan.com/terms/" },
];
export const creatorById = (id: number) => creators.find((creator) => creator.id === id);
export const creatorBySlug = (slug: string) => creators.find((creator) => creator.slug === slug);