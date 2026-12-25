(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.FilePermissions = api;
    api.register(root.SystemsEngine);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function() {
  'use strict';

  const classes = [
    {key: 'owner', label: 'Owner', description: 'The file’s owner', shift: 6},
    {key: 'group', label: 'Group', description: 'Members of the file’s group', shift: 3},
    {key: 'others', label: 'Others', description: 'Other users', shift: 0}
  ];
  const permissions = [
    {letter: 'r', label: 'read', weight: 4, position: 2},
    {letter: 'w', label: 'write', weight: 2, position: 1},
    {letter: 'x', label: 'execute', weight: 1, position: 0}
  ];
  const presets = [
    {mode: '0600', label: '600 · Owner only'},
    {mode: '0644', label: '644 · Shared reading'},
    {mode: '0755', label: '755 · Executable file'}
  ];
  const escape = value => String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);

  function joinPermissions(bits) {
    const names = bits.filter(bit => bit.enabled).map(bit => bit.label);
    if (!names.length) return 'no permissions';
    if (names.length === 1) return names[0];
    if (names.length === 2) return names.join(' and ');
    return names.slice(0, -1).join(', ') + ', and ' + names[names.length - 1];
  }

  function describe(mode) {
    if (typeof mode !== 'string' || !/^0?[0-7]{3}$/.test(mode.trim())) {
      throw Error('Enter three octal digits (0–7), optionally preceded by 0, such as 644 or 0644.');
    }
    const value = parseInt(mode.trim(), 8);
    const octal = value.toString(8).padStart(3, '0');
    const groups = classes.map(group => {
      const digit = (value >> group.shift) & 7;
      const bits = permissions.map(permission => {
        const index = group.shift + permission.position;
        const mask = 1 << index;
        return {
          index, mask, letter: permission.letter, label: permission.label,
          weight: permission.weight, enabled: Boolean(value & mask)
        };
      });
      return {
        key: group.key, label: group.label, description: group.description,
        digit, bits, binary: digit.toString(2).padStart(3, '0'),
        symbolic: bits.map(bit => bit.enabled ? bit.letter : '-').join(''),
        meaning: joinPermissions(bits)
      };
    });
    return {
      value, mode: '0' + octal, octal, groups,
      binary: groups.map(group => group.binary).join(' '),
      symbolic: groups.map(group => group.symbolic).join(''),
      summary: groups.map(group => group.label + ': ' + group.meaning + '.').join(' ')
    };
  }

  function run(params) {
    const data = describe(params.mode);
    return {
      frames: [{
        title: 'Nine bits, three permission groups',
        detail: data.summary,
        view: 'file-permissions',
        data
      }],
      metrics: {'Octal mode': data.mode, 'Binary': data.binary, 'Permission characters': data.symbolic},
      model: 'Unix-style read, write, and execute permission bits for a regular file.'
    };
  }

  function register(engine) {
    if (!engine || !engine.registry) throw Error('The permission figure requires SystemsEngine.');
    engine.registry['file-permissions'] = {
      id: 'file-permissions',
      title: 'One bit changes one permission',
      description: 'Toggle the read, write, and execute bits. See how each group becomes one octal digit.',
      fields: [{key: 'mode', label: 'Permission mode (octal)', value: '0644', type: 'text'}],
      run
    };
  }

  function renderBit(bit, group, interactive) {
    const label = group.label + ' ' + bit.label + ' permission, bit ' + bit.index +
      ', ' + (bit.enabled ? 'set to 1' : 'cleared to 0');
    const content = '<span class="permission-letter">' + bit.letter + '</span>' +
      '<strong class="permission-bit-value">' + Number(bit.enabled) + '</strong>' +
      '<span class="permission-weight">weight ' + bit.weight + '</span>' +
      '<small class="permission-index">bit ' + bit.index + '</small>';
    const className = 'permission-bit' + (bit.enabled ? ' is-set' : '');
    return interactive
      ? '<button type="button" class="' + className + '" data-permission-bit="' + bit.index +
        '" aria-pressed="' + bit.enabled + '" aria-label="' + escape(label) + '">' + content + '</button>'
      : '<span class="' + className + '" aria-label="' + escape(label) + '">' + content + '</span>';
  }

  function render(frame, {interactive = false} = {}) {
    if (!frame || frame.view !== 'file-permissions') return null;
    const data = describe(frame.data.mode);
    const presetButtons = interactive
      ? '<div class="permission-presets" role="group" aria-label="Example permission modes">' +
        presets.map(preset => '<button type="button" data-permission-preset="' + preset.mode +
          '" aria-pressed="' + (data.mode === preset.mode) + '">' + preset.label + '</button>').join('') + '</div>'
      : '';
    const cards = data.groups.map(group => {
      const weights = group.bits.filter(bit => bit.enabled).map(bit => bit.weight);
      const sum = (weights.length ? weights.join(' + ') : '0') + ' = ' + group.digit;
      return '<section class="permission-group" aria-label="' + group.label + ' permissions">' +
        '<h4>' + group.label + '</h4><p class="permission-group-description">' + escape(group.description) + '</p>' +
        '<div class="permission-bits">' + group.bits.map(bit => renderBit(bit, group, interactive)).join('') + '</div>' +
        '<p class="permission-sum"><code>' + sum + '</code><span>octal digit</span></p>' +
        '<p class="permission-meaning">' + escape(group.meaning) + '</p></section>';
    }).join('');
    return '<div class="permission-explorer">' + presetButtons +
      '<p class="permission-instruction">' + (interactive ? 'Select a bit to switch it between 0 and 1. ' : '') +
      'Add the weights of the 1 bits in each group to get its octal digit.</p>' +
      '<div class="permission-groups">' + cards + '</div>' +
      '<dl class="permission-values">' +
      '<div><dt>Binary</dt><dd><code>' + data.binary + '</code></dd></div>' +
      '<div><dt>Octal mode</dt><dd><code>' + data.mode + '</code></dd></div>' +
      '<div><dt>Nine permission characters</dt><dd><code>' + data.symbolic + '</code></dd></div></dl>' +
      '<p class="permission-change">Start at 0644 and switch on the owner’s execute bit. Which octal digit changes?</p>' +
      '<p class="permission-key"><strong>For a regular file:</strong> <code>r</code> means read its contents; ' +
      '<code>w</code> means change its contents; <code>x</code> means execute it as a program. ' +
      'A dash means that permission bit is 0.</p></div>';
  }

  return {register, describe, render};
});
