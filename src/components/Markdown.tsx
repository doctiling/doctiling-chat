import * as React from 'react';
import { classifyReference, ReferenceChip, ReferenceGroup, type Reference } from '@doctiling/ui/molecules/reference-chip';
import { parseMarkdown, type Block, type Inline } from '../lib/markdown';
import { AnswerImage } from './AnswerImage';
import { useRenderCode, type RenderCode } from '../lib/render-code';
import { useOptionalLanguage } from '../i18n/use-language';

type Props = {
  markdown: string;
  /** Internal links (citations) are intercepted and routed here instead of navigating. */
  onInternalLink?: (href: string) => void;
  /** An agent answer: every link is a reference chip, links cited together one group (web spec 103 FR-011). */
  references?: boolean;
  className?: string;
};

type Ctx = {
  onInternalLink?: (href: string) => void;
  /** Present for an agent answer. */
  refs?: {
    hint: (r: Reference) => string;
    moreLabel: (count: number) => string;
    listLabel: string;
  };
};

type LinkNode = Extract<Inline, { type: 'link' }>;

// Links separated only by spaces, commas or semicolons were cited together.
const GAP = /^[\s,;]*$/;
// `[web:1]`: an id with no fragment behind it, saved by web before 0.125.1.
const STRAY_WEB_ID = /[ \t]*\(?\[{1,2}web:[^\]\s]{0,40}\]{1,2}\)?/g;

function inlineText(nodes: Inline[]): string {
  return nodes.map((n) => ('value' in n ? n.value : inlineText(n.children))).join('');
}

type Item = { node: Inline } | { group: LinkNode[] };

function groupLinks(nodes: Inline[]): Item[] {
  const items: Item[] = [];
  let i = 0;
  while (i < nodes.length) {
    const node = nodes[i]!;
    if (node.type !== 'link') {
      items.push({ node });
      i++;
      continue;
    }
    const run: LinkNode[] = [node];
    let j = i + 1;
    while (j < nodes.length) {
      const here = nodes[j]!;
      const next = here.type === 'text' && GAP.test(here.value) ? nodes[j + 1] : here;
      if (!next || next.type !== 'link') break;
      run.push(next);
      j = next === here ? j + 1 : j + 2;
    }
    if (run.length > 1) {
      items.push({ group: run });
      i = j;
    } else {
      items.push({ node });
      i++;
    }
  }
  return items;
}

function renderLink(n: LinkNode, idx: number, ctx: Ctx): React.ReactNode {
  const { onInternalLink, refs } = ctx;
  const reference = refs ? classifyReference(n.href, inlineText(n.children)) : null;
  if (refs && reference) {
    return <ReferenceChip key={idx} reference={reference} hint={refs.hint(reference)} onOpenInternal={onInternalLink} />;
  }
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
        {renderInline(n.children, ctx)}
      </a>
    );
  }
  const safe = /^(https?:|mailto:|tel:|geo:|\/)/i.test(n.href);
  return (
    <a key={idx} href={safe ? n.href : '#'} target={internal ? undefined : '_blank'} rel="noreferrer noopener">
      {renderInline(n.children, ctx)}
    </a>
  );
}

function renderNode(n: Inline, idx: number, ctx: Ctx): React.ReactNode {
  switch (n.type) {
    case 'text':
      return <React.Fragment key={idx}>{n.value}</React.Fragment>;
    case 'strong':
      return <strong key={idx}>{renderInline(n.children, ctx)}</strong>;
    case 'em':
      return <em key={idx}>{renderInline(n.children, ctx)}</em>;
    case 'mark':
      return <mark key={idx}>{renderInline(n.children, ctx)}</mark>;
    case 'code':
      return <code key={idx}>{n.value}</code>;
    case 'link':
      return renderLink(n, idx, ctx);
    case 'image':
      return <AnswerImage key={`${idx}-${n.src}`} src={n.src} alt={n.value} />;
  }
}

function renderInline(nodes: Inline[], ctx: Ctx): React.ReactNode[] {
  const { refs } = ctx;
  if (!refs) return nodes.map((n, idx) => renderNode(n, idx, ctx));
  return groupLinks(nodes).map((item, idx) => {
    if ('node' in item) return renderNode(item.node, idx, ctx);
    const references = item.group
      .map((l) => classifyReference(l.href, inlineText(l.children)))
      .filter((r): r is Reference => r !== null);
    return (
      <ReferenceGroup
        key={idx}
        references={references}
        hint={refs.hint}
        moreLabel={refs.moreLabel}
        listLabel={refs.listLabel}
        onOpenInternal={ctx.onInternalLink}
      />
    );
  });
}

function renderBlock(b: Block, key: number, ctx: Ctx, renderCode?: RenderCode): React.ReactNode {
  switch (b.type) {
    case 'heading': {
      const Tag = `h${b.level}` as 'h1' | 'h2' | 'h3';
      return <Tag key={key}>{renderInline(b.children, ctx)}</Tag>;
    }
    case 'paragraph':
      return <p key={key}>{renderInline(b.children, ctx)}</p>;
    case 'list': {
      const Tag = b.ordered ? 'ol' : 'ul';
      return (
        <Tag key={key}>
          {b.items.map((item, i) => (
            <li key={i}>{renderInline(item, ctx)}</li>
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
      return <blockquote key={key}>{renderInline(b.children, ctx)}</blockquote>;
    case 'table':
      return (
        <div key={key} className="overflow-x-auto">
          <table>
            <thead>
              <tr>
                {b.header.map((c, i) => (
                  <th key={i}>{renderInline(c, ctx)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {b.rows.map((r, ri) => (
                <tr key={ri}>
                  {r.map((c, ci) => (
                    <td key={ci}>{renderInline(c, ctx)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
  }
}

export function Markdown({ markdown, onInternalLink, references = false, className = '' }: Props) {
  const lang = useOptionalLanguage();
  const text = references && markdown.includes('web:') ? markdown.replace(STRAY_WEB_ID, '') : markdown;
  const blocks = React.useMemo(() => parseMarkdown(text), [text]);
  const renderCode = useRenderCode();
  const ctx = React.useMemo<Ctx>(() => {
    if (!references) return { onInternalLink };
    const t = lang?.t;
    return {
      onInternalLink,
      refs: {
        hint: (r) => (t ? t(`markdown.references.hint.${r.kind}`, { detail: r.detail ?? r.label }) : (r.detail ?? r.label)),
        moreLabel: (count) => (t ? t('markdown.references.more', { count }) : `+${count}`),
        listLabel: t ? t('markdown.references.list') : '',
      },
    };
  }, [references, onInternalLink, lang]);
  return <div className={`prose-chat break-words text-base leading-relaxed ${className}`}>{blocks.map((b, i) => renderBlock(b, i, ctx, renderCode))}</div>;
}
