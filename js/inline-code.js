(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BookInline = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const escape = value => String(value ?? '').replace(/[&<>"']/g,
    c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#x27;'}[c]));
  function html(value) {
    const text = String(value ?? '');
    let result = '', start = 0;
    for (const match of text.matchAll(/`([^`\r\n]+)`/g)) {
      result += escape(text.slice(start, match.index));
      result += '<code class="inline-code">' + escape(match[1]) + '</code>';
      start = match.index + match[0].length;
    }
    return result + escape(text.slice(start));
  }
  const plain = value => String(value ?? '').replace(/`([^`\r\n]+)`/g, '$1');
  return {html, plain, escape};
});
