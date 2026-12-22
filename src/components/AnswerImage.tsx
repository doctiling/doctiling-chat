import * as React from 'react';
import { ownImageSrc, useImageRoute } from '../lib/answer-image';

/** A document's image inside an answer. One that cannot be read leaves its description, never a broken frame. */
export function AnswerImage({ src, alt }: { src: string; alt: string }) {
  const own = ownImageSrc(src, useImageRoute());
  const [failed, setFailed] = React.useState(false);
  if (own && !failed) {
    return <img src={own} alt={alt} loading="lazy" onError={() => setFailed(true)} className="my-2 block max-h-[60vh] max-w-full rounded-md" />;
  }
  if (!own && /^https?:/i.test(src)) {
    return (
      <a href={src} target="_blank" rel="noreferrer noopener">
        {alt || src}
      </a>
    );
  }
  return alt ? <em>{alt}</em> : null;
}
