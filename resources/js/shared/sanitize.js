/*
 * Client-side whitelist sanitiser - used ONLY for the admin's live preview of unsaved text.
 * Everything stored is sanitised again on the server (app/Support/Html.php), which is the real protection.
 */
const TAGS = new Set(['P', 'BR', 'HR', 'STRONG', 'B', 'EM', 'I', 'U', 'H2', 'H3', 'H4', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD', 'A', 'IMG']);
const ATTRS = { A: ['href', 'title', 'target'], IMG: ['src', 'alt', 'width', 'height'] };
const SAFE_URL = /^(https?:|mailto:|tel:|\/|#)/i;

export function sanitize(html) {
  const doc = new DOMParser().parseFromString(`<div>${html || ''}</div>`, 'text/html');
  const walk = node => {
    [...node.childNodes].forEach(ch => {
      if (ch.nodeType === 3) return;
      if (ch.nodeType !== 1 || !TAGS.has(ch.tagName)) {
        if (ch.nodeType === 1 && !['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED'].includes(ch.tagName)) {
          walk(ch); ch.replaceWith(...ch.childNodes);
        } else ch.remove();
        return;
      }
      [...ch.attributes].forEach(a => {
        const ok = (ATTRS[ch.tagName] || []).includes(a.name) && (!['href', 'src'].includes(a.name) || SAFE_URL.test(a.value.trim()));
        if (!ok) ch.removeAttribute(a.name);
      });
      if (ch.tagName === 'A') ch.setAttribute('rel', 'noopener noreferrer');
      walk(ch);
    });
  };
  const root = doc.body.firstChild;
  walk(root);
  return root.innerHTML;
}
