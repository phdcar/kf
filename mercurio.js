// Mercúrio: massa líquida metálica em WebGL. Sem dependências.
// Superfície = soma de potenciais suaves (gotas e peças arredondadas); altura = raiz da soma acima do limiar.
// Não usa distância até a borda, por isso não cria facetas nas diagonais.
// uso: const m = Mercurio(canvas); m.quadro({pecas:[{x,y,w,h,r}], escuro:false, t:seg, alfa:1})  (x,y = centro; w,h = meia largura e meia altura; px de CSS)
(function (g) {
  const N = 16;
  const VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  const FS = `precision highp float;
uniform vec2 R;uniform float D,E,T,A;uniform vec4 B[${N}];uniform float Q[${N}];
// potencial de uma peça: 1 no miolo, cai a ~0,5 na borda; superelipse (Q = 2 gota, 5+ cartão)
float pot(vec2 p,vec4 b,float q){vec2 u=abs(p-b.xy)/max(b.zw,vec2(.5));float s=min(b.z,b.w);
 float e=pow(pow(u.x,q)+pow(u.y,q)+1e-6,1./q);           // 1 na borda
 float d=(e-1.)*s;                                       // px aproximados fora da borda
 return e<1.? .5+.5*(1.-e*e) : .5*exp(-d/ (6.+s*.10));}
float F(vec2 p){float f=0.;for(int i=0;i<${N};i++){if(B[i].z<=0.)continue;f+=pot(p,B[i],Q[i]);}return f;}
float H(vec2 p){float f=max((F(p)-.5)*2.,0.);return sqrt(1.-exp(-1.15*f))*1.12;}
vec3 amb(vec3 r,float esc){                               // estúdio: céu claro, horizonte nítido, chão, janela, toque coral
 float y=r.y;
 vec3 ceu=mix(vec3(.60,.64,.66),vec3(.98,.99,1.),smoothstep(.05,.85,y));
 vec3 chao=mix(vec3(.16,.18,.19),vec3(.74,.77,.75),smoothstep(-.12,-.95,y));
 vec3 c=mix(chao,ceu,smoothstep(-.05,.03,y));
 c=mix(c,vec3(.05,.06,.07),smoothstep(.16,.0,abs(y+.10))*.95);
 c=mix(c,vec3(.10,.11,.12),smoothstep(.10,.0,abs(y-.52+.10*r.x))*.55);
 float jan=smoothstep(.20,.14,abs(r.x+.42))*smoothstep(.20,.13,abs(y-.62));c=mix(c,vec3(1.35),jan);
 float cor=exp(-pow((r.x-.62)/.24,2.)-pow((y+.34)/.26,2.));c=mix(c,vec3(.94,.56,.44),cor*.75);
 if(esc>.5){c=pow(c,vec3(1.75))*.92+jan*.5;c+=vec3(.55,.24,.16)*cor*.30;}
 return c;}
void main(){vec2 p=vec2(gl_FragCoord.x,R.y-gl_FragCoord.y)/D;
 float f=F(p);float w=max(fwidthF(p),1e-4);float a=smoothstep(-w,w,f-.5);
 vec2 s=p-vec2(5.,9.);float som=smoothstep(.10,.62,F(s))*(E>.5?.55:.30);
 if(a<=0.){gl_FragColor=vec4(0.,0.,0.,som)*A;return;}
 float k=1.25;float h=H(p);
 vec2 gr=vec2(H(p+vec2(k,0.))-H(p-vec2(k,0.)),H(p+vec2(0.,k))-H(p-vec2(0.,k)))/(2.*k);
 // altura em px: gotas pequenas são mais abauladas; peças grandes continuam curvas
 vec3 n=normalize(vec3(-gr*ESC,1.));n.y=-n.y;
 vec3 v=vec3((p.x-R.x/D*.5)/R.x*D*.35,-(p.y-R.y/D*.5)/R.y*D*.35,1.);v=normalize(v);
 vec3 r=reflect(-v,n);r.xy+=.018*vec2(sin(p.y*.021+T*1.7),sin(p.x*.017-T*1.3));
 vec3 c=amb(normalize(vec3(r.x,r.y+.10,r.z)),E);
 float fr=pow(1.-clamp(n.z,0.,1.),3.);c=mix(c,vec3(E>.5?.75:.93),fr*.28);
 float bri=pow(max(dot(n,normalize(vec3(-.38,.55,.74))),0.),90.);c+=bri*1.1;
 gl_FragColor=mix(vec4(0.,0.,0.,som),vec4(min(c,1.),1.),a)*A;}`
  .replace('void main(){', 'float fwidthF(vec2 p){float e=.5/D;return .7*(abs(F(p+vec2(e,0.))-F(p-vec2(e,0.)))+abs(F(p+vec2(0.,e))-F(p-vec2(0.,e))));}\nvoid main(){').replace('ESC', '46.');
  g.Mercurio = function (cv) {
    const gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false }); if (!gl) return null;
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(o)); return o; };
    const P = gl.createProgram(); gl.attachShader(P, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(P, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(P); gl.useProgram(P);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.bindAttribLocation(P, 0, 'p'); gl.vertexAttribPointer(gl.getAttribLocation(P, 'p'), 2, gl.FLOAT, false, 0, 0);
    const u = n => gl.getUniformLocation(P, n), U = { R: u('R'), D: u('D'), E: u('E'), T: u('T'), A: u('A'), B: u('B'), Q: u('Q') };
    const b = new Float32Array(N * 4), q = new Float32Array(N);
    return { quadro({ pecas, escuro, t = 0, alfa = 1, dpr = Math.min(g.devicePixelRatio || 1, 2) }) {
      const w = Math.round(cv.clientWidth * dpr), h = Math.round(cv.clientHeight * dpr); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      gl.viewport(0, 0, w, h); b.fill(0); q.fill(2);
      pecas.slice(0, N).forEach((k, i) => { b.set([k.x, k.y, k.w, k.h], i * 4); q[i] = k.q || 2; });
      gl.uniform2f(U.R, w, h); gl.uniform1f(U.D, dpr); gl.uniform1f(U.E, escuro ? 1 : 0); gl.uniform1f(U.T, t); gl.uniform1f(U.A, alfa); gl.uniform4fv(U.B, b); gl.uniform1fv(U.Q, q);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3); } };
  };
})(window);
