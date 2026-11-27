// WINQ Player: plays what the WINQ Renderer made (renderer.js) on a WebGL 1 canvas. A frozen story is two buffers; a frame
// is one draw of each with the time t as a uniform, so playing, pausing and seeking are all just "draw at t". The host owns
// the clock and the voice (play the voice, read its time, pass it in); the player owns the shaders, the buffers and the pen.
// Classic script, WebGL 1, no extensions: runs on Chromium 69 (2020 TVs). Load renderer.js first.
(function (root) {
'use strict';
const WINQPen = root.WINQPen = root.WINQPen || {};
const PREC = '#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n';

// gl: a WebGL 1 context (blending on, SRC_ALPHA / ONE_MINUS_SRC_ALPHA). size: the field in pixels the coordinates are
// written in, { w, h }; defaults to the canvas. Shaders compile here, once: one first compiled mid-animation drops a frame.
function player(gl, size) {
  size = size || { w: gl.canvas.width, h: gl.canvas.height };
  const CLIP = `vec4 clip(vec2 p){return vec4(p.x/${size.w / 2}.-1.,1.-p.y/${size.h / 2}.,0.,1.);}`;
  function program(vs, fs, attrs) {
    const p = gl.createProgram();
    [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(([k, src]) => {
      const s = gl.createShader(k); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    });
    attrs.forEach((a, i) => gl.bindAttribLocation(p, i, a));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[name] = gl.getUniformLocation(p, name); }
    return { p, u };
  }
  function vbo(data) { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); return b; }
  function layout(sizes) {       // sizes = float count per attribute, in binding order
    const stride = sizes.reduce((a, b) => a + b, 0) * 4; let off = 0;
    sizes.forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride, off); off += n * 4; });
    for (let i = sizes.length; i < 6; i++) gl.disableVertexAttribArray(i);
  }
  // ink: a stroke appears when uTime passes its vertex's time, so a line draws itself from end to end
  const strokeP = program(
    `attribute vec2 aP;attribute float aT,aSide,aHalf,aC;uniform vec2 uOrg;uniform float uTime,uS;uniform vec3 uPal[7];
     varying float vRev,vSide,vHalf;varying vec3 vCol;${CLIP}
     void main(){vRev=clamp((uTime-aT)*60.,-1.,1.);vSide=aSide;vHalf=aHalf;vCol=uPal[int(aC)];gl_Position=clip(uOrg+aP*uS);}`,
    `${PREC}varying float vRev,vSide,vHalf;varying vec3 vCol;
     void main(){float a=clamp((1.-abs(vSide))*(vHalf+1.),0.,1.)*clamp(vRev*30.+.5,0.,1.);gl_FragColor=vec4(vCol,a);}`, ['aP', 'aT', 'aSide', 'aHalf', 'aC']);
  // words: each is a quad on the atlas, wiped in from left to right between its t0 and t1
  const wipeP = program(
    `attribute vec2 aP,aUV;attribute float aT0,aT1,aXn,aC;uniform vec2 uOrg;uniform float uTime,uS;uniform vec3 uPal[7];
     varying vec2 vUV;varying float vRev;varying vec3 vCol;${CLIP}
     void main(){vUV=aUV;vRev=(uTime-aT0)/(aT1-aT0)*1.1-aXn;vCol=uPal[int(aC)];gl_Position=clip(uOrg+aP*uS);}`,
    `${PREC}varying vec2 vUV;varying float vRev;varying vec3 vCol;uniform sampler2D uTex;
     void main(){gl_FragColor=vec4(vCol,texture2D(uTex,vUV).a*clamp(vRev*12.+.5,0.,1.));}`, ['aP', 'aUV', 'aT0', 'aT1', 'aXn', 'aC']);
  // the pen: a short thick body and a dark nib, pointing at (0,0). Built by the same mesher path as a story's ink.
  const pm = [], seg = (a, b, half, c) => { const n = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / n, ny = (b[0] - a[0]) / n, o = half + 1; if (pm.length) { pm.push.apply(pm, pm.slice(-6)); pm.push(a[0] + nx * o, a[1] + ny * o, -2, 1, half, c); } pm.push(a[0] + nx * o, a[1] + ny * o, -2, 1, half, c, a[0] - nx * o, a[1] - ny * o, -2, -1, half, c, b[0] + nx * o, b[1] + ny * o, -2, 1, half, c, b[0] - nx * o, b[1] - ny * o, -2, -1, half, c); };
  seg([0, 0], [10, -14], 3, WINQPen.INKS.ink); seg([10, -14], [52, -72], 8, WINQPen.INKS.hot);
  const penMesh = { b: vbo(new Float32Array(pm)), n: pm.length / 6 };

  return {
    setInks(rgb) {      // the seven slots' colours, 0..1, as [[r, g, b] x 7] (WINQPen.INKS gives the order)
      const flat = new Float32Array([].concat.apply([], rgb));
      [strokeP, wipeP].forEach((P) => { gl.useProgram(P.p); gl.uniform3fv(P.u.uPal, flat); });
    },
    load(story) { story.sb = vbo(story.strokes); story.tb = vbo(story.texts); return story; },      // the renderer's arrays -> GPU buffers
    unload(story) { gl.deleteBuffer(story.sb); gl.deleteBuffer(story.tb); },
    uploadPage(pg) {      // a filled atlas page -> an alpha texture; returns how many pixels have ink (0 = blank words)
      pg.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, pg.tex);
      // Bytes, not the canvas: uploading a canvas straight to an ALPHA texture arrives blank on the 2020 TV, with no GL error, while a Mac draws it fine.
      const rgba = pg.x.getImageData(0, 0, pg.w, pg.h).data, alpha = new Uint8Array(pg.w * pg.h); let inked = 0;
      for (let i = 0; i < alpha.length; i++) { const v = rgba[i * 4 + 3]; alpha[i] = v; if (v) inked++; }
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.ALPHA, pg.w, pg.h, 0, gl.ALPHA, gl.UNSIGNED_BYTE, alpha);
      [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v));
      pg.c.width = pg.c.height = 1; pg.x = null;     // the atlas now lives on the GPU; keep no second copy
      return inked;
    },
    // the story as it stands at t seconds, its origin at (ox, oy) on the field, scaled by S; the pen shown while it draws
    draw(story, t, ox, oy, S) {
      gl.useProgram(strokeP.p); gl.bindBuffer(gl.ARRAY_BUFFER, story.sb); layout([2, 1, 1, 1, 1]);
      gl.uniform2f(strokeP.u.uOrg, ox, oy); gl.uniform1f(strokeP.u.uS, S); gl.uniform1f(strokeP.u.uTime, t);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, story.sn);
      if (story.tn) {
        gl.useProgram(wipeP.p); gl.bindBuffer(gl.ARRAY_BUFFER, story.tb); layout([2, 2, 1, 1, 1, 1]);
        gl.bindTexture(gl.TEXTURE_2D, story.page.tex);
        gl.uniform2f(wipeP.u.uOrg, ox, oy); gl.uniform1f(wipeP.u.uS, S); gl.uniform1f(wipeP.u.uTime, t);
        gl.drawArrays(gl.TRIANGLES, 0, story.tn);
      }
      const p = t < story.dur ? WINQPen.tip(story, t) : null;
      if (p) {
        gl.useProgram(strokeP.p); gl.bindBuffer(gl.ARRAY_BUFFER, penMesh.b); layout([2, 1, 1, 1, 1]);
        gl.uniform2f(strokeP.u.uOrg, ox + p[0] * S, oy + p[1] * S); gl.uniform1f(strokeP.u.uTime, 1e3);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, penMesh.n);
      }
    },
  };
}
WINQPen.player = player;
})(typeof window !== 'undefined' ? window : globalThis);
