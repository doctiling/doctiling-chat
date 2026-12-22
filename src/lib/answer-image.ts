import * as React from 'react';

// An image a document carries is `/api/table-images/{id}`, which asks for a studio session. A
// visitor has none, so the public chat reads the same image through its own link.
const OWN_IMAGE = /^\/api\/table-images\/([A-Za-z0-9_-]+)(?:\?size=(thumb|full))?$/;

export type ImageRoute = (id: string, size: 'thumb' | 'full') => string;

const sessionRoute: ImageRoute = (id, size) => `/api/table-images/${id}?size=${size}`;

export function publicImageRoute(slug: string, apiBase = ''): ImageRoute {
  const base = `${apiBase.replace(/\/+$/, '')}/api/public/chat/${encodeURIComponent(slug)}/images`;
  return (id, size) => `${base}/${id}?size=${size}`;
}

/** The address to load, or null for an image hosted elsewhere: loading it would tell that site who reads what. */
export function ownImageSrc(src: string, route: ImageRoute): string | null {
  const m = OWN_IMAGE.exec(src);
  return m ? route(m[1]!, (m[2] as 'thumb' | 'full' | undefined) ?? 'full') : null;
}

const ImageRouteContext = React.createContext<ImageRoute>(sessionRoute);

export const ImageRouteProvider = ImageRouteContext.Provider;

export const useImageRoute = (): ImageRoute => React.useContext(ImageRouteContext);
