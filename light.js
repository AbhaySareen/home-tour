/* ---------- the light engine ----------
   Each place was rendered in 3D as separate layers of light: the place at dusk, the projector's light where it lands,
   and what that light bounces onto. Mixing them here means anything drawn on the "wall" canvas is really projected. */
const $=i=>document.getElementById(i),el=(c,r=document)=>r.querySelector(c),all=(c,r=document)=>[...r.querySelectorAll(c)];
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),lerp=(a,b,t)=>a+(b-a)*t,smooth=x=>{x=clamp(x);return x*x*(3-2*x)},out3=x=>1-(1-clamp(x))**3;
const still=matchMedia('(prefers-reduced-motion:reduce)').matches;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const B64=id=>'img/'+id+'.webp';
const WALL={px:[1700,960]},PLATES={"agents-tall":{"quad":[[0.17312,0.35446],[1.30785,0.37203],[1.3402,0.73223],[0.15922,0.73633]],"aspect":1.7708333333333335,"w":1100,"h":1955,"base":"agents-tall"},"agents-wide":{"quad":[[0.17879,0.22188],[0.78736,0.30887],[0.80253,0.83441],[0.1582,0.85463]],"aspect":1.7708333333333335,"w":2000,"h":1250,"base":"agents-wide"}};
const pics={};const pic=id=>pics[id]??=(()=>{const i=new Image;i.src=B64(id);i.ready=i.decode().then(()=>i.ok=true,()=>{});return i})();
const VS=`#version 300 es
in vec2 p;out vec2 v;uniform vec4 crop;void main(){vec2 s=vec2(p.x*.5+.5,.5-p.y*.5);v=crop.xy+s*crop.zw;gl_Position=vec4(p,0,1);}`;
const FS=`#version 300 es
precision highp float;in vec2 v;out vec4 o;uniform sampler2D A,D,I,T;uniform mat3 H;uniform float amb,gain,alpha,dim;
vec3 dec(vec3 e){vec3 y=pow(e,vec3(2.2));return y/(1.004-y);}
vec3 lin(vec3 c){return pow(c,vec3(2.2));}
void main(){vec4 a=texture(A,v);vec3 q=H*vec3(v,1.);vec2 u=q.xy/q.z;
 vec2 e=smoothstep(vec2(0.),vec2(.004),u)*smoothstep(vec2(0.),vec2(.004),1.-u);
 vec3 t=lin(texture(T,u).rgb)*e.x*e.y;
 vec2 m=clamp(vec2(u.x,u.y>1.?2.-u.y:u.y),.02,.98);
 vec3 b=mix(lin(textureLod(T,vec2(.5),9.).rgb),lin(textureLod(T,m,5.).rgb),.62);
 vec3 dl=dec(texture(D,v).rgb);float cover=clamp(dl.g*1.6,0.,1.)*e.x*e.y;
 vec3 c=dec(a.rgb/max(a.a,.01))*amb*(1.-dim*(.18+.62*cover))+dl*t*gain+dec(texture(I,v).rgb)*b*gain*2.2;
 c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);c=pow(clamp(c,0.,1.),vec3(1./2.2));
 o=vec4(c*a.a,a.a)*alpha;}`;
const GLC=document.createElement('canvas'),gl=GLC.getContext('webgl2',{premultipliedAlpha:true,alpha:true,antialias:false,preserveDrawingBuffer:true});
let U={};
GLC.addEventListener('webglcontextlost',e=>e.preventDefault());GLC.addEventListener('webglcontextrestored',()=>location.reload());
if(gl){const sh=(t,s)=>{const x=gl.createShader(t);gl.shaderSource(x,s);gl.compileShader(x);if(!gl.getShaderParameter(x,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(x));return x};
 const p=gl.createProgram();gl.attachShader(p,sh(gl.VERTEX_SHADER,VS));gl.attachShader(p,sh(gl.FRAGMENT_SHADER,FS));gl.linkProgram(p);gl.useProgram(p);
 gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);const l=gl.getAttribLocation(p,'p');gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,2,gl.FLOAT,false,0,0);
 for(const n of['A','D','I','T','H','amb','gain','alpha','dim','crop'])U[n]=gl.getUniformLocation(p,n);['A','D','I','T'].forEach((n,i)=>gl.uniform1i(U[n],i));
 gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true)}
function tex(src,mip){const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,mip?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR);if(src)gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,src);if(mip)gl.generateMipmap(gl.TEXTURE_2D);return t}
/* square-to-photo mapping, inverted so the shader can ask "which bit of the wall is this pixel?" */
function homog(q){const[[x0,y0],[x1,y1],[x2,y2],[x3,y3]]=q,dx1=x1-x2,dx2=x3-x2,sx=x0-x1+x2-x3,dy1=y1-y2,dy2=y3-y2,sy=y0-y1+y2-y3,d=dx1*dy2-dx2*dy1,g=(sx*dy2-dx2*sy)/d,h=(dx1*sy-sx*dy1)/d;return[x1-x0+g*x1,x3-x0+h*x3,x0,y1-y0+g*y1,y3-y0+h*y3,y0,g,h,1]}
function inv(m){const[a,b,c,d,e,f,g,h,i]=m,A=e*i-f*h,B=c*h-b*i,C=b*f-c*e,D=a*A+d*B+g*C;return[A,B,C,f*g-d*i,a*i-c*g,c*d-a*f,d*h-e*g,b*g-a*h,a*e-b*d].map(x=>x/D)}
/* a plate is one viewpoint of the house */
const PL={};
function plate(name){if(PL[name])return PL[name];const m=PLATES[name]||PLATES[name.replace(/^\w+/,'agents')],P=PL[name]={m,ok:false,H:inv(homog(m.quad))},ids=['a','d','i'].map(k=>m.base+'_'+k);
 P.ready=Promise.all(ids.map(i=>pic(i).ready)).then(()=>{if(gl){P.t=ids.map(id=>tex(pic(id)));for(const id of ids)delete pics[id]/* the graphics card has its own copy now */}P.ok=true});return P}
/* one place on screen: which plate, and what is on the wall */
class Place{
 constructor(host,o={}){this.o=o;this.host=host;this.c=document.createElement('canvas');this.c.className='shot';this.c.setAttribute('aria-hidden','true');host.appendChild(this.c);this.x=this.c.getContext('2d');
  const W=WALL;this.w=document.createElement('canvas');this.w.width=W.px[0];this.w.height=W.px[1];this.g=this.w.getContext('2d');this.on=1;this.bright=1;this.amb=1;this.dirty=true;this.v=null;this.v2=null;this.m=0;
  this.ro=new ResizeObserver(()=>this.size());this.ro.observe(host);this.size()}
 size(){const w=this.host.clientWidth,h=this.host.clientHeight;if(!w||!h)return;const d=Math.min(devicePixelRatio||1,this.o.dpr||(w>900?1.35:2));this.c.width=Math.round(w*d);this.c.height=Math.round(h*d);this.tall=this.o.view?this.o.view=='tall':w/h<.95;this.dirty=true;this.tick&&this.tick()}
 name(v){return v+'-'+(this.tall?'tall':'wide')}
 crop(P){if(this.o.zoom){const h=homog(P.m.quad),pr=P.m.w/P.m.h,r=this.c.width/this.c.height,R=r>1.25?.99:.47,Q=[[.0,.0],[R,.0],[R,1.02],[.0,1.02]].map(([u,v])=>{const k=h[6]*u+h[7]*v+1;return[(h[0]*u+h[1]*v+h[2])/k,(h[3]*u+h[4]*v+h[5])/k]}),X=Q.map(q=>q[0]),Y=Q.map(q=>q[1]),a=Math.min(...X),b=Math.max(...X),c0=Math.min(...Y),c1=Math.max(...Y),k=1.06;let w=(b-a)*k,H=(c1-c0)*k,cx=(a+b)/2,cy=(c0+c1)/2;if(w*pr/H>r)H=w*pr/r;else w=H*r/pr;if(w>1){w=1;H=pr/r}if(H>1){H=1;w=r/pr}return[clamp(cx-w/2,0,1-w),clamp(cy-H/2,0,1-H),w,H]}
  const r=this.c.width/this.c.height,pr=P.m.w/P.m.h;return r>pr?[0,(1-pr/r)*(this.o.ay??.7),1,pr/r]:[(1-r/pr)*(P.m.ax??.5),0,r/pr,1]}
 /* where a spot on the wall lands on screen, 0..1 */
 spot(u,v){const P=plate(this.name(this.v)),h=homog(P.m.quad),k=h[6]*u+h[7]*v+1,c=this.crop(P);return[((h[0]*u+h[1]*v+h[2])/k-c[0])/c[2],((h[3]*u+h[4]*v+h[5])/k-c[1])/c[3]]}
 draw(){const P=this.v&&plate(this.name(this.v));if(!P||!P.ok)return P&&P.ready.then(()=>this.dirty=true),false;const W=this.c.width,H=this.c.height;if(!W)return false;
  if(!gl){this.x.drawImage(pic(P.m.base+'_a'),0,0,W,H);return true}
  if(GLC.width<W||GLC.height<H){GLC.width=Math.max(W,GLC.width);GLC.height=Math.max(H,GLC.height)}
  gl.viewport(0,0,W,H);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
  gl.activeTexture(gl.TEXTURE3);if(!this.tx)this.tx=tex(null,true);gl.bindTexture(gl.TEXTURE_2D,this.tx);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,this.w);gl.generateMipmap(gl.TEXTURE_2D);
  const one=(P,a)=>{P.t.forEach((t,i)=>{gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,t)});gl.uniformMatrix3fv(U.H,true,P.H);gl.uniform4fv(U.crop,this.crop(P));gl.uniform1f(U.amb,(P.m.amb||1)*this.amb);gl.uniform1f(U.gain,(P.m.gain||.5)*this.on*this.bright);gl.uniform1f(U.alpha,a);gl.uniform1f(U.dim,this.dim??0);gl.drawArrays(gl.TRIANGLES,0,3)};
  one(P,1);if(this.v2&&this.m>0){const Q=plate(this.name(this.v2));Q.ok&&one(Q,smooth(this.m))}
  this.x.clearRect(0,0,W,H);this.x.drawImage(GLC,0,GLC.height-H,W,H,0,0,W,H);this.c.classList.add('ok');return true}
}
