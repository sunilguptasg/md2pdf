// Invoked by md-to-pdf.sh. Use Mermaid CLI's own API and Puppeteer installation.
import { execFileSync } from 'node:child_process';
import { linkSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, extname, join, relative, resolve } from 'node:path';

const [, , cli, chrome, input, output, splitArg] = process.argv;
const automatic = splitArg === 'auto';
const split = automatic ? 0 : Number(splitArg);
const require = createRequire(realpathSync(cli));
const css = readFileSync(new URL('./md-to-pdf.css', import.meta.url), 'base64');

function convertMarkdown() {
  const html = execFileSync('pandoc', [
    '--sandbox', '--quiet', '--from=gfm-raw_html', '--to=html5', '--standalone',
    '--toc', '--toc-depth=3', '--metadata=pagetitle:Document', '--highlight-style=pygments',
    '--css=data:text/css;base64,' + css,
  ], { input: readFileSync(input), stdio: 'pipe', encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  // No active HTML, remote resources or implicit file reads from the document.
  return html.replace('<head>', '<head><meta http-equiv="Content-Security-Policy" ' +
    'content="default-src \'none\'; img-src data:; style-src data: \'unsafe-inline\'">');
}

function localImage(src) {
  if (/^data:image\/(png|jpeg|gif|webp|svg\+xml);base64,/i.test(src)) return src;
  if (!src || /^(?:[a-z][\w+.-]*:|\/)/i.test(src)) throw new Error();
  const root = realpathSync(dirname(input));
  const path = realpathSync(resolve(root, decodeURIComponent(src)));
  const type = { '.svg': 'svg+xml', '.jpg': 'jpeg', '.jpeg': 'jpeg', '.png': 'png',
    '.webp': 'webp', '.gif': 'gif' }[extname(path).toLowerCase()];
  if (!type || relative(root, path).startsWith('..')) throw new Error();
  return 'data:image/' + type + ';base64,' + readFileSync(path, 'base64');
}

const diagramSelector = 'pre.mermaid, pre:has(> code.mermaid)';

// Keep the source heading, with the linked contents immediately below it.
function prepareDocument(selector) {
  const title = document.querySelector('h1');
  const toc = document.querySelector('nav#TOC');
  if (title) document.title = title.textContent;
  if (toc && title && toc.nextElementSibling === title) {
    title.after(toc);
    toc.querySelector('a')?.remove();
  }
  if (toc && !toc.querySelector('a')) toc.remove();
  for (const a of document.querySelectorAll('a[href]')) {
    if (!/^(#|https?:|mailto:)/i.test(a.getAttribute('href'))) a.removeAttribute('href');
  }
  return Array.from(document.querySelectorAll(selector), block => block.textContent);
}

async function insertDiagram(selector, data, index, selected) {
  const block = document.querySelector(selector);
  const svg = new DOMParser().parseFromString(data, 'image/svg+xml').documentElement;
  const { width, height } = svg.viewBox.baseVal;
  if (!(width > 0 && height > 0)) throw new Error();
  // Mermaid draws flowchart group titles behind the arrows. Raise those titles
  // over the paths with a matching background, only for shared coordinates.
  for (const cluster of svg.querySelectorAll('.clusters:not([transform]) > .cluster:not([transform])')) {
    const edges = cluster.parentElement.nextElementSibling;
    const label = cluster.querySelector(':scope > .cluster-label');
    const box = label?.querySelector('foreignObject');
    const background = cluster.querySelector(':scope > rect')?.cloneNode(false);
    if (!edges?.classList.contains('edgePaths') || !background || !box) continue;
    const layer = cluster.cloneNode(false);
    layer.removeAttribute('id');
    background.setAttribute('x', '0');
    background.setAttribute('y', '0');
    background.setAttribute('width', box.getAttribute('width'));
    background.setAttribute('height', box.getAttribute('height'));
    background.style.setProperty('stroke', 'none', 'important');
    background.style.opacity = '0.94';
    label.prepend(background);
    layer.append(label);
    edges.after(layer);
  }
  const figure = document.createElement('figure');
  figure.dataset.mermaid = index;
  const wide = width > 680 && width / height > 1.25;
  const image = new Image();
  image.alt = svg.querySelector('title')?.textContent || 'Diagram ' + index;
  image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg));
  await image.decode();
  // Give Chrome an explicit aspect ratio even for Mermaid's width="100%" SVGs.
  const scale = Math.min(1, (wide ? 263 : 176) * 96 / 25.4 / width,
    (wide ? 164 : 251) * 96 / 25.4 / height);
  if (wide || height * scale > 780 || selected) {
    figure.className = wide ? 'wide' : 'tall';
    const heading = Array.from(document.querySelectorAll('h1,h2,h3,h4,h5,h6'))
      .filter(h => h.compareDocumentPosition(block) & Node.DOCUMENT_POSITION_FOLLOWING).pop();
    const caption = document.createElement('figcaption');
    caption.textContent = 'Figure ' + index;
    const title = svg.querySelector('title')?.textContent || heading?.textContent;
    if (title) caption.append(' · ' + title);
    figure.append(caption);
  }
  image.style.width = width * scale + 'px';
  image.style.height = height * scale + 'px';
  figure.append(image);
  block.replaceWith(figure);
  return { wide, scale };
}

// Runs in Chrome. Measure the rendered diagram at 1:1 in an isolated style
// context. The overview stays intact and each detail uses the same SVG artwork.
async function splitFlowchart(index, overviewScale, automatic) {
  const overview = document.querySelector('figure[data-mermaid="' + index + '"]');
  const source = decodeURIComponent(overview.querySelector('img').src.split(',')[1]);
  const svg = new DOMParser().parseFromString(source, 'image/svg+xml').documentElement;
  const { x, y, width, height } = svg.viewBox.baseVal;
  const host = document.createElement('div');
  host.style.cssText = 'position:absolute; visibility:hidden; left:0; top:0;';
  document.body.append(host);
  Object.assign(svg.style, { width: width + 'px', height: height + 'px', maxWidth: 'none' });
  host.attachShadow({ mode: 'closed' }).append(svg);
  const origin = svg.getBoundingClientRect();
  function measure(selector) {
    return Array.from(svg.querySelectorAll(selector), element => {
      const r = element.getBoundingClientRect();
      return { element, left: r.left - origin.left + x, right: r.right - origin.left + x,
        top: r.top - origin.top + y, bottom: r.bottom - origin.top + y };
    });
  }

  // Measure actual text runs, including HTML labels and SVG tspans. The
  // smallest label, scaled to the printed overview, determines readability.
  let pointSize = Infinity;
  for (const el of svg.querySelectorAll('text, tspan, foreignObject *')) {
    if (!Array.from(el.childNodes).some(n => n.nodeType === Node.TEXT_NODE && n.textContent.trim())) continue;
    if (!el.getBoundingClientRect().height) continue;
    const size = parseFloat(getComputedStyle(el).fontSize);
    const matrix = (el.closest('foreignObject') || el).getScreenCTM();
    const factor = Math.hypot(matrix.c, matrix.d);
    // Chrome rounds the measurement viewport to fractional CSS pixels.
    const scale = Math.abs(factor - 1) < 0.0001 ? 1 : factor;
    if (size > 0 && scale > 0) pointSize = Math.min(pointSize, size * scale * 72 / 96);
  }
  const threshold = 9;
  const printed = pointSize * overviewScale;
  if (!Number.isFinite(printed) || !printed) {
    host.remove();
    return { error: 'cannot measure label sizes' };
  }
  if (automatic && printed >= threshold) {
    host.remove();
    return { printed, count: 0 };
  }
  if (!svg.querySelector('.node') || !svg.querySelector('path.flowchart-link')) {
    host.remove();
    return { printed, error: 'only Mermaid flowcharts can be split' };
  }

  const pxPerMM = 96 / 25.4;
  const maxHeight = 174 * pxPerMM;
  const maxWidth = 281 * pxPerMM;
  const groups = measure('.clusters > .cluster');
  const boxes = measure('.node, .cluster-label, .edgeLabel, foreignObject, text')
    .filter(b => b.bottom > b.top);
  const edges = measure('path.flowchart-link');
  const titles = measure('.cluster-label').sort((a, b) => a.top - b.top);
  for (const title of titles) {
    title.group = groups.find(g => g.top <= title.top && g.bottom >= title.bottom &&
      g.left <= title.left && g.right >= title.right);
  }
  // Only auto mode may paginate inside a group too tall for a full page.
  // Protect the title through the first node so it cannot be stranded.
  for (const group of groups) {
    if (automatic && (group.bottom - group.top) * threshold / pointSize > maxHeight) {
      const nodes = boxes.filter(b => b.element.matches('.node') && b.top >= group.top &&
        b.bottom <= group.bottom && b.left >= group.left && b.right <= group.right);
      if (nodes.length) {
        boxes.push({ ...group, bottom: Math.min(...nodes.map(n => n.bottom)) });
        continue;
      }
    }
    boxes.push(group);
  }
  boxes.sort((a, b) => a.top - b.top);

  const cuts = [y];
  let bottom = y;
  for (const box of boxes) {
    if (box.top - bottom >= 8 && bottom > y) cuts.push((bottom + box.top) / 2);
    bottom = Math.max(bottom, box.bottom);
  }
  cuts.push(y + height);

  // Find the fewest pages that fit at 9 pt or better. Prefer balanced pages
  // when multiple partitions work. Leave space for the heading and both keys.
  const best = [{ count: 0, cost: 0 }];
  for (let end = 1; end < cuts.length; end++) {
    for (let start = end - 1; start >= 0; start--) {
      const top = cuts[start];
      const bottom = cuts[end];
      const h = bottom - top;
      if (h * threshold / pointSize > maxHeight) break;
      if (!best[start]) continue;
      const within = b => b.top < bottom && b.bottom > top;
      const contents = boxes.filter(within);
      if (!contents.some(b => b.element.matches('.node'))) continue;
      const bounds = contents.concat(edges.filter(within), groups.filter(within));
      const left = Math.max(x, Math.min(...bounds.map(b => b.left)) - 8);
      const right = Math.min(x + width, Math.max(...bounds.map(b => b.right)) + 8);
      const scale = Math.min(10 / pointSize, maxWidth / (right - left), maxHeight / h);
      if (scale * pointSize < threshold) continue;
      const count = best[start].count + 1;
      const cost = best[start].cost + h * h;
      const old = best[end];
      if (!old || count < old.count || (count === old.count && cost < old.cost)) {
        best[end] = { count, cost, start, top, bottom, left, width: right - left, scale };
      }
    }
  }
  const parts = [];
  for (let part = best[cuts.length - 1]; part?.count; part = best[part.start]) parts.unshift(part);
  if (!automatic && parts.length < 2) {
    host.remove();
    return { printed, error: !parts.length ? 'no safe page breaks at 9 pt' :
      'the flowchart already fits a single landscape page at 9 pt' };
  }

  // Sample transformed paths once in the diagram's coordinate system.
  for (const edge of edges) {
    const path = edge.element;
    const matrix = path.getScreenCTM();
    const length = path.getTotalLength();
    edge.points = [];
    for (let d = 0; d < length + 4; d += 4) {
      const pt = path.getPointAtLength(Math.min(d, length)).matrixTransform(matrix);
      edge.points.push({ x: pt.x - origin.left + x, y: pt.y - origin.top + y });
    }
  }

  // The centered title can obscure an incoming arrowhead. When space permits,
  // slide it horizontally within its own group on the detail copy only.
  for (const title of titles) {
    const group = title.group;
    if (!group || Math.abs(title.element.getScreenCTM().a - 1) > 0.001) continue;
    const blocked = [];
    for (const edge of edges) {
      if (edge.bottom < title.top || edge.top > title.bottom) continue;
      const xs = edge.points.filter(p => p.y >= title.top && p.y <= title.bottom).map(p => p.x);
      if (xs.length) blocked.push([Math.min(...xs) - 5, Math.max(...xs) + 5]);
    }
    const min = group.left + 6 - title.left, max = group.right - 6 - title.right;
    const candidates = [0, min, max, ...blocked.flatMap(([a, b]) => [a - title.right, b - title.left])];
    // Count the fraction of each crossing concealed, so a narrow vertical
    // arrow is protected as much as a diagonal one.
    const overlap = dx => blocked.reduce((sum, [a, b]) => sum +
      Math.max(0, Math.min(b, title.right + dx) - Math.max(a, title.left + dx)) / (b - a), 0);
    const [shift] = candidates.filter(dx => dx >= min && dx <= max)
      .sort((a, b) => overlap(a) - overlap(b) || Math.abs(a) - Math.abs(b));
    if (shift) {
      const transform = title.element.getAttribute('transform') || '';
      title.element.setAttribute('transform', 'translate(' + shift + ' 0) ' + transform);
    }
  }

  // A single series of horizontal cuts cannot fit every chart. Subdivide
  // at whitespace between protected objects. Each child may cut on a different
  // axis, so columns need not line up across unrelated rows.
  const intersects = (a, b) => a.left < b.right && a.right > b.left &&
    a.top < b.bottom && a.bottom > b.top;
  function tiledLayout() {
    // Re-measure after moving titles. Protect the text even inside a group
    // whose outline must span several pages.
    const labels = measure('.node, .cluster-label, .edgeLabel, foreignObject, text')
      .filter(b => b.bottom > b.top && b.right > b.left);
    const region = { left: x, top: y, right: x + width, bottom: y + height };
    const cache = new Map();
    // Leave room on all four sides for the continuation keys and leader lines.
    function fit(w, h) {
      const landscape = Math.min(264 * pxPerMM / w, 170 * pxPerMM / h);
      const portrait = Math.min(175 * pxPerMM / w, 257 * pxPerMM / h);
      const column = portrait > landscape && landscape * pointSize < threshold;
      return { column, scale: Math.min(10.8 / pointSize, column ? portrait : landscape) };
    }

    // Crop unused outer whitespace without dropping any segment of a connector.
    // A path reaching a shared boundary keeps the viewport flush with that cut.
    function trim(rect, content) {
      let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
      function include(x, y) {
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
      for (const b of content) {
        include(b.left, b.top);
        include(b.right, b.bottom);
      }
      for (const edge of edges) {
        if (!intersects(edge, rect)) continue;
        for (const p of edge.points) {
          if (p.x >= rect.left && p.x <= rect.right && p.y >= rect.top && p.y <= rect.bottom) {
            include(p.x, p.y);
          }
        }
      }
      return { left: Math.max(rect.left, left - 8), right: Math.min(rect.right, right + 8),
        top: Math.max(rect.top, top - 8), bottom: Math.min(rect.bottom, bottom + 8) };
    }

    function solve(rect, depth) {
      const key = [rect.left, rect.top, rect.right, rect.bottom].join(',');
      if (cache.has(key)) return cache.get(key);
      // Bound work for huge or densely interleaved graphs. Only publish a
      // complete partition, even if the search budget runs out.
      if (cache.size >= 6000 || depth > 36) return null;
      cache.set(key, null);
      const inside = b => intersects(b, rect);
      const items = labels.filter(inside);
      if (!items.length) return null;
      const clusters = groups.filter(inside);
      const bounds = trim(rect, items.concat(clusters));
      const w = bounds.right - bounds.left, h = bounds.bottom - bounds.top;
      const { scale, column } = fit(w, h);
      // Account for fractional CSS pixel rounding in Chrome's PDF output.
      if (scale * pointSize >= threshold + 0.02) {
        const part = { ...bounds, width: w, scale, column };
        const hasNode = items.some(b => b.element.matches('.node'));
        const leaf = { parts: [part], cost: (hasNode ? 1 : 4) + 0.05 / scale };
        cache.set(key, leaf);
        return leaf;
      }

      const options = [];
      for (const [start, end] of [['left', 'right'], ['top', 'bottom']]) {
        const sorted = items.slice().sort((a, b) => a[start] - b[start]);
        let limit = sorted[0][end];
        for (const item of sorted.slice(1)) {
          if (item[start] - limit >= 10) {
            // Prefer gaps between outlines to cuts within a group.
            const gaps = [[limit, item[start]]];
            for (const group of clusters) {
              for (const [a, b] of gaps.splice(0)) {
                if (a < group[start]) gaps.push([a, Math.min(b, group[start])]);
                if (b > group[end]) gaps.push([Math.max(a, group[end]), b]);
              }
            }
            const candidates = gaps.filter(([a, b]) => b - a >= 8);
            if (!candidates.length) candidates.push([limit, item[start]]);
            for (const [a, b] of candidates) {
              const at = (a + b) / 2;
              const cut = clusters.filter(g => g[start] < at && g[end] > at);
              // Prefer keeping fitting groups intact and minimize how many
              // connectors the reader will need to follow from page to page.
              const lines = edges.filter(e => inside(e) && e[start] < at && e[end] > at);
              const penalty = cut.reduce((sum, g) => sum +
                (fit(g.right - g.left, g.bottom - g.top).scale * pointSize >= threshold ? 0.75 : 0.1),
                lines.length * 0.1);
              const balance = Math.abs((at - bounds[start]) / (bounds[end] - bounds[start]) - 0.5);
              options.push({ start, end, at, penalty, rank: penalty * 0.3 + balance });
            }
          }
          limit = Math.max(limit, item[end]);
        }
      }
      let best = null;
      for (const { start, end, at, penalty } of options.sort((a, b) => a.rank - b.rank).slice(0, 4)) {
        if (best && best.cost < 2 + penalty) continue;
        const first = solve({ ...bounds, [end]: at }, depth + 1);
        if (!first) continue;
        const second = solve({ ...bounds, [start]: at }, depth + 1);
        if (!second) continue;
        const cost = first.cost + second.cost + penalty;
        if (!best || cost < best.cost) best = { cost, parts: first.parts.concat(second.parts) };
      }
      cache.set(key, best);
      return best;
    }
    return solve(region, 0)?.parts.sort((a, b) => a.top - b.top || a.left - b.left);
  }

  const tiled = !parts.length;
  if (tiled) parts.push(...(tiledLayout() || []));
  host.remove();
  if (!parts.length) return { printed, error: 'no safe page breaks at 9 pt' };

  // Pair crossings by their actual shared boundary, including T-junctions
  // where a single page borders several other pages.
  let boundary = 0, sequence = 0;
  for (const part of parts) {
    part.right = part.left + part.width;
    part.keys = { above: [], below: [], left: [], right: [] };
  }
  function join(a, b, vertical) {
    const first = parts[a], second = parts[b];
    const line = vertical ? first.right : first.bottom;
    if (Math.abs(line - (vertical ? second.left : second.top)) > 0.001) return;
    const start = vertical ? 'top' : 'left', end = vertical ? 'bottom' : 'right';
    const lo = Math.max(first[start], second[start]), hi = Math.min(first[end], second[end]);
    if (hi <= lo) return;
    const axis = vertical ? 'x' : 'y', other = vertical ? 'y' : 'x';
    const positions = [];
    for (const { points } of edges) {
      for (let j = 1; j < points.length; j++) {
        const p = points[j - 1], q = points[j];
        if ((p[axis] < line) === (q[axis] < line)) continue;
        const at = p[other] + (line - p[axis]) * (q[other] - p[other]) / (q[axis] - p[axis]);
        if (at >= lo && at < hi) positions.push(at);
      }
    }
    for (const [i, at] of positions.sort((a, b) => a - b).entries()) {
      const key = tiled ? String(++sequence) : String.fromCharCode(65 + boundary % 26) + (i + 1);
      first.keys[vertical ? 'right' : 'below'].push({ at, key, destination: b + 1 });
      second.keys[vertical ? 'left' : 'above'].push({ at, key, destination: a + 1 });
    }
    boundary++;
  }
  for (let i = 0; i < parts.length; i++) {
    for (let j = 0; j < parts.length; j++) {
      if (i === j) continue;
      join(i, j, false);
      if (tiled) join(i, j, true);
    }
  }

  const id = n => 'mermaid-' + index + '-part-' + n;
  const link = (n, label) => {
    const a = document.createElement('a');
    a.href = '#' + id(n);
    a.textContent = label;
    return a;
  };
  // Build off-document. A late marker conflict must leave the original
  // overview untouched, with neither partial pages nor a dangling link.
  const details = document.createDocumentFragment();
  const metrics = document.createElement('canvas').getContext('2d');
  metrics.font = 'bold 13pt "Liberation Sans", sans-serif';
  for (const [i, part] of parts.entries()) {
    const { top, bottom, left, width, scale } = part;
    const figure = document.createElement('figure');
    figure.className = part.column ? 'detail column' : 'detail';
    figure.id = id(i + 1);
    const header = document.createElement('figcaption');
    const names = titles.filter(t => intersects(t.group || t, part))
      .map(t => t.element.textContent.trim()).filter(Boolean);
    const heading = document.createElement('strong');
    heading.textContent = names.join('  ·  ') || 'Figure ' + index;
    if (metrics.measureText(heading.textContent).width > (part.column ? 125 : 210) * pxPerMM) {
      heading.className = 'compact';
    }
    const section = automatic ? 'Detail ' : 'Part ';
    header.append(heading, link(0, 'Overview'), section + (i + 1) + ' of ' + parts.length);
    const panel = document.createElement('div');
    panel.className = 'panel';
    panel.style.width = width * scale + 'px';
    svg.setAttribute('viewBox', [left, top, width, bottom - top].join(' '));
    svg.style.width = width * scale + 'px';
    svg.style.height = (bottom - top) * scale + 'px';
    const img = new Image();
    img.alt = heading.textContent;
    img.style.width = svg.style.width;
    img.style.height = svg.style.height;
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg));
    await img.decode();
    panel.append(img);
    for (const [side, keys] of Object.entries(part.keys)) {
      if (!keys.length) continue;
      const vertical = side === 'left' || side === 'right';
      const length = (vertical ? bottom - top : width) * scale;
      const gap = vertical ? 21 : 30;
      const offset = tiled ? 6 : (automatic ? 2 : 0);
      const positions = keys.sort((a, b) => a.at - b.at)
        .map(k => (k.at - (vertical ? top : left)) * scale);
      // Fan out nearby crossings in order, drawing each leader back to its
      // exact position on the artwork. Never let a key spill off the page.
      const packed = [];
      for (const [j, pos] of positions.entries()) {
        const min = j ? packed[j - 1] + gap : gap / 2;
        const max = length - gap * (positions.length - j - 0.5);
        if (min > max || (!automatic && j && pos - positions[j - 1] < gap)) {
          return { printed, error: 'continuation markers would overlap' };
        }
        packed.push(Math.min(max, Math.max(min, pos)));
      }
      for (const [j, { key, destination }] of keys.entries()) {
        const marker = link(destination, key);
        marker.className = side;
        marker.style[vertical ? 'top' : 'left'] = packed[j] + 'px';
        if (offset) {
          const direction = side === 'right' || side === 'below' ? 1 : -1;
          const anchor = { left: 'right', right: 'left', above: 'bottom', below: 'top' }[side];
          marker.style[anchor] = 'calc(100% + ' + offset + 'px)';
          const leader = document.createElement('span');
          leader.className = 'leader';
          const delta = packed[j] - positions[j];
          const dx = vertical ? direction * offset : delta;
          const dy = vertical ? delta : direction * offset;
          leader.style.left = (vertical ? (direction > 0 ? width * scale : 0) : positions[j]) + 'px';
          leader.style.top = (vertical ? positions[j] : (direction > 0 ? (bottom - top) * scale : 0)) + 'px';
          leader.style.width = Math.hypot(dx, dy) + 'px';
          leader.style.transform = 'rotate(' + Math.atan2(dy, dx) + 'rad)';
          panel.append(leader);
        }
        panel.append(marker);
      }
    }
    figure.append(header, panel);
    details.append(figure);
  }
  overview.id = id(0);
  let caption = overview.querySelector('figcaption');
  if (!caption) {
    caption = document.createElement('figcaption');
    caption.textContent = 'Figure ' + index;
    overview.prepend(caption);
  }
  const indexLinks = document.createElement('span');
  indexLinks.className = 'detail-index';
  indexLinks.append(link(1, 'View details →'));
  if (tiled && parts.length <= 12) {
    for (let n = 1; n <= parts.length; n++) indexLinks.append(link(n, String(n)));
  }
  caption.prepend(indexLinks);
  overview.after(details);
  return { printed, count: parts.length, tiled };
}

let stage = 'loading Mermaid CLI and Puppeteer';
let cancelled = false;
let browser;
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(signal, () => {
    cancelled = true;
    browser?.close().catch(() => {});
  });
}

async function printDocument() {
  const { renderMermaid } = await import(require.resolve('@mermaid-js/mermaid-cli'));
  const puppeteer = require('puppeteer');
  stage = 'parsing Markdown with Pandoc';
  const html = convertMarkdown();
  stage = 'launching headless Chrome';
  browser = await puppeteer.launch({
    executablePath: chrome, pipe: true, handleSIGINT: false, handleSIGTERM: false, handleSIGHUP: false,
    args: ['--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND'],
  });
  try {
    if (cancelled) throw new Error();
    stage = 'preparing the document in Chrome';
    const page = await browser.newPage();
    await page.setOfflineMode(true);
    await page.setContent(html);
    const diagrams = await page.evaluate(prepareDocument, diagramSelector);
    if (split > diagrams.length) {
      stage = 'selecting diagram ' + split + ' (found ' + diagrams.length + ')';
      throw new Error();
    }
    stage = 'loading images (use local images under the source directory)';
    for (const image of await page.$$('img')) {
      const src = await image.evaluate(img => img.getAttribute('src'));
      await image.evaluate(async (img, url) => {
        img.src = url;
        await img.decode();
      }, localImage(src));
    }

    // Render sequentially so a long document needs only one diagram tab at a time.
    const offlineTabs = {
      async newPage() {
        const tab = await browser.newPage();
        await tab.setOfflineMode(true);
        return tab;
      },
    };
    // The CLI defaults to an inline white background, even on dark themes.
    // Let Mermaid parse both front matter and init directives in an isolated
    // offline tab. Only a CSS color can pass back into the renderer.
    let themes;
    async function background(definition) {
      if (!/^(?:\s*---|\s*%%\{)/m.test(definition)) return '';
      if (!themes) {
        themes = await offlineTabs.newPage();
        await themes.addScriptTag({ path: require.resolve('mermaid/dist/mermaid.min.js') });
        await themes.evaluate(() => mermaid.initialize({ startOnLoad: false, securityLevel: 'strict' }));
      }
      return themes.evaluate(async text => {
        const result = await mermaid.parse(text, { suppressErrors: true });
        if (!result) return ''; // The CLI handles syntax errors and extension diagrams.
        const config = result.config;
        const color = config.themeVariables?.background ??
          (config.theme === 'dark' ? mermaid.mermaidAPI.getConfig().themeVariables.background : '');
        return typeof color === 'string' && CSS.supports('color', color) ? color : '';
      }, definition);
    }
    for (const [i, definition] of diagrams.entries()) {
      stage = 'rendering Mermaid diagram ' + (i + 1);
      const { data } = await renderMermaid(offlineTabs, definition, 'svg', {
        backgroundColor: await background(definition),
        mermaidConfig: {
          securityLevel: 'strict',
          flowchart: {
            padding: 6, nodeSpacing: 22, rankSpacing: 24, wrappingWidth: 270,
            subGraphTitleMargin: { top: 3, bottom: 6 },
          },
        },
      });
      const { wide, scale } = await page.evaluate(insertDiagram, diagramSelector,
        Buffer.from(data).toString(), i + 1, i + 1 === split);
      const number = i + 1;
      if (!automatic && number !== split) {
        console.log('Diagram', number, wide ? 'landscape' : 'portrait');
        continue;
      }
      stage = 'splitting diagram ' + number;
      const result = await page.evaluate(splitFlowchart, number, scale, automatic);
      const size = result.printed ? result.printed.toFixed(2) + ' pt' : 'unknown label size';
      if (result.error && !automatic) {
        stage += ' (' + result.error + ')';
        throw new Error();
      }
      if (result.error) {
        console.warn('Warning: diagram', number, size, '— keeping overview only:', result.error);
      } else {
        console.log('Diagram', number, size, result.count
          ? 'overview + ' + result.count + (result.tiled ? ' linked A4 detail pages' : ' landscape detail pages') : 'single page');
      }
    }
    stage = 'printing PDF';
    return await page.pdf({ preferCSSPageSize: true, printBackground: true });
  } finally {
    await browser.close();
  }
}

try {
  const pdf = await printDocument();
  if (cancelled) throw new Error();
  // A same-filesystem hard link publishes all bytes at once and cannot clobber a racing writer.
  stage = 'publishing PDF (choose a writable, unused path on a filesystem supporting hard links)';
  const tmp = mkdtempSync(join(dirname(output), '.md-to-pdf-'));
  try {
    const file = join(tmp, 'result.pdf');
    writeFileSync(file, pdf, { mode: 0o600 });
    linkSync(file, output);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  console.log('Saved', output);
} catch {
  // Parser and browser exceptions can include the source text.
  console.error(cancelled ? 'Conversion cancelled.' : 'Conversion failed while ' + stage + '.');
  process.exitCode = cancelled ? 130 : 1;
}
