/** Resolve static assets against the Vite deployment base (root or project site). */
export const assetUrl = (path: string): string => `${import.meta.env.BASE_URL}${path.replace(/^\/+/, '')}`;
