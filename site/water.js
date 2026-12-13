'use strict';
// La mer, calculée par la carte graphique. Sans WebGL, draw.js peint un simple aplat.

const Water = (() => {
  const canvas = document.getElementById('water');
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false });
  if (!gl) return { ok: false, resize() {}, draw() {} };

  const vertex = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }';
  const fragment = `
    precision highp float;
    uniform vec2 res, cam, wind;
    uniform float scale, time, danger, storm;

    float hash(vec2 p) {
      vec3 q = fract(vec3(p.xyx) * .1031);
      q += dot(q, q.yzx + 33.33);
      return fract((q.x + q.y) * q.z);
    }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f = f * f * f * (f * (f * 6. - 15.) + 10.);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
    }
    // Hauteur de l'eau : houle étirée en travers du vent, puis deux ondulations douces
    // Chaque couche est tournée d'un angle différent pour casser la trame du bruit
    vec2 turn(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
    float height(vec2 p) {
      vec2 w = vec2(dot(p, wind), dot(p, vec2(-wind.y, wind.x)));
      w += 34. * (vec2(noise(p * .005), noise(p * .005 + 40.)) - .5);
      float h = noise(vec2(w.x * .02 - time * .36, w.y * .006)) * (1.15 + storm);
      vec2 a = turn(w, .5), b = turn(w, -.65);
      h += noise(vec2(a.x * .038 - time * .5, a.y * .015 + 9.)) * .62;
      h += noise(vec2(b.x * .062 - time * .6, b.y * .024 + 3.)) * .16;
      return h;
    }
    void main() {
      vec2 p = cam + (gl_FragCoord.xy - res * .5) * vec2(1, -1) * scale;
      float h = height(p), e = 6.;
      vec2 slope = vec2(height(p + vec2(e, 0)) - h, height(p + vec2(0, e)) - h) / e;
      vec3 n = normalize(vec3(-slope * (8. + storm * 8.), 1.));
      vec3 deep = mix(vec3(.022, .19, .245), vec3(.012, .07, .125), danger);
      vec3 lit = mix(vec3(.07, .36, .4), vec3(.05, .21, .29), danger);
      deep = mix(deep, vec3(.03, .065, .085), storm * .7);
      lit = mix(lit, vec3(.15, .23, .26), storm * .7);
      vec3 sun = normalize(vec3(-.55, -.6, .62));
      float light = dot(n, sun);
      vec3 c = mix(deep, lit, clamp(light * .85 + h * .14 - .12, 0., 1.));
      c += vec3(.05, .09, .1) * noise(p * .0022);
      float sheen = pow(max(dot(reflect(-sun, n), vec3(0, 0, 1)), 0.), 10.); // reflet large et discret
      c += vec3(.55, .75, .72) * sheen * .12 * (1. - storm);
      // Moutons sur les crêtes
      vec2 q = turn(p, .4) + 9. * vec2(noise(p * .07), noise(p * .07 + 17.));
      float lace = noise(q * .09) * .5 + noise(turn(q, 1.) * .19) * .3 + noise(turn(q, 2.) * .4) * .2;
      float crest = smoothstep(1.5 + storm * .12, 1.9 + storm * .6, h) * smoothstep(.46, .68, lace);
      c = mix(c, vec3(.78, .87, .87), crest * (.1 + .3 * storm));
      gl_FragColor = vec4(c, 1.);
    }`;

  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return { ok: false, resize() {}, draw() {} };
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.bindAttribLocation(program, 0, 'p');
  gl.vertexAttribPointer(gl.getAttribLocation(program, 'p'), 2, gl.FLOAT, false, 0, 0);
  const at = (name) => gl.getUniformLocation(program, name);
  const u = { res: at('res'), cam: at('cam'), wind: at('wind'), scale: at('scale'), time: at('time'), danger: at('danger'), storm: at('storm') };
  const QUALITY = 0.75; // la mer supporte bien une définition réduite
  let quality = QUALITY;

  return {
    ok: true,
    resize(w, h, share = 1) {
      quality = QUALITY * share;
      canvas.width = Math.round(w * quality);
      canvas.height = Math.round(h * quality);
      gl.viewport(0, 0, canvas.width, canvas.height);
    },
    draw(x, y, zoom, time) {
      gl.uniform2f(u.res, canvas.width, canvas.height);
      gl.uniform2f(u.cam, x, y);
      gl.uniform2f(u.wind, Math.cos(G.wind.a), Math.sin(G.wind.a));
      gl.uniform1f(u.scale, 1 / zoom / quality);
      gl.uniform1f(u.time, time % 3600);
      gl.uniform1f(u.danger, danger(x, y));
      gl.uniform1f(u.storm, G.weather.storm);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
})();
