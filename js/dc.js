/*
 * dc.js: a small renderer for the page templates.
 *
 * Each screen is an HTML <template> that uses:
 *   {{ path }}                     text or attribute value from renderVals()
 *   <sc-if value="{{ x }}">        show the content only when x is true
 *   <sc-for list="{{ xs }}" as="x"> repeat the content for each item
 *   onClick / onChange / onScroll / onSubmit="{{ fn }}"   event handlers
 *   ref="{{ fn }}"                 fn(element) after each render
 * A page class extends DCLogic, keeps this.state and returns values from
 * renderVals(). setState() renders again and patches the live DOM in place,
 * so focus, scroll position and CSS transitions are kept.
 */
(function () {
  'use strict';

  class DCLogic {
    constructor(props) { this.props = props || {}; this.state = {}; }
    setState(patch) {
      Object.assign(this.state, typeof patch === 'function' ? patch(this.state) : patch);
      if (this._render) this._render();
    }
  }

  const EXPR = /\{\{\s*([^}]+?)\s*\}\}/g;
  const ONLY = /^\s*\{\{\s*([^}]+?)\s*\}\}\s*$/;

  function lookup(path, scope) {
    path = path.trim();
    if (path === 'true') return true;
    if (path === 'false') return false;
    if (/^-?\d+(\.\d+)?$/.test(path)) return Number(path);
    let v = scope;
    for (const k of path.split('.')) { if (v == null) return undefined; v = v[k]; }
    return v;
  }
  function raw(str, scope) { const m = str.match(ONLY); return m ? lookup(m[1], scope) : str; }
  function text(str, scope) {
    return str.replace(EXPR, (_, p) => { const v = lookup(p, scope); return v == null ? '' : String(v); });
  }

  // Event attribute names arrive lower-cased from the HTML parser.
  function eventName(attr, el) {
    const n = attr.slice(2);
    if (n === 'change' && (el.localName === 'input' || el.localName === 'textarea')) return 'input';
    return n;
  }

  function build(src, scope, out) {
    for (const node of src.childNodes) {
      if (node.nodeType === 3) {
        out.appendChild(document.createTextNode(node.nodeValue.includes('{{') ? text(node.nodeValue, scope) : node.nodeValue));
        continue;
      }
      if (node.nodeType !== 1) continue;
      const tag = node.localName;
      if (tag === 'sc-if') {
        if (raw(node.getAttribute('value') || '', scope)) build(node, scope, out);
        continue;
      }
      if (tag === 'sc-for') {
        const list = raw(node.getAttribute('list') || '', scope) || [];
        const as = node.getAttribute('as') || 'item';
        list.forEach((item, i) => build(node, Object.assign(Object.create(scope), { [as]: item, $index: i }), out));
        continue;
      }
      const el = document.importNode(node, false);
      for (const a of [...node.attributes]) {
        const n = a.name;
        if (n.startsWith('hint-')) { el.removeAttribute(n); continue; }
        if (n.startsWith('on') && a.value.includes('{{')) {
          el.removeAttribute(n);
          const fn = raw(a.value, scope);
          if (typeof fn === 'function') (el.__h || (el.__h = {}))[eventName(n, el)] = fn;
          continue;
        }
        if (n === 'ref') { el.removeAttribute(n); const fn = raw(a.value, scope); if (typeof fn === 'function') el.__ref = fn; continue; }
        if (a.value.includes('{{')) {
          const v = raw(a.value, scope);
          if (v === false || v == null) el.removeAttribute(n);
          else el.setAttribute(n, typeof v === 'string' && ONLY.test(a.value) ? v : text(a.value, scope));
          if ((n === 'value') && (tag === 'input' || tag === 'textarea')) el.__value = v == null ? '' : String(v);
        }
      }
      build(tag === 'template' ? node.content : node, scope, el);
      out.appendChild(el);
    }
    return out;
  }

  function bind(el) {
    if (!el.__h) return;
    el.__bound = el.__bound || {};
    for (const type of Object.keys(el.__h)) {
      if (el.__bound[type]) continue;
      el.__bound[type] = true;
      el.addEventListener(type, (e) => { const f = el.__h && el.__h[type]; if (f) f(e); });
    }
  }
  function activate(root) {
    if (root.nodeType !== 1) return;
    bind(root);
    if (root.__value != null && 'value' in root) root.value = root.__value;
    for (const c of root.querySelectorAll('*')) { bind(c); if (c.__value != null && 'value' in c) c.value = c.__value; }
  }

  function same(a, b) {
    return a.nodeType === b.nodeType && (a.nodeType !== 1 || a.localName === b.localName);
  }
  function morphNode(live, next) {
    if (live.nodeType === 3) { if (live.nodeValue !== next.nodeValue) live.nodeValue = next.nodeValue; return; }
    // data-fx-* attributes belong to app.js effects, so a render keeps them.
    for (const a of [...live.attributes]) if (!next.hasAttribute(a.name) && !a.name.startsWith('data-fx')) live.removeAttribute(a.name);
    for (const a of [...next.attributes]) if (live.getAttribute(a.name) !== a.value) live.setAttribute(a.name, a.value);
    live.__h = next.__h; live.__ref = next.__ref;
    bind(live);
    if (next.__value != null && live.value !== next.__value && document.activeElement !== live && live.getRootNode().activeElement !== live) live.value = next.__value;
    if (live.localName === 'textarea' || live.localName === 'style') return;
    morphChildren(live, next);
  }
  function morphChildren(live, next) {
    const a = [...live.childNodes], b = [...next.childNodes];
    b.forEach((n, i) => {
      const cur = a[i];
      if (!cur) { live.appendChild(n); activate(n); }
      else if (same(cur, n)) morphNode(cur, n);
      else { live.replaceChild(n, cur); activate(n); }
    });
    for (let i = b.length; i < a.length; i++) live.removeChild(a[i]);
  }

  function runRefs(root) {
    if (root.__ref) root.__ref(root);
    for (const el of root.querySelectorAll('*')) if (el.__ref) el.__ref(el);
  }

  /** Render a page class from a template into a container element. */
  function mount(container, template, PageClass, props) {
    const page = new PageClass(props || {});
    page._render = () => {
      const frag = build(template.content || template, page.renderVals(), document.createDocumentFragment());
      morphChildren(container, frag);
      runRefs(container);
    };
    page._render();
    if (page.componentDidMount) page.componentDidMount();
    return page;
  }

  window.DCLogic = DCLogic;
  window.DC = { mount };
})();
