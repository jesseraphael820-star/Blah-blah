(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };

  var TOGGLES = ['strings', 'rotate', 'members', 'numbers', 'selfDefend', 'deadCode', 'debugProtect', 'consoleDisable'];

  var PRESETS = {
    light: { strings: true, rotate: false, members: false, numbers: true, selfDefend: false, deadCode: false, debugProtect: false, consoleDisable: false },
    balanced: { strings: true, rotate: true, members: true, numbers: true, selfDefend: true, deadCode: true, debugProtect: false, consoleDisable: false },
    aggressive: { strings: true, rotate: true, members: true, numbers: true, selfDefend: true, deadCode: true, debugProtect: true, consoleDisable: false },
    maximum: { strings: true, rotate: true, members: true, numbers: true, selfDefend: true, deadCode: true, debugProtect: true, consoleDisable: true }
  };

  var SAMPLE = [
    "// Exemplo: pequeno módulo de UI",
    "function Store(name) {",
    "  this.name = name;",
    "  this.items = [];",
    "}",
    "Store.prototype.add = function (label, price) {",
    "  this.items.push({ label: label, price: price });",
    "  return 'adicionado: ' + label;",
    "};",
    "Store.prototype.total = function () {",
    "  var sum = 0;",
    "  for (var i = 0; i < this.items.length; i++) {",
    "    sum += this.items[i].price;",
    "  }",
    "  return 'Total de ' + this.name + ': R$ ' + sum.toFixed(2);",
    "};",
    "",
    "var loja = new Store('Mercado');",
    "loja.add('café', 18.9);",
    "loja.add('pão', 7.5);",
    "console.log(loja.total());"
  ].join("\n");

  function readOptions() {
    var o = {};
    TOGGLES.forEach(function (k) { o[k] = $(k).checked; });
    o.domainLock = $('domainLock').value;
    return o;
  }

  function applyPreset(name) {
    var p = PRESETS[name];
    if (!p) return;
    TOGGLES.forEach(function (k) { $(k).checked = !!p[k]; });
    document.querySelectorAll('.preset').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-preset') === name);
    });
  }

  function clearPresetHighlight() {
    document.querySelectorAll('.preset').forEach(function (b) { b.classList.remove('active'); });
  }

  function fmtBytes(n) {
    if (n < 1024) return n + ' B';
    return (n / 1024).toFixed(1) + ' KB';
  }

  function toast(msg, isErr) {
    var t = $('toast');
    t.textContent = msg;
    t.className = 'toast show' + (isErr ? ' err' : '');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.className = 'toast'; }, 2200);
  }

  function run() {
    var src = $('input').value;
    if (!src.trim()) { toast('Cole algum código primeiro.', true); return; }
    try {
      var res = window.JSObf.obfuscate(src, readOptions());
      $('output').value = res.code;
      var s = res.stats;
      $('st-in').textContent = fmtBytes(s.inputBytes);
      $('st-out').textContent = fmtBytes(s.outputBytes);
      $('st-str').textContent = s.stringsEncrypted;
      var overhead = s.inputBytes ? Math.round((s.outputBytes / s.inputBytes) * 100) : 0;
      $('st-ratio').textContent = overhead + '%';
      $('btn-copy').disabled = false;
      $('btn-download').disabled = false;
      toast('Obfuscado — ' + s.arraySize + ' strings no array, ' + s.membersConverted + ' membros convertidos.');
    } catch (e) {
      $('output').value = '/* Erro ao obfuscar: ' + (e && e.message) + ' */';
      toast('Falha: ' + (e && e.message), true);
    }
  }

  function copy() {
    var out = $('output').value;
    if (!out) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(out).then(function () { toast('Copiado.'); }, fallbackCopy);
    } else { fallbackCopy(); }
    function fallbackCopy() {
      var ta = $('output'); ta.removeAttribute('readonly'); ta.select();
      try { document.execCommand('copy'); toast('Copiado.'); } catch (e) { toast('Copie manualmente.', true); }
      ta.setAttribute('readonly', 'readonly');
    }
  }

  async function download() {
    var out = $('output').value;
    if (!out) return;
    // Hosted-artifact path: the sandbox only saves files through the downloads capability.
    try {
      var dl = (window.claude && window.claude.use) ? await window.claude.use('downloads') : null;
      if (dl) { await dl.save({ filename: 'output.obf.js', data: out }); toast('Baixado: output.obf.js'); return; }
    } catch (e) { toast('Download cancelado.', true); return; }
    // Standalone/repo path: direct blob download.
    var blob = new Blob([out], { type: 'text/javascript' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = 'output.obf.js';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast('Baixado: output.obf.js');
  }

  // wiring
  document.querySelectorAll('.preset').forEach(function (b) {
    b.addEventListener('click', function () { applyPreset(b.getAttribute('data-preset')); });
  });
  TOGGLES.forEach(function (k) { $(k).addEventListener('change', clearPresetHighlight); });
  $('domainLock').addEventListener('input', clearPresetHighlight);

  $('btn-run').addEventListener('click', run);
  $('btn-copy').addEventListener('click', copy);
  $('btn-download').addEventListener('click', download);
  $('btn-sample').addEventListener('click', function () { $('input').value = SAMPLE; $('st-in').textContent = fmtBytes(SAMPLE.length); });
  $('btn-clear').addEventListener('click', function () {
    $('input').value = ''; $('output').value = '';
    $('btn-copy').disabled = true; $('btn-download').disabled = true;
    ['st-in', 'st-out', 'st-str'].forEach(function (i) { $(i).textContent = '0'; });
    $('st-ratio').textContent = '—';
  });

  // Ctrl/Cmd+Enter to obfuscate
  $('input').addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); run(); }
  });

  // start with the sample loaded
  $('input').value = SAMPLE;
  $('st-in').textContent = fmtBytes(SAMPLE.length);
})();
