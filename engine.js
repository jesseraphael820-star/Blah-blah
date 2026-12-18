/*
 * CipherForge — client-side JavaScript obfuscation engine
 * Pure JS, no dependencies. Runs in the browser and in Node (>=16, for tests).
 *
 * Pipeline (every stage is correctness-preserving on valid ES input):
 *   lex -> string extraction+RC4 -> number->hex -> member->bracket
 *       -> rotating encrypted string array -> self-defending wrap
 *       -> debug/console/domain guards -> dead-code -> compact emit
 *
 * Exposed: JSObf.obfuscate(sourceCode, options) -> { code, stats }
 */
(function (root) {
  'use strict';

  /* ------------------------------------------------------------------ *
   * 1. RC4 (shared by obfuscate-time encode and the embedded decoder)  *
   * ------------------------------------------------------------------ */
  function rc4(str, key) {
    var s = [], j = 0, x, res = '', i;
    for (i = 0; i < 256; i++) { s[i] = i; }
    for (i = 0; i < 256; i++) {
      j = (j + s[i] + key.charCodeAt(i % key.length)) % 256;
      x = s[i]; s[i] = s[j]; s[j] = x;
    }
    i = 0; j = 0;
    for (var y = 0; y < str.length; y++) {
      i = (i + 1) % 256;
      j = (j + s[i]) % 256;
      x = s[i]; s[i] = s[j]; s[j] = x;
      res += String.fromCharCode(str.charCodeAt(y) ^ s[(s[i] + s[j]) % 256]);
    }
    return res;
  }

  var _b64 = (function () {
    if (typeof btoa === 'function' && typeof atob === 'function') {
      return { enc: function (s) { return btoa(s); }, dec: function (s) { return atob(s); } };
    }
    // Node fallback
    return {
      enc: function (s) { return Buffer.from(s, 'binary').toString('base64'); },
      dec: function (s) { return Buffer.from(s, 'base64').toString('binary'); }
    };
  })();

  function encodeString(plain, key) {
    // plain -> utf8 binary string -> rc4 -> base64
    var bin = unescape(encodeURIComponent(plain));
    return _b64.enc(rc4(bin, key));
  }

  // numeric hash used by the self-restoring rotation integrity check
  function strHash(s) {
    var r = 0;
    for (var i = 0; i < s.length; i++) { r = (r * 31 + s.charCodeAt(i)) | 0; }
    return r;
  }

  /* ------------------------------------------------------------------ *
   * 2. Lexer                                                           *
   * ------------------------------------------------------------------ */
  var KEYWORDS_BEFORE_REGEX = {
    'return': 1, 'typeof': 1, 'instanceof': 1, 'in': 1, 'of': 1, 'new': 1,
    'delete': 1, 'void': 1, 'do': 1, 'else': 1, 'case': 1, 'yield': 1,
    'await': 1, 'throw': 1
  };

  var MULTI_OPS = [
    '>>>=', '===', '!==', '**=', '>>>', '<<=', '>>=', '&&=', '||=', '??=', '...',
    '==', '!=', '<=', '>=', '&&', '||', '??', '?.', '+=', '-=', '*=', '/=',
    '%=', '&=', '|=', '^=', '**', '++', '--', '<<', '>>', '=>'
  ];

  var ID_START = /[A-Za-z_$]/;
  var ID_PART = /[A-Za-z0-9_$]/;
  var NUM_RE = /^(0[xX][0-9a-fA-F]+|0[bB][01]+|0[oO][0-7]+|(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?)n?/;

  function scanString(s, i) {
    var q = s[i]; i++;
    while (i < s.length) {
      var c = s[i];
      if (c === '\\') { i += 2; continue; }
      if (c === q) { return i + 1; }
      if (c === '\n') { return i + 1; } // tolerate unterminated
      i++;
    }
    return i;
  }

  function scanTemplate(s, i) {
    i++; // skip opening `
    while (i < s.length) {
      var c = s[i];
      if (c === '\\') { i += 2; continue; }
      if (c === '`') { return i + 1; }
      if (c === '$' && s[i + 1] === '{') {
        i += 2; var depth = 1;
        while (i < s.length && depth > 0) {
          var d = s[i];
          if (d === '\\') { i += 2; continue; }
          if (d === '{') { depth++; i++; continue; }
          if (d === '}') { depth--; i++; continue; }
          if (d === "'" || d === '"') { i = scanString(s, i); continue; }
          if (d === '`') { i = scanTemplate(s, i); continue; }
          if (d === '/' && s[i + 1] === '/') { while (i < s.length && s[i] !== '\n') i++; continue; }
          if (d === '/' && s[i + 1] === '*') { i += 2; while (i < s.length && !(s[i] === '*' && s[i + 1] === '/')) i++; i += 2; continue; }
          i++;
        }
        continue;
      }
      i++;
    }
    return i;
  }

  function lex(src) {
    var toks = [];
    var i = 0, n = src.length;
    var prevSig = null; // last significant token (for regex/divide disambiguation)

    function regexAllowed() {
      if (!prevSig) return true;
      var t = prevSig.t, v = prevSig.v;
      if (t === 'num' || t === 'str' || t === 'regex' || t === 'tmpl') return false;
      if (t === 'name') return !!KEYWORDS_BEFORE_REGEX[v];
      if (t === 'punct') return !(v === ')' || v === ']' || v === '}');
      return true;
    }

    while (i < n) {
      var c = src[i];

      // whitespace
      if (c === ' ' || c === '\t' || c === '\r' || c === '\n' || c === '\f' || c === '\v' || c === '\u00a0') {
        var ws = i; while (i < n && /\s/.test(src[i])) i++;
        toks.push({ t: 'ws', v: src.slice(ws, i) });
        continue;
      }

      // comments
      if (c === '/' && src[i + 1] === '/') {
        var a = i; while (i < n && src[i] !== '\n') i++;
        toks.push({ t: 'comment', v: src.slice(a, i) });
        continue;
      }
      if (c === '/' && src[i + 1] === '*') {
        var a2 = i; i += 2; while (i < n && !(src[i] === '*' && src[i + 1] === '/')) i++;
        i += 2; toks.push({ t: 'comment', v: src.slice(a2, i) });
        continue;
      }

      // strings
      if (c === "'" || c === '"') {
        var se = scanString(src, i);
        var tk = { t: 'str', v: src.slice(i, se) };
        toks.push(tk); prevSig = tk; i = se; continue;
      }

      // template literals (kept opaque)
      if (c === '`') {
        var te = scanTemplate(src, i);
        var tt = { t: 'tmpl', v: src.slice(i, te) };
        toks.push(tt); prevSig = tt; i = te; continue;
      }

      // regex literal
      if (c === '/' && regexAllowed()) {
        var r = i + 1, inClass = false, ok = false;
        while (r < n) {
          var rc = src[r];
          if (rc === '\\') { r += 2; continue; }
          if (rc === '[') inClass = true;
          else if (rc === ']') inClass = false;
          else if (rc === '/' && !inClass) { ok = true; break; }
          else if (rc === '\n') { break; }
          r++;
        }
        if (ok) {
          r++; while (r < n && ID_PART.test(src[r])) r++; // flags
          var rt = { t: 'regex', v: src.slice(i, r) };
          toks.push(rt); prevSig = rt; i = r; continue;
        }
        // fall through: treat as operator
      }

      // numbers
      if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1] || ''))) {
        var m = NUM_RE.exec(src.slice(i));
        if (m) {
          var nt = { t: 'num', v: m[0] };
          toks.push(nt); prevSig = nt; i += m[0].length; continue;
        }
      }

      // identifiers / keywords
      if (ID_START.test(c)) {
        var ns = i; i++; while (i < n && ID_PART.test(src[i])) i++;
        var it = { t: 'name', v: src.slice(ns, i) };
        toks.push(it); prevSig = it; continue;
      }

      // multi-char operators
      var matched = null;
      for (var k = 0; k < MULTI_OPS.length; k++) {
        var op = MULTI_OPS[k];
        if (src.substr(i, op.length) === op) { matched = op; break; }
      }
      if (matched) {
        var ot = { t: 'punct', v: matched };
        toks.push(ot); prevSig = ot; i += matched.length; continue;
      }

      // single char punctuation
      var pt = { t: 'punct', v: c };
      toks.push(pt); prevSig = pt; i++;
    }
    return toks;
  }

  /* ------------------------------------------------------------------ *
   * 3. String-literal value decoder (obfuscate-time)                   *
   * ------------------------------------------------------------------ */
  function parseStr(lit) {
    try {
      var body = lit.slice(1, -1), out = '';
      for (var i = 0; i < body.length; i++) {
        var c = body[i];
        if (c !== '\\') { out += c; continue; }
        var nx = body[++i];
        switch (nx) {
          case 'n': out += '\n'; break;
          case 't': out += '\t'; break;
          case 'r': out += '\r'; break;
          case 'b': out += '\b'; break;
          case 'f': out += '\f'; break;
          case 'v': out += '\v'; break;
          case '0': out += '\0'; break;
          case 'x': out += String.fromCharCode(parseInt(body.substr(i + 1, 2), 16)); i += 2; break;
          case 'u':
            if (body[i + 1] === '{') {
              var e = body.indexOf('}', i);
              out += String.fromCodePoint(parseInt(body.slice(i + 2, e), 16)); i = e;
            } else {
              out += String.fromCharCode(parseInt(body.substr(i + 1, 4), 16)); i += 4;
            }
            break;
          case '\n': break;
          case '\r': if (body[i + 1] === '\n') i++; break;
          default: out += nx;
        }
      }
      return out;
    } catch (e) { return null; }
  }

  /* ------------------------------------------------------------------ *
   * 4. Emission helpers                                                *
   * ------------------------------------------------------------------ */
  var OP_CHARS = /[+\-*/%=<>!&|^~?]/;
  function isWord(ch) { return /[A-Za-z0-9_$]/.test(ch); }

  function needsSpace(aLast, bFirst) {
    if (!aLast || !bFirst) return false;
    if (isWord(aLast) && isWord(bFirst)) return true;
    if (OP_CHARS.test(aLast) && OP_CHARS.test(bFirst)) return true;
    return false;
  }

  /* ------------------------------------------------------------------ *
   * 5. Name generator                                                  *
   * ------------------------------------------------------------------ */
  function makeNamer(used) {
    return function () {
      var nm;
      do {
        nm = '_0x' + Math.floor(Math.random() * 0xfffff).toString(16);
        while (nm.length < 7) nm += Math.floor(Math.random() * 16).toString(16);
      } while (used[nm]);
      used[nm] = 1;
      return nm;
    };
  }

  /* ------------------------------------------------------------------ *
   * 6. Main                                                            *
   * ------------------------------------------------------------------ */
  function obfuscate(src, opts) {
    opts = opts || {};
    var o = {
      strings: opts.strings !== false,
      numbers: opts.numbers !== false,
      members: opts.members !== false,
      rotate: opts.rotate !== false,
      selfDefend: opts.selfDefend !== false,
      debugProtect: !!opts.debugProtect,
      consoleDisable: !!opts.consoleDisable,
      deadCode: opts.deadCode !== false,
      domainLock: (opts.domainLock || '').trim()
    };

    var toks = lex(src);

    // collect used identifiers to avoid collisions
    var used = {};
    for (var t = 0; t < toks.length; t++) {
      if (toks[t].t === 'name') used[toks[t].v] = 1;
      var mm = toks[t].v.match(/_0x[0-9a-f]+/gi);
      if (mm) for (var q = 0; q < mm.length; q++) used[mm[q]] = 1;
    }
    var namer = makeNamer(used);

    var A = namer(), K = namer(), R = namer(), F = namer(), H = namer();
    var SDC = namer(), SD = namer();
    var key = '';
    for (var g = 0; g < 16; g++) key += String.fromCharCode(33 + Math.floor(Math.random() * 90));

    // significant-token index helpers
    function nextSig(k) { for (var x = k + 1; x < toks.length; x++) { if (toks[x].t !== 'ws' && toks[x].t !== 'comment') return x; } return -1; }
    function prevSigIdx(k) { for (var x = k - 1; x >= 0; x--) { if (toks[x].t !== 'ws' && toks[x].t !== 'comment') return x; } return -1; }

    // string interning (canonical order)
    var values = [], indexOfVal = {};
    function intern(v) {
      if (Object.prototype.hasOwnProperty.call(indexOfVal, v)) return indexOfVal[v];
      var id = values.length; values.push(v); indexOfVal[v] = id; return id;
    }

    var stats = { strings: 0, numbers: 0, members: 0 };

    // ---- transform pass: assign .out to each token ----
    for (var i = 0; i < toks.length; i++) {
      var tk = toks[i];

      if (tk.t === 'str' && o.strings) {
        var val = parseStr(tk.v);
        if (val !== null) {
          var idx = intern(val);
          tk.out = F + '(0x' + idx.toString(16) + ')';
          stats.strings++;
          continue;
        }
      }

      if (tk.t === 'num' && o.numbers && /^\d+$/.test(tk.v)) {
        var num = parseInt(tk.v, 10);
        if (num <= Number.MAX_SAFE_INTEGER) {
          tk.out = '0x' + num.toString(16);
          stats.numbers++;
          continue;
        }
      }

      if (tk.t === 'punct' && tk.v === '.' && o.members && o.strings) {
        var pi = prevSigIdx(i), ni = nextSig(i);
        if (pi >= 0 && ni >= 0) {
          var pv = toks[pi], nv = toks[ni];
          var prevOkay = !(pv.t === 'punct' && (pv.v === '.' || pv.v === '?.' || pv.v === '...')) && pv.t !== 'num';
          if (prevOkay && nv.t === 'name') {
            var pidx = intern(nv.v);
            tk.out = '[' + F + '(0x' + pidx.toString(16) + ')]';
            nv.out = ''; // consumed into bracket
            stats.members++;
            continue;
          }
        }
      }
    }

    // ---- emit transformed user code (compact) ----
    var body = '';
    var lastChar = '';
    for (var e = 0; e < toks.length; e++) {
      var tok = toks[e];
      if (tok.t === 'ws' || tok.t === 'comment') continue;
      var piece = (tok.out !== undefined) ? tok.out : tok.v;
      if (piece === '') continue;
      var first = piece[0];
      if (needsSpace(lastChar, first)) body += ' ';
      body += piece;
      lastChar = piece[piece.length - 1];
    }

    /* ---------------- build runtime header ---------------- */
    var L = values.length;
    var header = '';

    if (L > 0) {
      // encode + canonical array
      var canonical = [];
      for (var v2 = 0; v2 < L; v2++) canonical.push(encodeString(values[v2], key));

      // rotate for emission ONLY when the self-restoring loop will realign it
      var Rrot = (o.rotate && L >= 2) ? (1 + Math.floor(Math.random() * (L - 1))) : 0;
      var emitted = [];
      for (var r2 = 0; r2 < L; r2++) emitted.push(canonical[(r2 + Rrot) % L]);

      var arrLit = '[' + emitted.map(function (s) { return "'" + s + "'"; }).join(',') + ']';

      header += 'var ' + A + '=' + arrLit + ';';
      header += "var " + K + "='" + key.replace(/[\\']/g, '\\$&') + "';";
      header += 'function ' + R + '(s,k){var a=[],j=0,x,o="",i;for(i=0;i<256;i++){a[i]=i;}'
        + 'for(i=0;i<256;i++){j=(j+a[i]+k.charCodeAt(i%k.length))%256;x=a[i];a[i]=a[j];a[j]=x;}'
        + 'i=0;j=0;for(var y=0;y<s.length;y++){i=(i+1)%256;j=(j+a[i])%256;x=a[i];a[i]=a[j];a[j]=x;'
        + 'o+=String.fromCharCode(s.charCodeAt(y)^a[(a[i]+a[j])%256]);}return o;}';
      header += 'function ' + F + '(i){return decodeURIComponent(escape(' + R + '(atob(' + A + '[i]),' + K + ')));}';
      header += 'function ' + H + '(s){var r=0;for(var i=0;i<s.length;i++){r=(r*31+s.charCodeAt(i))|0;}return r;}';

      if (o.rotate && L >= 2) {
        var ia = 0, ib = L - 1;
        var ta = strHash(values[ia]), tb = strHash(values[ib]);
        header += '(function(arr,ta,tb,ia,ib){var lim=arr.length*4;while(lim-->0){try{'
          + 'if(' + H + '(' + F + '(ia))===ta&&' + H + '(' + F + '(ib))===tb){break;}'
          + '}catch(e){}arr.push(arr.shift());}})(' + A + ',' + ta + ',' + tb + ',0x' + ia.toString(16) + ',0x' + ib.toString(16) + ');';
      }

      if (o.selfDefend) {
        header += 'var ' + SDC + '=function(){var f=true;return function(c,fn){var w=f?function(){'
          + 'if(fn){var r=fn.apply(c,arguments);fn=null;return r;}}:function(){};f=false;return w;};}();';
        header += 'var ' + SD + '=' + SDC + '(this,function(){return ' + SD + '.toString().search'
          + "('(((.+)+)+)+$').toString().constructor(" + SD + ").search('(((.+)+)+)+$');});" + SD + '();';
      }
    }

    if (o.debugProtect) {
      header += '(function(){function d(){try{(function(){}).constructor("debugger").call("a");}catch(e){}'
        + 'setTimeout(d,4000);}try{d();}catch(e){}})();';
    }

    if (o.consoleDisable) {
      header += '(function(){try{var n=function(){};var m=["log","warn","info","error","debug","table","trace","dir","group","groupEnd"];'
        + 'for(var i=0;i<m.length;i++){if(typeof console!=="undefined"&&console[m[i]]){console[m[i]]=n;}}}catch(e){}})();';
    }

    if (o.domainLock) {
      var domains = o.domainLock.split(/[\s,]+/).filter(Boolean)
        .map(function (d) { return d.replace(/[\\']/g, '\\$&'); });
      var domLit = '[' + domains.map(function (d) { return "'" + d + "'"; }).join(',') + ']';
      header += '(function(){try{var al=' + domLit + ';var h=(typeof location!=="undefined"&&location.hostname)||"";'
        + 'var ok=false;for(var i=0;i<al.length;i++){if(h===al[i]||h.slice(-(al[i].length+1))==="."+al[i]){ok=true;break;}}'
        + 'if(!ok){if(typeof location!=="undefined"){location.href="about:blank";}throw new Error("domain");}}catch(e){throw e;}})();';
    }

    if (o.deadCode && L > 0) {
      var dn1 = namer(), dn2 = namer();
      header += 'function ' + dn1 + '(){return ' + F + '(0x0)+' + (Math.floor(Math.random() * 999)) + ';}';
      header += 'if(![]){var ' + dn2 + '=' + dn1 + '();' + dn2 + '=' + dn2 + '.length;}';
    }

    var out = header ? (header + '\n' + body) : body;

    return {
      code: out,
      stats: {
        inputBytes: src.length,
        outputBytes: out.length,
        stringsEncrypted: stats.strings,
        numbersTransformed: stats.numbers,
        membersConverted: stats.members,
        arraySize: L
      }
    };
  }

  var api = { obfuscate: obfuscate, _lex: lex };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.JSObf = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
