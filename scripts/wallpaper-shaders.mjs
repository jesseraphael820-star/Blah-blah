/** Original procedural artwork. Each entry is the body of `vec3 scene(vec2 p, vec2 uv)`.
 *  p: aspect-corrected coords (y up, height = 2), uv: 0..1. */
export const common = `#version 300 es
precision highp float;
uniform vec2 uRes; uniform vec2 uTile; out vec4 o;
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; mat2 m=mat2(1.6,1.2,-1.2,1.6); for(int i=0;i<6;i++){ s+=a*noise(p); p=m*p; a*=.5; } return s; }
mat2 rot(float a){ float c=cos(a),s=sin(a); return mat2(c,-s,s,c); }
vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
`;
export const main = `
void main(){ vec3 c=vec3(0.); const int S=3;
  for(int i=0;i<S;i++) for(int j=0;j<S;j++){
    vec2 f=gl_FragCoord.xy+uTile+vec2(float(i)+.5,float(j)+.5)/float(S)-.5; vec2 uv=f/uRes; vec2 p=(f-.5*uRes)/(.5*uRes.y);
    c+=clamp(scene(p,uv),0.,1.); }
  c/=float(S*S); c+=(hash(gl_FragCoord.xy+uTile)-.5)*.014; o=vec4(c,1.); }
`;

export const scenes = {
  'aurora-glass': `
  // Twisting translucent ribbons: every ribbon is a stack of sheets whose half-width is
  // modulated by a twist angle, so folds collapse to bright caustic edges.
  vec3 scene(vec2 p, vec2 uv){
    vec3 col=mix(vec3(.004,.012,.032),vec3(.010,.036,.075),smoothstep(-1.,1.2,p.y+p.x*.25));
    col+=vec3(.00,.10,.13)*exp(-dot(p-vec2(.9,-.1),p-vec2(.9,-.1))*.9);
    col+=vec3(.07,.03,.17)*exp(-dot(p-vec2(-1.1,.5),p-vec2(-1.1,.5))*.8);
    vec2 q=rot(-.30)*p;
    for(int r=0;r<4;r++){
      float fr=float(r);
      for(int k=0;k<34;k++){
        float u=float(k)/33.;
        float x=q.x*(.80+.06*fr);
        float phase=fr*1.9+u*.95;
        float c=(-.42+fr*.27)+.36*sin(x*1.15+phase*.8+fr*.4)+.10*sin(x*2.3-phase+1.);
        float tw=x*1.35+phase*1.25+fr*.8;
        float w=(.40-.05*fr)*sin(tw);
        float lo=c-w, hi=c+w; float a=min(lo,hi), b=max(lo,hi);
        float t=clamp((q.y-a)/max(b-a,1e-3),0.,1.);
        float aa=.0022;
        float inside=smoothstep(a-aa,a+aa,q.y)*(1.-smoothstep(b-aa,b+aa,q.y));
        float edge=w>0.?t:1.-t;
        float facing=abs(cos(tw));
        float body=(.10+.90*pow(edge,2.6))*(.30+.70*facing);
        float thin=1./(1.+ (b-a)*4.);
        vec3 deep=vec3(.03,.13,.55), teal=vec3(.05,.72,.70), vio=vec3(.42,.18,.88), ice=vec3(.70,.95,1.);
        float m=clamp(.5+.38*sin(x*.9+fr*1.3+u*1.7),0.,1.);
        vec3 h=mix(deep,teal,m); h=mix(h,vio,smoothstep(.15,.95,.5+.5*sin(x*.75-1.7+fr*1.1-u)));
        h=mix(h,ice,pow(edge,14.)*.75);
        float fade=smoothstep(2.6,.7,abs(p.x-.15))*(.55+.45*smoothstep(-1.6,.6,p.x));
        col+=h*body*inside*thin*fade*.128*(1.-.12*fr);
      }
    }
    col*=1.-.30*smoothstep(.7,2.,length(p*vec2(.75,1.)));
    return pow(aces(col*1.3),vec3(.84));
  }`,
  'solar-horizon': `
  float ridge(float x,float s,float f){ return (fbm(vec2(x*f+s*7.3,s*3.1))-.5); }
  vec3 scene(vec2 p, vec2 uv){
    vec2 sun=vec2(.42,-.10); float d=length((p-sun)*vec2(.62,1.));
    vec3 col=mix(vec3(.62,.15,.16),vec3(.045,.014,.065),smoothstep(-.25,1.05,p.y+.05*fbm(p*2.)));
    col+=vec3(1.,.40,.12)*exp(-d*2.6)*1.15; col+=vec3(.85,.10,.32)*exp(-d*1.15)*.55;
    float bands=fbm(vec2(p.x*.7,p.y*5.+fbm(p*1.3)*1.2)); col+=vec3(.50,.12,.14)*pow(bands,3.)*smoothstep(1.,-.1,abs(p.y-.18))*1.0;
    float disc=smoothstep(.262,.258,length(p-sun-vec2(0,.10))); col=mix(col,vec3(1.6,.95,.52)*(1.-.35*smoothstep(.3,-.25,p.y-sun.y)),disc);
    for(int i=0;i<7;i++){ float f=float(i); float z=f/6.;
      float base=-.10-.145*f*(1.+.05*f);
      float sw=sin(p.x*(1.0+.12*f)+f*2.1)*(.05+.035*f)+ridge(p.x,f+1.,.65)*(.10+.05*f);
      float y=base+sw; float e=y-p.y; float m=smoothstep(-.0015,.0015,e);
      float light=exp(-abs(p.x-sun.x-.1*sin(f*1.7))*(.9+.18*f));
      vec3 body=mix(vec3(.34,.07,.13),vec3(.020,.009,.026),pow(z,.55));
      body+=vec3(1.0,.36,.16)*exp(-e*(26.-2.*f))*light*(.95-.60*z);
      body+=vec3(.55,.07,.24)*exp(-e*5.)*light*.30*(1.-z*.65);
      col=mix(col,body,m); }
    return pow(aces(col*1.05),vec3(.92));
  }`,
  'arctic-bloom': `
  // Overlapping porcelain petals painted back-to-front around an off-frame centre.
  vec3 scene(vec2 p, vec2 uv){
    vec3 col=mix(vec3(.70,.81,.90),vec3(.93,.965,.985),smoothstep(-1.,1.,p.y+.35*p.x));
    vec2 c=vec2(.55,-1.28);
    for(int ring=0;ring<4;ring++){ float R=float(ring);
      for(int i=0;i<11;i++){ float f=float(i);
        float ang=(f-5.)*.335+R*.17+.06*sin(f*2.+R); 
        vec2 q=rot(ang)*(p-c); float L=2.75-.52*R+.12*sin(f*1.7+R*2.);
        float v=q.y/L; float w=.46*(1.-.10*R)*pow(max(sin(3.14159*pow(clamp(v,0.,1.),1.45)),0.),.62);
        float x=q.x+.16*sin(v*2.7+f*.6)*v;
        float sd=w-abs(x); 
        float sh=smoothstep(-.20,.10,w-abs(x+.05))*smoothstep(0.,.25,v)*smoothstep(1.10,.86,v); col*=1.-.16*sh*vec3(1.,.72,.50);
        float m=smoothstep(0.,.004,sd)*step(0.,v)*step(v,1.);
        float n=x/max(w,.01);
        float shade=.5+.5*sin(n*1.5+.55-.35*sin(v*5.+f));
        vec3 a=vec3(.43,.60,.77), b=vec3(.985,.995,1.);
        vec3 pet=mix(a,b,pow(shade,.75)); pet=mix(pet,vec3(.80,.85,.97),.30*smoothstep(.1,.9,v)*smoothstep(-.2,-1.,n));
        pet=mix(vec3(.50,.68,.84),pet,smoothstep(-.05,.62,v+.08*R));
        pet+=.16*smoothstep(.030,0.,sd)*smoothstep(-.4,.9,n); 
        col=mix(col,pet,m*.97);
      } }
    col=mix(col,vec3(.90,.95,.985),.38*smoothstep(1.,-1.9,p.x));
    return clamp(col,0.,1.);
  }`,
  'midnight-circuit': `
  float seg(vec2 p,vec2 a,vec2 b){ vec2 pa=p-a,ba=b-a; return length(pa-ba*clamp(dot(pa,ba)/dot(ba,ba),0.,1.)); }
  vec3 scene(vec2 p, vec2 uv){
    vec3 col=mix(vec3(.006,.012,.034),vec3(.014,.034,.082),smoothstep(-1.,1.,p.y-.4*p.x));
    // stepped plates give the board its depth
    for(int i=0;i<5;i++){ float f=float(i); vec2 q=rot(.7854)*(p-vec2(-1.6+f*.62,.9-f*.38));
      float e=max(abs(q.x)-.62-.1*f,abs(q.y)-1.15)-.05; float m=smoothstep(.002,-.002,e);
      col*=1.-.42*exp(-max(e,0.)*7.)*(1.-m); col=mix(col,mix(vec3(.010,.023,.060),vec3(.022,.052,.118),smoothstep(-1.2,1.,q.y+q.x)),m*.86);
      col+=vec3(.10,.24,.46)*exp(-abs(e)*420.)*.34*smoothstep(-1.,1.,q.y); }
    // parallel traces with 45 degree jogs
    for(int g=0;g<5;g++){ float G=float(g);
      for(int k=0;k<9;k++){ float K=float(k); float id=G*9.+K; float h=hash(vec2(id*1.37,G+2.));
        float y0=-.92+G*.43+K*.030; float jog=-1.2+G*.55+h*.12+K*.030; float up=(mod(G,2.)<.5?1.:-1.)*(.24+.06*G);
        float endx=jog+abs(up)+.35+h*1.35;
        vec2 a=vec2(-2.2,y0),b=vec2(jog,y0),c=vec2(jog+abs(up),y0+up),d=vec2(endx,y0+up);
        float dist=min(seg(p,a,b),min(seg(p,b,c),seg(p,c,d)));
        float lit=step(.87,h); float flow=.35+.65*pow(.5+.5*sin(p.x*2.2+h*20.),3.);
        vec3 tint=mix(vec3(.16,.42,.95),vec3(.22,.85,.92),hash(vec2(id,4.)));
        col+=mix(vec3(.035,.075,.15),tint*flow*1.0,lit)*smoothstep(.0034,.0012,dist);
        col+=tint*lit*flow*(exp(-dist*60.)*.20+exp(-dist*11.)*.045);
        float nd=length(p-d); col+=mix(vec3(.05,.10,.19),tint*1.3,lit)*smoothstep(.0025,.0,abs(nd-.012)-.0018); col+=tint*lit*exp(-nd*24.)*.35;
      } }
    col+=vec3(.02,.07,.13)*exp(-length(p-vec2(.7,.1))*1.5);
    col*=1.-.42*smoothstep(.8,2.1,length(p*vec2(.8,1.)));
    return pow(aces(col*1.35),vec3(.88));
  }`,
  'emerald-wave': `
  float H(vec2 p){ p=rot(.45)*p; float w=.55*sin(p.y*1.1+.5)+.25*sin(p.x*.8+p.y*.6); 
    float a=p.x*1.55+w*1.5; return .30*sin(a)+.13*sin(a*2.+1.3+p.y*.7)+.05*sin(a*3.7-p.y*1.4)+.05*sin(p.y*2.+p.x); }
  vec3 scene(vec2 p, vec2 uv){
    float e=.002; p=p*1.75+vec2(.5,-.35); float h=H(p); vec3 n=normalize(vec3(H(p-vec2(e,0))-H(p+vec2(e,0)),H(p-vec2(0,e))-H(p+vec2(0,e)),2.*e*1.25));
    vec3 r=reflect(vec3(0,0,-1),n);
    float a=r.x*.8+r.y*.6; 
    vec3 env=mix(vec3(.004,.075,.066),vec3(.014,.34,.24),smoothstep(-.8,.75,a));
    env+=vec3(.30,.80,.56)*pow(smoothstep(.40,.96,a),3.)*.65;
    env+=vec3(.95,1.,.86)*pow(smoothstep(.86,1.,dot(r,normalize(vec3(.62,.55,.56)))),4.)*.75;
    env+=vec3(.85,.68,.32)*pow(smoothstep(.72,1.,dot(r,normalize(vec3(-.72,.32,.55)))),3.)*.30;
    env*=.50+.62*smoothstep(-.42,.42,h);
    env*=1.-.40*smoothstep(.7,2.1,length((uv-.5)*vec2(2.6,2.)));
    return pow(aces(env*1.25),vec3(.90));
  }`,
  'violet-nebula': `
  vec3 scene(vec2 p, vec2 uv){
    vec2 q=rot(.35)*p*1.05+vec2(4.6,1.0); vec2 w=vec2(fbm(q+vec2(1.7,9.2)),fbm(q+vec2(8.3,2.8)));
    vec2 v=vec2(fbm(q+2.2*w+vec2(3.1,1.4)),fbm(q+2.2*w+vec2(6.2,4.8))); float f=fbm(q*.9+2.4*v);
    float band=exp(-pow(dot(p,vec2(.34,.94))+.22*sin(p.x*1.6)+.05,2.)*2.2);
    vec3 col=vec3(.011,.008,.028);
    float dens=smoothstep(.26,.80,f)*band;
    col+=mix(vec3(.13,.045,.36),vec3(.55,.20,.62),smoothstep(.35,.8,v.x))*dens*1.25;
    col+=vec3(.95,.58,.72)*pow(dens,3.)*1.0; col+=vec3(.08,.20,.52)*smoothstep(.45,.85,w.y)*band*.55;
    col*=mix(1.,.30,smoothstep(.50,.72,fbm(q*2.1+v*1.7+9.))*band);
    for(int l=0;l<3;l++){ float s=26.+float(l)*30.; vec2 g=p*s; vec2 id=floor(g); float h=hash(id+float(l)*17.);
      if(h>.955){ vec2 c=vec2(hash(id+3.),hash(id+7.))*.6+.2; float d=length(fract(g)-c); float b=(h-.955)/.045;
        col+=mix(vec3(.72,.80,1.),vec3(1.,.86,.80),hash(id+1.))*exp(-d*d*(160.-70.*b))*(.12+.85*b*b); } }
    vec2 core=vec2(.52,.22); col+=vec3(.95,.65,.95)*exp(-length(p-core)*4.)*.30;
    col*=1.-.35*smoothstep(.8,2.1,length(p*vec2(.8,1.)));
    return pow(aces(col*1.2),vec3(.88));
  }`,
};
