/**
 * Links to this site's pages in an assistant reply.
 *
 * The assistant is told to write a page as a Markdown link, `[Billing](/account/billing)`, which `renderChatMarkup`
 * draws as a link when it is given `siteLink`. A model sometimes writes the bare path instead, plain or in
 * backticks; this turns those into the same Markdown link before the reply is drawn. Only paths into the site's
 * own sections count: any other path (`/logs/latest.log`, `/plugins`) is a file on a server and stays as written.
 */

/** The first segment of every page a customer can open (the routes in `app.js`). */
export const SITE_SECTIONS = [
  'account', 'products', 'support', 'community', 'servers', 'snapshots', 'external-servers', 'status', 'tos',
  'privacy', 'refund-policy', 'login', 'signup', 'forgot-password', 'create-free-server', 'downloads', 'migrate',
  'contact', 'minecraft-server-list',
];

const PAGE = String.raw`\/(?:${SITE_SECTIONS.join('|')})(?:\/[A-Za-z0-9\-_~%?=&#+\/]*)?`;
/** A bare page path: at the start, after a space, a quote or an opening bracket that is not a Markdown link's. */
const BARE_PAGE = new RegExp(String.raw`(?<=^|[\s"'“‘«(])(?<!\]\()(${PAGE})(?=$|[\s"'”’».,;:!?)])`, 'g');
/** A code span that holds nothing but a page path. */
const CODE_PAGE = new RegExp(String.raw`^\x60(${PAGE})\x60$`);
const CODE = /(\x60\x60\x60[^]*?\x60\x60\x60|\x60[^\x60\n]+\x60)/;

/** `text` with every bare page path, and every code span that is only a page path, as `[path](path)`. */
export function linkBarePages(text) {
  return String(text || '')
    .split(CODE)
    .map((piece, i) => {
      if (i % 2 === 0) return piece.replace(BARE_PAGE, '[$1]($1)');
      const page = CODE_PAGE.exec(piece);
      return page ? `[${page[1]}](${page[1]})` : piece;
    })
    .join('');
}
