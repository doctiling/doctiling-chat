import * as React from 'react';
import type { Language } from '../i18n';

/** What the chat hands the host's editor for one block of a text document. */
export type ChatEditorProps = {
  /** The block's Markdown as the chat holds it. */
  value: string;
  /** Every change, as Markdown (the chat joins the blocks and saves the whole text). */
  onChange: (markdown: string) => void;
  /** The chat's language (the person's choice), for the editor's menus and hints. */
  language: Language;
  /** Accessible name of the field. */
  label: string;
};

/**
 * Owner 2026-12-06: a block is edited with the studio's own editor (formatted text, a menu for bold, lists, links,
 * tables and tasks) instead of raw Markdown. The chat stays free of product code: it only offers the seam, the host
 * answers it. Without it, the chat falls back to a plain text field.
 */
export type RenderEditor = (props: ChatEditorProps) => React.ReactNode;

const RenderEditorContext = React.createContext<RenderEditor | undefined>(undefined);

export const RenderEditorProvider = RenderEditorContext.Provider;

export function useRenderEditor(): RenderEditor | undefined {
  return React.useContext(RenderEditorContext);
}
