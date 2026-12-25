(function (root, factory) {
  'use strict';
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ProjectReference = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';
  const inline = root.BookInline || (typeof module === 'object' && module.exports ? require('./inline-code.js') : null);

  function element(doc, tag, text, className) {
    const node = doc.createElement(tag);
    if (text !== undefined && text !== null) {
      if (inline && tag !== 'code' && tag !== 'pre') node.innerHTML = inline.html(text);
      else node.textContent = String(text);
    }
    if (className) node.className = className;
    return node;
  }

  function paragraphs(parent, values) {
    for (const value of values || []) parent.append(element(parent.ownerDocument, 'p', value));
  }

  function list(parent, title, values) {
    if (!values || !values.length) return;
    const doc = parent.ownerDocument;
    if (title) parent.append(element(doc, 'h4', title));
    const ul = element(doc, 'ul');
    for (const value of values) ul.append(element(doc, 'li', value));
    parent.append(ul);
  }

  function code(parent, value) {
    if (!value) return;
    const doc = parent.ownerDocument;
    const pre = element(doc, 'pre');
    pre.append(element(doc, 'code', value));
    parent.append(pre);
  }

  function table(parent, caption, headers, rows) {
    const doc = parent.ownerDocument;
    const wrap = element(doc, 'div', null, 'project-ref-table-wrap');
    wrap.tabIndex = 0;
    wrap.setAttribute('role', 'region');
    wrap.setAttribute('aria-label', (inline ? inline.plain(caption) : caption) + ' — horizontally scrollable table');
    const grid = element(doc, 'table');
    grid.append(element(doc, 'caption', caption));
    const head = element(doc, 'thead');
    const headRow = element(doc, 'tr');
    for (const value of headers) {
      const cell = element(doc, 'th', value);
      cell.scope = 'col';
      headRow.append(cell);
    }
    head.append(headRow);
    grid.append(head);
    const body = element(doc, 'tbody');
    for (const row of rows) {
      const tr = element(doc, 'tr');
      row.forEach((value, index) => {
        const cell = element(doc, index === 0 ? 'th' : 'td', value);
        if (index === 0) cell.scope = 'row';
        tr.append(cell);
      });
      body.append(tr);
    }
    grid.append(body);
    wrap.append(grid);
    parent.append(wrap);
  }

  function details(parent, title, className) {
    const doc = parent.ownerDocument;
    const panel = element(doc, 'details', null, className || 'project-ref-subsection');
    panel.append(element(doc, 'summary', title));
    parent.append(panel);
    return panel;
  }

  function linkToReference(parent, target) {
    if (!target) return;
    const doc = parent.ownerDocument;
    const p = element(doc, 'p');
    const link = element(doc, 'a', 'Open the JavaScript primer, complete ISA, memory map, and language reference');
    link.href = '#' + target.id;
    link.addEventListener('click', function () { target.open = true; });
    p.append(link);
    parent.append(p);
  }

  function mountLab(host, lab, referenceTarget) {
    if (host.querySelector('[data-lab-reference]')) return false;
    const doc = host.ownerDocument;
    const panel = details(host, 'Interface reference', 'project-reference lab-interface-reference');
    panel.dataset.labReference = lab.id;
    panel.append(element(doc, 'h4', lab.title));
    code(panel, lab.signature);
    linkToReference(panel, referenceTarget);
    table(panel, 'Arguments for ' + lab.component, ['Argument', 'Type', 'Meaning'],
      lab.inputs.map(input => [input.name, input.type, input.description]));
    panel.append(element(doc, 'h4', 'Return value'));
    code(panel, lab.returns.type);
    paragraphs(panel, [lab.returns.description]);
    list(panel, 'Supplied helpers', lab.helpers);
    list(panel, 'Allowed state changes', lab.mutations);
    list(panel, 'Rejected inputs and errors', lab.errors);
    list(panel, 'Implementation contract', lab.requirements);
    panel.append(element(doc, 'h4', 'One interface example'));
    paragraphs(panel, [lab.example.setup]);
    code(panel, lab.example.call);
    paragraphs(panel, ['Expected return value:']);
    code(panel, lab.example.result);
    if (lab.example.after) paragraphs(panel, ['State afterward: ' + lab.example.after]);
    return true;
  }

  function mountMachine(host, data, id) {
    const previous = host.querySelector('[data-project-machine-reference]');
    if (previous) return {panel: previous, added: false};
    const doc = host.ownerDocument;
    const panel = details(host, data.title + ': languages, ISA, and component interfaces', 'project-reference machine-interface-reference');
    panel.id = id;
    panel.dataset.projectMachineReference = 'true';
    paragraphs(panel, data.introduction);

    const primer = details(panel, 'JavaScript for the build projects');
    paragraphs(primer, data.primer.paragraphs);
    paragraphs(primer, [data.primer.exampleIntro]);
    code(primer, data.primer.example);
    paragraphs(primer, [data.primer.exampleExplanation]);
    table(primer, 'Syntax used in the project templates', data.primer.rows[0], data.primer.rows.slice(1));
    paragraphs(primer, data.primer.notes);

    const machine = details(panel, 'Machine state, flags, and memory map');
    paragraphs(machine, data.machine.summary);
    table(machine, 'Memory regions in the teaching computer (both endpoints included)', ['Region', 'Start', 'End', 'Use'],
      data.machine.memory.map(region => [region.name, region.start, region.end, region.description]));
    table(machine, 'Arithmetic flag definitions', ['Flag', 'Meaning'],
      data.machine.flags.map(flag => [flag.name, flag.meaning]));
    list(machine, 'Execution rules', data.machine.execution);

    const isa = details(panel, 'Complete instruction encodings');
    paragraphs(isa, data.isa.encoding);
    table(isa, 'Four-byte instruction formats', ['Format', 'Assembly operands', 'Byte a', 'Byte b', 'Byte c'],
      data.isa.formats.map(format => [format.id, format.operands, format.a, format.b, format.c]));
    for (const format of data.isa.formats) {
      paragraphs(isa, [format.id + ': ' + format.rules.join(' ')]);
    }
    table(isa, 'Instruction opcodes', ['Decimal / hex', 'Instruction', 'Format', 'Assembly syntax', 'Effect'],
      data.isa.operations.map(op => [op.code + ' / 0x' + op.hex, op.name, op.format, op.syntax, op.effect]));

    const assembly = details(panel, 'Assembly syntax and first-pass responsibilities');
    paragraphs(assembly, data.languages.assembly.paragraphs);
    code(assembly, data.languages.assembly.example);
    const harbor = details(panel, 'Source language syntax and limits');
    paragraphs(harbor, data.languages.tiny.paragraphs);
    code(harbor, data.languages.tiny.example);
    return {panel, added: true};
  }

  function mount(scope, reference) {
    scope = scope || root.document;
    reference = reference || (root.BookData && root.BookData.projectReference);
    if (!scope || !reference) return {labs: 0, machines: 0};
    const doc = scope.ownerDocument || scope;
    let target = doc.getElementById('tiny8-reference');
    let machines = 0;
    for (const host of scope.querySelectorAll('[data-tiny]')) {
      const existing = host.querySelector('[data-project-machine-reference]');
      let id = existing ? existing.id : 'tiny8-reference';
      if (!existing && doc.getElementById(id)) {
        let suffix = 2;
        while (doc.getElementById('tiny8-reference-' + suffix)) suffix++;
        id = 'tiny8-reference-' + suffix;
      }
      const result = mountMachine(host, reference, id);
      if (!target) target = result.panel;
      if (result.added) machines++;
    }
    const byId = new Map(reference.labs.map(lab => [lab.id, lab]));
    let labs = 0;
    for (const host of scope.querySelectorAll('[data-lab]')) {
      const lab = byId.get(host.dataset.lab);
      if (lab && mountLab(host, lab, target)) labs++;
    }
    return {labs, machines};
  }

  return {mount};
});
