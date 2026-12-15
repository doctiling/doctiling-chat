import * as React from 'react';
import { parseMarkdown, type Block, type Inline } from '../lib/markdown';
import { useRenderCode, type RenderCode } from '../lib/render-code';
import { Globe } from 'lucide-react';
import { SimpleTooltip } from '@doctiling/ui/molecules/tooltip';
import { useOptionalLanguage } from '../i18n/use-language';
import { passageQuote } from '../lib/passage-link';

type Props = {
  markdown: string;
  /** Internal links (citations) are intercepted and routed here instead of navigating. */
  onInternalLink?: (href: string) => void;
  className?: string;
};

/** A web citation (web spec 103): a chip with the site; the hint quotes the passage it opens. */
function WebCitationChip({ href, quote, children }: { href: string; quote: string; children: React.ReactNode }) {
  const lang = useOptionalLanguage();
  const hint = lang ? lang.t('markdown.webCitation', { quote }) : quote;
  return (
    <SimpleTooltip label={hint}>
      <a
        href={href}
        target="_blank"
        rel="noreferrer noopener"
        data-web-citation=""
        aria-label={hint}
        className="mx-0.5 inline-flex items-center gap-1 rounded-full border border-border bg-muted px-2 py-px align-baseline text-xs font-medium text-muted-foreground no-underline hover:border-primary/40 hover:text-foreground"
      >
        <Globe className="h-3 w-3 shrink-0" strokeWidth={1.5} aria-hidden />
        {children}
      </a>
    </SimpleTooltip>
  );
}

function renderInline(nodes: Inline[], onInternalLink?: (href: string) => void): React.ReactNode[] {
  return nodes.map((n, idx) => {
    switch (n.type) {
      case 'text':
        return <React.Fragment key={idx}>{n.value}</React.Fragment>;
      case 'strong':
        return <strong key={idx}>{renderInline(n.children, onInternalLink)}</strong>;
      case 'em':
        return <em key={idx}>{renderInline(n.children, onInternalLink)}</em>;
      case 'mark':
        return <mark key={idx}>{renderInline(n.children, onInternalLink)}</mark>;
      case 'code':
        return <code key={idx}>{n.value}</code>;
      case 'link': {
        const internal = n.href.startsWith('/');
        if (internal && onInternalLink) {
          return (
            <a
              key={idx}
              href={n.href}
              data-citation="true"
              className="inline-flex min-h-[28px] items-center rounded px-0.5 font-medium"
              onClick={(e) => {
                e.preventDefault();
                onInternalLink(n.href);
              }}
            >
              {renderInline(n.children, onInternalLink)}
            </a>
          );
        }
        const quote = passageQuote(n.href);
        if (quote) {
          return (
            <WebCitationChip key={idx} href={n.href} quote={quote}>
              {renderInline(n.children, onInternalLink)}
            </WebCitationChip>
          );
        }
        const safe = /^(https?:|mailto:|\/)/i.test(n.href);
        return (
          <a key={idx} href={safe ? n.href : '#'} target={internal ? undefined : '_blank'} rel="noreferrer noopener">
            {renderInline(n.children, onInternalLink)}
          </a>
        );
      }
    }
  });
}

function renderBlock(
  b: Block,
  key: number,
  onInternalLink?: (href: string) => void,
  renderCode?: RenderCode,
): React.ReactNode {
  switch (b.type) {
    case 'heading': {
      const Tag = `h${b.level}` as 'h1' | 'h2' | 'h3';
      return <Tag key={key}>{renderInline(b.children, onInternalLink)}</Tag>;
    }
    case 'paragraph':
      return <p key={key}>{renderInline(b.children, onInternalLink)}</p>;
    case 'list': {
      const Tag = b.ordered ? 'ol' : 'ul';
      return (
        <Tag key={key}>
          {b.items.map((item, i) => (
            <li key={i}>{renderInline(item, onInternalLink)}</li>
          ))}
        </Tag>
      );
    }
    case 'code': {
      const custom = b.lang && renderCode ? renderCode(b.lang, b.value) : null;
      if (custom) return <React.Fragment key={key}>{custom}</React.Fragment>;
      return (
        <pre key={key}>
          <code>{b.value}</code>
        </pre>
      );
    }
    case 'quote':
      return <blockquote key={key}>{renderInline(b.children, onInternalLink)}</blockquote>;
    case 'table':
      return (
        <div key={key} className="overflow-x-auto">
          <table>
            <thead>
              <tr>
                {b.header.map((c, i) => (
                  <th key={i}>{renderInline(c, onInternalLink)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {b.rows.map((r, ri) => (
                <tr key={ri}>
                  {r.map((c, ci) => (
                    <td key={ci}>{renderInline(c, onInternalLink)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
  }
}

export function Markdown({ markdown, onInternalLink, className = '' }: Props) {
  const blocks = React.useMemo(() => parseMarkdown(markdown), [markdown]);
  const renderCode = useRenderCode();
  return <div className={`prose-chat break-words text-base leading-relaxed ${className}`}>{blocks.map((b, i) => renderBlock(b, i, onInternalLink, renderCode))}</div>;
}
