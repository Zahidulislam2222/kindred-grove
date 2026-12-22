// Builds the versioned system prompt from the maintained page content.
import pages from '../../../content/storefront-pages.json' with { type: 'json' };

const ENTITIES = /** @type {Record<string, string>} */ ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ' });

/** @param {string} html */
export function htmlToText(html) {
  return html
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<\/(p|h[1-6]|li|summary|div|section|details|ul|ol)>/gi, '\n')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(#39|[a-z]+);/gi, (match, name) => ENTITIES[name.toLowerCase()] ?? match)
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ ?\n[\s]*/g, '\n')
    .trim();
}

/** @type {ReadonlySet<string>} */
export const pageHandles = new Set(pages.pages.map((page) => page.handle));

/** @param {string} instructions */
export function buildSystemPrompt(instructions) {
  const sections = pages.pages.map((page) => (
    `<page handle="${page.handle}" title="${page.title}">\n${htmlToText(page.body)}\n</page>`
  ));
  return `${instructions.replace(/\r\n/g, '\n').trim()}\n\n<store_pages>\n${sections.join('\n')}\n</store_pages>\n`;
}
