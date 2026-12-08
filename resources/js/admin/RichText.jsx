/* Small rich-text editor (bold, italic, headings, lists, links, quotes). The server sanitises everything it stores. */
import { useEffect, useRef } from 'react';
import { promptDialog } from '../shared/ui';

const CMDS = [
  ['B', 'bold', 'Bold'], ['I', 'italic', 'Italic'], ['U', 'underline', 'Underline'],
  ['H2', 'formatBlock:H2', 'Heading'], ['H3', 'formatBlock:H3', 'Sub-heading'], ['¶', 'formatBlock:P', 'Paragraph'],
  ['• List', 'insertUnorderedList', 'Bulleted list'], ['1. List', 'insertOrderedList', 'Numbered list'], ['❝', 'formatBlock:BLOCKQUOTE', 'Quote'],
  ['Link', 'link', 'Insert link'], ['Unlink', 'unlink', 'Remove link'], ['Clear', 'removeFormat', 'Clear formatting'],
];

export default function RichText({ value, onChange, label = 'Text', minHeight }) {
  const ref = useRef(null);
  const last = useRef(value);
  useEffect(() => {
    if (ref.current && value !== last.current && value !== ref.current.innerHTML) ref.current.innerHTML = value || '';
    last.current = value;
  }, [value]);
  useEffect(() => { if (ref.current) ref.current.innerHTML = value || ''; }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const emit = () => { last.current = ref.current.innerHTML; onChange(ref.current.innerHTML); };
  const run = async cmd => {
    ref.current.focus();
    if (cmd === 'link') {
      // Remember the selected text: the link box takes the focus away from the editor
      const sel = window.getSelection();
      const range = sel.rangeCount && ref.current.contains(sel.anchorNode) ? sel.getRangeAt(0).cloneRange() : null;
      const url = await promptDialog({ title: 'Insert a link', label: 'Link address', placeholder: 'https://…, /page, mailto: or tel:', icon: 'link',
        hint: range && !range.collapsed ? `Links the selected text: "${range.toString().slice(0, 60)}"` : 'Tip: select some text first to turn it into a link.',
        validate: v => /^(https?:\/\/|\/|#|mailto:|tel:)/i.test(v) ? '' : 'Use a link that starts with https://, /, #, mailto: or tel:', confirmLabel: 'Insert link' });
      ref.current.focus();
      if (range) { sel.removeAllRanges(); sel.addRange(range); }
      if (!url) return;
      document.execCommand('createLink', false, url);
    } else if (cmd.startsWith('formatBlock:')) document.execCommand('formatBlock', false, cmd.split(':')[1]);
    else document.execCommand(cmd, false, null);
    emit();
  };
  const onPaste = e => {   // paste as plain text so no foreign styles or scripts come in
    e.preventDefault();
    const text = e.clipboardData.getData('text/plain');
    document.execCommand('insertText', false, text);
  };
  return (
    <div className="rte">
      <div className="rte-bar" role="toolbar" aria-label={`${label} formatting`}>
        {CMDS.map(([t, c, title]) => <button key={c} type="button" title={title} aria-label={title} onMouseDown={e => e.preventDefault()} onClick={() => run(c)}>{t}</button>)}
      </div>
      <div ref={ref} className="rte-area" contentEditable suppressContentEditableWarning role="textbox" aria-multiline="true" aria-label={label}
        style={minHeight ? { minHeight } : undefined} onInput={emit} onBlur={emit} onPaste={onPaste} />
    </div>
  );
}
