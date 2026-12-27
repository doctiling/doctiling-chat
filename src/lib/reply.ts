// Answering one turn (mobile app): the quoted turn travels in front of the question, in the same form the app's own
// chat sends it, so the agent knows which one is meant. The server keeps the whole text; the bubble splits it again.
export type ReplyQuote = { role: 'user' | 'agent'; text: string };

const QUOTE_MAX = 400;
const LINK = /!?\[([^\]]*)\]\([^)]*\)/g;

export function quoteOf(text: string, max = QUOTE_MAX): string {
  const plain = text
    .replace(LINK, '$1')
    .replace(/[*_`#>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return plain.length > max ? `${plain.slice(0, max - 1).trimEnd()}…` : plain;
}

export function withQuote(question: string, quote: ReplyQuote | null): string {
  return quote?.text ? `> ${quote.text}\n\n${question}` : question;
}

export function splitQuote(content: string): { quote?: string; text: string } {
  const m = /^> ([^\n]+)\n\n([\s\S]+)$/.exec(content);
  return m ? { quote: m[1], text: m[2]! } : { text: content };
}
