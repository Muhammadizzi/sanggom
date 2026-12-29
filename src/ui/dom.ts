type Child = Node | string | number | false | null | undefined;
type Props = Record<string, string | number | boolean | null | undefined>;

/** Membuat elemen HTML. Teks selalu masuk sebagai teks biasa, jadi nama pemain tidak bisa menyisipkan HTML. */
export function el(tag: string, props: Props = {}, ...children: (Child | Child[])[]): HTMLElement {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (value === false || value === null || value === undefined) continue;
    node.setAttribute(name, value === true ? "" : String(value));
  }
  for (const child of children.flat()) {
    if (child === false || child === null || child === undefined) continue;
    node.append(typeof child === "number" ? String(child) : child);
  }
  return node;
}

export function icon(path: string, className: string): SVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("class", className);
  svg.setAttribute("aria-hidden", "true");
  const shape = document.createElementNS(ns, "path");
  shape.setAttribute("d", path);
  svg.append(shape);
  return svg;
}

const keyOf = (node: Node) => (node instanceof Element ? node.getAttribute("data-key") : null);

/**
 * Menyamakan `from` dengan `to` tanpa membuang elemen yang tidak berubah.
 * Akibatnya tombol yang sedang ditekan tidak hilang, dan animasi hanya jalan untuk kartu yang baru muncul.
 */
export function morph(from: Element, to: Element): void {
  // data-live: gayanya diatur langsung oleh kode (hitungan waktu, cahaya), jadi jangan disentuh.
  const live = from.hasAttribute("data-live") && to.hasAttribute("data-live");
  for (const { name } of [...from.attributes]) {
    if (!to.hasAttribute(name) && !(live && name === "style")) from.removeAttribute(name);
  }
  for (const { name, value } of [...to.attributes]) {
    if (from.getAttribute(name) !== value) from.setAttribute(name, value);
  }

  const keyed = new Map<string, Node>();
  const loose: Node[] = [];
  for (const node of from.childNodes) {
    const key = keyOf(node);
    if (key) keyed.set(key, node);
    else loose.push(node);
  }

  const result = [...to.childNodes].map((want) => {
    const key = keyOf(want);
    const have = key ? keyed.get(key) : loose.shift();
    if (!have || have.nodeName !== want.nodeName) return want;
    if (have instanceof Element) morph(have, want as Element);
    else if (have.nodeValue !== want.nodeValue) have.nodeValue = want.nodeValue;
    return have;
  });

  const keep = new Set<Node>(result);
  for (const node of [...from.childNodes]) if (!keep.has(node)) node.remove();
  result.forEach((node, i) => {
    if (from.childNodes[i] !== node) from.insertBefore(node, from.childNodes[i] ?? null);
  });
}

/** Gambar SVG dari teks tetap di kode. Jangan pernah isi dengan data dari pemain. */
export function svg(markup: string): SVGElement {
  const template = document.createElement("template");
  template.innerHTML = markup;
  return template.content.firstElementChild as SVGElement;
}
