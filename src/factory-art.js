// Three orthographic site symbols, local viewBox 0 0 240 164.
// Ground coordinates run down-right and down-left. Heights are measured up.
(function () {
  'use strict';

  const palettes = {
    A: ['#255fc6', '#173f98', '#619dff', '#8bb4e3'],
    B: ['#2868ef', '#1746ad', '#81b9ff', '#cedff4'],
    C: ['#149c9b', '#0c697b', '#5ce2ca', '#a6dcdb'],
  };

  function site(id) {
    if (!Object.hasOwn(palettes, id)) throw new RangeError('Unknown factory site');
    const [accent, dark, bright, pale] = palettes[id];
    const wall = ['#eff6ff', '#a4bdd9', '#fff'];
    const silver = ['#c7d9ee', '#7594b9', '#f5fbff'];
    const metal = ['#758fb2', '#4a6692', '#a7c1e3'];
    const trim = [accent, dark, bright];
    const pane = ['#426994', '#294c77', '#8ac3eb'];
    const output = [];
    const round = (n) => Math.round(n * 100) / 100;
    const point = (u, v, z) => [round(120 + u - v), round(40 + 0.48 * (u + v) - z)];
    const path = (points) => points.map((p) => point(...p).join(',')).join(' ');
    function polygon(color, ...points) {
      output.push('<polygon fill="' + color + '" points="' + path(points) + '"/>');
    }
    function line(color, width, ...points) {
      output.push(
        '<polyline fill="none" stroke="' +
          color +
          '" stroke-width="' +
          width +
          '" stroke-linejoin="round" points="' +
          path(points) +
          '"/>',
      );
    }
    function oval(color, p, rx, ry) {
      output.push(
        '<ellipse fill="' +
          color +
          '" cx="' +
          p[0] +
          '" cy="' +
          p[1] +
          '" rx="' +
          rx +
          '" ry="' +
          ry +
          '"/>',
      );
    }
    function top(u, v, w, d, z, color) {
      polygon(color, [u, v, z], [u + w, v, z], [u + w, v + d, z], [u, v + d, z]);
    }
    function box(u, v, w, d, z, h, colors) {
      const r = u + w,
        f = v + d,
        t = z + h;
      polygon(colors[0], [u, f, z], [r, f, z], [r, f, t], [u, f, t]);
      polygon(colors[1], [r, f, z], [r, v, z], [r, v, t], [r, f, t]);
      top(u, v, w, d, t, colors[2]);
    }
    function shadow(u, v, w, d) {
      top(u + 2, v + 1, w + 2, d + 4, 0, '#7392b444');
    }
    function base() {
      top(0, 0, 114, 114, -11, '#8da8c326');
      top(0, 0, 114, 114, -8, '#7a94ad42');
      box(0, 0, 114, 114, -7, 6, ['#8ea9ca', '#617fa5', '#b8d2ea']);
      box(0, 0, 114, 114, -2, 2, ['#e6f3ff', '#bad6ee', '#e0ebf6']);
      top(2, 2, 110, 110, 0, '#c3d5e8');
      top(2, 95, 110, 17, 0, '#879fbb');
      top(95, 2, 17, 110, 0, '#879fbb');
      top(4, 4, 90, 90, 0, '#e5eff9');
      line('#f0f7ff', 1, [2, 96, 0], [96, 96, 0], [96, 2, 0]);
      line('#daeaf9', 0.8, [2, 111, 0], [111, 111, 0], [111, 2, 0]);
      for (let i = 5; i < 107; i += 12) {
        top(i, 103, 6, 1, 0, '#dcebf7');
        top(103, i, 1, 6, 0, '#dcebf7');
      }
      for (let i = 5; i < 95; i += 18) {
        line('#bcd1e5', 0.5, [i, 4, 0], [i, 94, 0]);
        line('#bcd1e5', 0.5, [4, i, 0], [94, i, 0]);
      }
    }

    // Wall strips on the left (front) and right facades.
    function factory(u, v, w, d, h, bays, portals) {
      const f = v + d,
        r = u + w;
      shadow(u, v, w, d);
      box(u, v, w, d, 0, h, wall);
      box(u, f, w, 0.2, 0, 2.5, metal);
      box(r, v, 0.2, d, 0, 2.5, metal);
      for (let i = 0; i < bays; i++) {
        const a = u + (i * w) / bays,
          step = w / bays;
        box(a + 0.8, f, 1.2, 0.7, 0, h - 1, silver);
        if (i >= bays - portals) {
          box(a + 2.5, f, step - 4, 0.4, 0, 13, pane);
          box(a + 3.5, f + 0.4, step - 6, 0.1, 0, 10.5, metal);
          for (let t = 1; t < 10; t += 2)
            line('#9fb8d5', 0.52, [a + 3.5, f + 0.6, t], [a + step - 2.5, f + 0.6, t]);
          box(a + 1.7, f, step - 2.4, 3.2, 12.5, 1.5, trim);
        } else {
          box(a + 2.8, f, step - 5, 0.5, 4, 6, trim);
          for (let j = 0; j < 3; j++)
            box(a + 3.1 + ((step - 5) * j) / 3, f + 0.5, (step - 5) / 3 - 0.7, 0.1, 5, 4, pane);
        }
      }
      for (let a = v + 3; a < f - 5; a += 7) {
        box(r, a, 0.25, 4.5, 5, 9, pane);
        line('#86baee', 0.55, [r + 0.3, a, 10], [r + 0.3, a + 4.5, 10]);
      }
      box(u, f, w, 0.5, h - 9, 6, trim);
      box(r, v, 0.5, d, h - 9, 6, trim);
      for (let a = u + 2; a < r - 4; a += 6) box(a, f + 0.5, 4.6, 0.2, h - 7.5, 2.6, pane);
      for (let a = v + 2; a < f - 4; a += 6) box(r + 0.5, a, 0.2, 4.6, h - 7.5, 2.6, pane);
      box(u - 0.8, v - 0.8, w + 1.6, d + 1.6, h - 1, 1.8, silver);
      top(u + 1.4, v + 1.4, w - 2.8, d - 2.8, h + 0.8, '#d5e3f0');
    }
    function vent(u, v, z) {
      box(u, v, 11, 8, z, 4, silver);
      for (let a = 1; a < 7; a += 1.5) top(u + 1, v + a, 9, 0.7, z + 4, '#7394b7');
      line('#567599', 1, [u + 1, v + 8, z + 2], [u + 10, v + 8, z + 2]);
    }
    function tree(u, v, size) {
      oval('#537e9b40', point(u + 1, v + 1, 0), size + 1, 2.6);
      line('#536d83', 1.8, [u, v, 0], [u, v, size + 3]);
      const [x, y] = point(u, v, size + 2);
      oval('#1f737c', [x, y], size, size * 1.45);
      oval('#389c94', [x - 1, y - 1], size * 0.8, size * 1.27);
      oval('#75c7ac', [x - 1.6, y - 3], size * 0.52, size * 0.72);
    }
    function truck(u, v) {
      shadow(u, v, 20, 8);
      box(u, v, 20, 8, 1, 2, metal);
      box(u, v, 13, 8, 3, 7, wall);
      box(u, v + 8, 13, 0.2, 3.7, 1.3, trim);
      box(u + 14, v, 6, 8, 2, 6, trim);
      box(u + 15, v + 8, 4, 0.2, 5, 2.3, pane);
      box(u + 20, v + 0.5, 0.2, 7, 5, 2.3, pane);
      for (const a of [u + 3, u + 11, u + 17]) {
        oval('#2e405d', point(a, v + 8, 1.5), 1.55, 1.9);
        oval('#a9bdd6', point(a, v + 8, 1.5), 0.7, 0.9);
      }
    }
    function cargo(u, v) {
      box(u, v, 8, 7, 0, 5, trim);
      for (let j = 1; j < 8; j += 2) line(pale, 0.6, [u + j, v + 7, 0], [u + j, v + 7, 5]);
    }

    // Cylindrical vessels with elliptical caps and a curved paint band.
    function drum(u, v, z, height, radius, colors, cap) {
      const [x, y] = point(u, v, z);
      const ry = radius * 0.45;
      function arc(dx) {
        return round(ry * Math.sqrt(1 - (dx / radius) ** 2));
      }
      function band(l, r, color) {
        const left = round(x + l),
          right = round(x + r);
        const y1 = round(y + arc(l)),
          y2 = round(y + arc(r));
        output.push(
          '<path fill="' +
            color +
            '" d="M' +
            left +
            ' ' +
            y1 +
            ' A' +
            radius +
            ' ' +
            ry +
            ' 0 0 0 ' +
            right +
            ' ' +
            y2 +
            'v-' +
            height +
            ' A' +
            radius +
            ' ' +
            ry +
            ' 0 0 1 ' +
            left +
            ' ' +
            (y1 - height) +
            'Z"/>',
        );
      }
      band(-radius, radius, colors[0]);
      band(0, radius, colors[1]);
      band(-0.65 * radius, -0.3 * radius, colors[2]);
      if (cap) oval(colors[2], [x, y - height], radius, ry);
    }
    function stack(u, v, z, h) {
      drum(u, v, z, h, 5, silver, true);
      drum(u, v, z + h - 9, 5, 5, trim, false);
      drum(u, v, z + h - 20, 5, 5, trim, false);
      drum(u, v, z + h, 1.5, 5.5, metal, true);
      oval('#375371', point(u, v, z + h + 1.5), 3.6, 1.6);
    }
    function works() {
      stack(13, 26, 0, 51);
      stack(24, 24, 0, 48);
      factory(39, 12, 52, 60, 31, 3, 2);
      for (let i = 0; i < 3; i++) {
        const v = 19 + i * 14;
        box(44, v, 31, 6, 31.8, 2, silver);
        for (let j = 0; j < 5; j++) top(45 + 6 * j, v + 0.6, 5.2, 4.7, 33.8, '#87b5d9');
      }
      vent(77, 19, 31.8);
      vent(77, 33, 31.8);
      for (const [u, v] of [
        [16, 52],
        [30, 62],
        [17, 76],
      ]) {
        drum(u, v, 0, 3, 10, metal, true);
        drum(u, v, 3, 27, 9, wall, true);
        drum(u, v, 19, 5, 9, trim, false);
        drum(u, v, 30, 1, 9.5, silver, true);
        drum(u, v, 31, 2.5, 3, metal, true);
      }
      for (const z of [5, 9]) {
        const p = [
          [17, 84, z],
          [17, 89, z],
          [48, 89, z],
          [48, 73, z],
        ];
        line('#6784a9', 3, ...p);
        line('#d9e7f5', 1.1, ...p.map(([u, v]) => [u, v, z + 0.8]));
      }
      for (const a of [19, 32, 45]) line('#476894', 1.5, [a, 89, 0], [a, 89, 8]);
      cargo(81, 78);
      cargo(81, 86);
      truck(46, 99);
      tree(90, 87, 4);
    }
    function assembly() {
      const h = 28,
        v = 14,
        f = 75;
      factory(12, v, 80, f - v, h, 5, 3);
      for (let i = 0; i < 4; i++) {
        const a = 12 + i * 20,
          b = a + 20;
        const low = h + 1,
          high = h + 11;
        polygon('#e8f0ff', [a, f, low], [b, f, low], [b, f, high]);
        polygon('#4271aa', [b, v, low], [b, v, high], [b, f, high], [b, f, low]);
        for (let j = 0; j < 8; j++) box(b, v + 1.5 + j * 7.4, 0.25, 6.2, low + 1, 7, pane);
        line('#8fb6df', 1, [b + 0.3, v, high - 4], [b + 0.3, f, high - 4]);
        polygon('#fafcff', [a, v, low], [b, v, high], [b, f, high], [a, f, low]);
        for (let j = 1; j < 5; j++) {
          line('#bdd0e7', 0.8, [a + j * 4, v, low + j * 2], [a + j * 4, f, low + j * 2]);
        }
        line(accent, 1.5, [a, f, low], [b, f, high], [b, v, high]);
        line('#8da9cc', 1, [b, f, high], [b, f, low]);
      }
      box(14, 75, 29, 13, 0, 14, silver);
      box(14, 88, 29, 0.25, 3, 8, pane);
      for (let i = 16; i < 43; i += 5) box(i, 88, 0.8, 0.5, 3, 8, silver);
      box(13, 74, 31, 15, 14, 1.6, trim);
      vent(18, 77, 15.6);
      cargo(80, 83);
      cargo(71, 83);
      tree(9, 84, 4);
      tree(18, 93, 3.7);
      truck(53, 99);
    }
    function campus() {
      for (const v of [19, 34, 49, 64]) tree(9, v, 4.5);
      factory(21, 11, 68, 56, 31, 4, 2);
      for (let i = 0; i < 3; i++) {
        const v = 16 + i * 14;
        box(26, v, 44, 11, 31.8, 1.8, metal);
        for (let j = 0; j < 6; j++) {
          const u = 26.5 + j * 7.2;
          top(u, v + 0.45, 6.6, 10, 33.6, j % 2 ? '#225896' : '#2666a9');
          line('#80c3db', 0.55, [u, v + 5, 33.6], [u + 6.6, v + 5, 33.6]);
          line('#679dbd', 0.5, [u + 3.3, v + 0.4, 33.6], [u + 3.3, v + 10.4, 33.6]);
        }
      }
      vent(74, 17, 31.8);
      vent(74, 30, 31.8);
      shadow(19, 68, 38, 21);
      box(19, 68, 38, 21, 0, 20, ['#42899e', '#316186', '#e3edf5']);
      for (const h of [0, 9, 18]) box(18, 67, 40, 23, h, 2, wall);
      for (let i = 21; i < 56; i += 5) box(i, 89, 0.7, 0.6, 2, 16, silver);
      for (let i = 69; i < 89; i += 5) box(57, i, 0.7, 0.7, 2, 16, metal);
      top(21, 69, 34, 17, 20, '#88c4aa');
      box(25, 72, 25, 10, 20, 2, trim);
      top(27, 74, 21, 6, 22, '#b9dada');
      box(35, 86, 9, 5, 0, 8, pane);
      box(33, 86, 13, 6, 8, 1, trim);
      for (const [u, v] of [
        [13, 77],
        [14, 89],
        [62, 86],
        [89, 75],
        [89, 87],
      ])
        tree(u, v, 4.5);
      truck(69, 99);
    }

    base();
    if (id === 'A') works();
    if (id === 'B') assembly();
    if (id === 'C') campus();
    return output.join('');
  }

  const api = Object.freeze({ site });
  globalThis.FactoryArt = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})();
