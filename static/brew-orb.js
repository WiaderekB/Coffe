import {orbMotion} from './brew-motion.js';

const {cos,sin,PI}=Math;

// Latitude and longitude are sampled once. The vertex shader displaces this
// mesh and computes local normals so highlights follow even the finest ripples.
export function sphere(columns=128,rows=80) {
  const vertices=new Float32Array((columns+1)*(rows+1)*3);
  const indices=new Uint16Array(columns*rows*6);
  let i=0,j=0;
  for(let row=0;row<=rows;row++) {
    const lat=PI*(row/rows-.5);
    for(let col=0;col<=columns;col++) {
      const lon=2*PI*col/columns;
      vertices[i++]=cos(lat)*cos(lon);
      vertices[i++]=sin(lat);
      vertices[i++]=cos(lat)*sin(lon);
      if (row===rows || col===columns) continue;
      const a=row*(columns+1)+col,b=a+columns+1;
      indices[j++]=a;indices[j++]=b;indices[j++]=a+1;
      indices[j++]=a+1;indices[j++]=b;indices[j++]=b+1;
    }
  }
  return {vertices,indices};
}

const vertex=`
  attribute vec3 point;
  uniform vec3 scale;
  uniform vec4 shape;
  uniform vec4 touch;
  uniform mediump vec2 water;
  uniform float t;
  varying mediump vec3 normal;
  varying mediump vec3 surface;
  varying mediump vec4 light;

  float ring(vec3 n) {
    // Chord distance keeps the wave on the curved surface, even at its rim.
    vec3 origin=vec3(touch.xy,sqrt(max(0.,1.-dot(touch.xy,touch.xy))));
    float dist=distance(n,origin);
    float fade=1.-touch.w;
    float crest=(dist-2.06*(1.-fade*fade))*5.8;
    return fade*exp(-crest*crest);
  }

  vec3 deform(vec3 n) {
    float x=n.x, y=n.y, z=n.z;
    float swell=.66*sin(3.2*x+1.6*y+.85*t)*cos(3.*y-1.17*t)
                +.55*sin(3.75*y+2.6*z+.94*t)*cos(2.8*x-.97*t);
    // Downward travelling waves, strongest at the silhouette.
    float wave=.74*sin(6.6*y+4.1*t+1.9*x+.64*z)
               +.32*sin(8.7*y+3.1*t-2.7*x+.96*z);
    vec2 lobe=vec2(x*(x*x-3.*y*y),y*(3.*x*x-y*y));
    float whirl=dot(lobe,vec2(cos(3.6*t),sin(3.6*t)));
    float edge=1.-z*z;
    float r=1.+shape.x*swell+shape.y*wave*(.06+.94*edge*edge)+shape.z*whirl;
    if (touch.w<1.) r+=.055*ring(n);
    if (touch.z>.001) {
      vec2 delta=n.xy-touch.xy;
      r-=touch.z*exp(-dot(delta,delta)*6.)*max(0.,z);
    }
    return vec3(x*(1.-shape.w*y)+water.y*.21*y,y,z)*r*scale;
  }
  void main() {
    vec3 n=point;
    surface=n;
    // Slowly drifting reflected light and the two ripples on the waterline.
    // Calculate these per vertex, keeping the small-screen fragment pass cheap.
    float azimuth=.31*sin(.81*t);
    vec2 axis=mix(vec2(cos(azimuth),sin(azimuth)),vec2(cos(2.35*t),sin(2.35*t)),shape.z/.073);
    float side=dot(n.xy,axis);
    light.x=.46*side+.31*n.z+.17*sin(3.2*n.y+.6*t)+.07*sin(1.31*t);
    light.y=.68*sin(4.3*n.x+3.2*t)+.32*sin(6.7*n.x-2.7*t+.82);
    light.z=.64*sin(.92*t)+.36*cos(t*1.63);
    light.w=touch.w<1. ? ring(n) : 0.;
    vec3 u=normalize(cross(n,abs(n.y)<.9?vec3(0.,1.,0.):vec3(1.,0.,0.)));
    vec3 v=cross(n,u);
    vec3 p=deform(n);
    vec3 a=deform(normalize(n+.003*u))-p;
    vec3 b=deform(normalize(n+.003*v))-p;
    normal=normalize(cross(a,b));
    gl_Position=vec4(p.xy,-p.z,1.);
  }`;

const fragment=`
  #ifdef GL_FRAGMENT_PRECISION_HIGH
  precision highp float;
  #else
  precision mediump float;
  #endif
  varying mediump vec3 normal;
  varying mediump vec3 surface;
  varying mediump vec4 light;
  uniform vec3 pigment;
  uniform mediump vec2 water;

  void main() {
    vec3 n=normalize(normal);
    vec3 room=vec3(.094,.153,.122);
    vec3 cream=vec3(1.,.992,.905);
    vec3 ink=pigment+.27*(pigment-vec3(dot(pigment,vec3(.3,.55,.15))));
    vec3 key=normalize(vec3(-.64+.13*light.z,.81,.65));
    float d=dot(n,key);
    float diffuse=smoothstep(-.61,.99,d);
    vec3 shade=ink*ink*.25+room*.55;
    vec3 lit=mix(ink,cream,.17);
    vec3 color=mix(shade,lit,diffuse);
    float facing=clamp(n.z,0.,1.);
    // Transmitted light curls under the drop. Keep the shadow side tinted
    // with the same coffee colour as the rest of the guide.
    float pool=smoothstep(.02,.85,light.x-.37*surface.y);
    color=mix(color,ink,.31*pool);
    float back=dot(n,normalize(vec3(.56,-.74,.19)));
    float band=abs(facing-.43-.055*light.z);
    float caustic=1.-smoothstep(.0,.255,band);
    color+=smoothstep(.06,.97,back)*(.085+.41*caustic)*mix(ink,cream,.32);
    float rim=1.-smoothstep(.0,.135,abs(facing-.265));
    color+=.22*rim*max(.0,-n.x+.22*n.y)*cream;
    if (water.x>-1.1) {
      // See a shallow ellipse of the liquid surface through the shell.
      float x=surface.x;
      float slope=water.y;
      float line=water.x*sqrt(1.+slope*slope)+x*slope+(.078+.13*abs(slope))*light.y;
      float depth=line-surface.y+light.w*.072;
      float span=(.122+.008*light.y)*surface.z;
      float front=depth-span;
      float top=smoothstep(-.085,.06,depth+span)*(1.-smoothstep(-.025,.071,front));
      float below=smoothstep(-.035,.084,front);
      float glint=1.-smoothstep(.0,.023,abs(front));
      float show=1.-smoothstep(.84,1.,abs(water.x));
      vec3 fluid=mix(color*.54,ink*ink,.32)+.28*ink*pool;
      fluid+=.23*caustic*ink*smoothstep(.15,.83,back);
      color=mix(color,fluid,below*(1.-smoothstep(.57,1.,water.x)));
      color=mix(color,mix(ink,cream,.54),(.48+.25*light.y)*top*show);
      color+=cream*glint*.41*show*(.52-.31*x-.2*light.y);
    }
    // A narrow curved reflection inside the soft light makes small changes
    // in the surface readable, even when the drop is barely moving.
    float highlight=clamp(dot(n,normalize(vec3(-.54+.09*light.z,.62,.61))),0.,1.);
    float silk=pow(highlight,13.);
    float stripe=abs(facing-.61-.035*light.z);
    float shine=pow(highlight,35.)*(1.-smoothstep(.008,.066,stripe));
    color=mix(color,cream,.38*silk+.61*shine);
    color=mix(color,cream,light.w*.36);
    float edge=pow(1.-facing,2.);
    color=mix(color,mix(room,pigment,.18),edge*(.48-.24*n.y));
    // Leave most edge smoothing to MSAA. Only feather the grazing angle.
    float coverage=.32+.68*smoothstep(0.,.103,facing);
    gl_FragColor=vec4(color*coverage,coverage);
  }`;

function renderer(gl) {
  const program=gl.createProgram();
  for(const [stage,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
    const shader=gl.createShader(stage);
    gl.shaderSource(shader,source);
    gl.compileShader(shader);
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  gl.useProgram(program);
  const {vertices,indices}=sphere();
  function buffer(type,data) {
    const id=gl.createBuffer();
    gl.bindBuffer(type,id);
    gl.bufferData(type,data,gl.STATIC_DRAW);
    return id;
  }
  const positions=buffer(gl.ARRAY_BUFFER,vertices),faces=buffer(gl.ELEMENT_ARRAY_BUFFER,indices);
  const point=gl.getAttribLocation(program,'point');
  gl.vertexAttribPointer(point,3,gl.FLOAT,false,0,0);
  gl.enableVertexAttribArray(point);
  gl.enable(gl.DEPTH_TEST);
  const location=name=>gl.getUniformLocation(program,name);
  const scale=location('scale'),shape=location('shape'),touch=location('touch'),pigment=location('pigment'),time=location('t');
  const water=location('water');
  return {
    resize() {gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);},
    draw(p,ink) {
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.uniform3f(scale,p.x,p.y,p.z);
      gl.uniform4f(shape,p.swell,p.wave,p.spin,p.taper);
      gl.uniform4f(touch,p.contactX,p.contactY,p.pressure,p.ripple);
      gl.uniform2f(water,p.level ?? -2,p.tilt);
      gl.uniform3fv(pigment,ink);
      gl.uniform1f(time,p.t);
      gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);
    },
    close() {
      gl.useProgram(null);
      gl.deleteBuffer(positions);
      gl.deleteBuffer(faces);
      gl.deleteProgram(program);
    }
  };
}

// Keep the same timing, shape and palette if WebGL is disabled.
function fallback(canvas) {
  const ctx=canvas.getContext('2d');
  return {
    draw(p,ink) {
      if (!ctx) return;
      const half=canvas.width/2;
      const {t,level,tilt}=p;
      ctx.setTransform(half,0,0,-half,half,half);
      ctx.clearRect(-1,-1,2,2);
      ctx.scale(p.x,p.y);
      ctx.beginPath();
      for(let i=0;i<144;i++) {
        const a=2*PI*i/144,x=cos(a),y=sin(a);
        const r=1+p.swell*sin(3*a-t)+p.wave*sin(8.7*y+4.3*t+2.7*x)+p.spin*cos(3*a-3.6*t);
        ctx.lineTo((x*(1-p.taper*y)+tilt*.21*y)*r,y*r);
      }
      const color=(shade,light=0)=>'rgb('+ink.map(v=>Math.round(255*(v*shade+light))).join(',')+')';
      const drift=.08*sin(t*.92);
      const gradient=ctx.createRadialGradient(-.5+drift,.59,0,-.09,.12,1.2);
      gradient.addColorStop(0,color(.55,.45));
      gradient.addColorStop(.37,color(1));
      gradient.addColorStop(.76,color(.48));
      gradient.addColorStop(.88,color(.83,.065));
      gradient.addColorStop(.97,color(.48));
      ctx.fillStyle=gradient;
      ctx.fill();
      ctx.save();
      ctx.clip();
      if (level!=null) {
        ctx.beginPath();
        for(let i=0;i<=64;i++) {
          const x=i/24-4/3;
          ctx.lineTo(x,level+tilt*x+.034*sin(4.3*x+3.2*t)-.09*(1-x*x));
        }
        ctx.lineTo(1.5,-1.5);ctx.lineTo(-1.5,-1.5);ctx.closePath();
        ctx.fillStyle='#18271f47';
        ctx.fill();
        ctx.strokeStyle='#fff9e68c';
        ctx.lineWidth=.024;
        ctx.stroke();
      }
      const shine=ctx.createRadialGradient(-.5+drift,.59,0,-.5+drift,.59,.32);
      shine.addColorStop(0,'#fffde8cd');
      shine.addColorStop(1,'#fffde800');
      ctx.beginPath();
      ctx.arc(0,0,.78-drift*.6,.5*PI,PI);
      ctx.lineWidth=.043;
      ctx.strokeStyle=shine;
      ctx.stroke();
      if (p.ripple<1 || p.pressure>.001) {
        const fade=1-p.ripple;
        const wave=ctx.createRadialGradient(p.contactX,p.contactY,0,p.contactX,p.contactY,.25+1.6*(1-fade*fade));
        wave.addColorStop(0,'rgba(24,39,31,'+p.pressure*3+')');
        wave.addColorStop(.65,'#fff9e600');
        wave.addColorStop(.82,'rgba(255,249,230,'+fade*.48+')');
        wave.addColorStop(1,'#fff9e600');
        ctx.fillStyle=wave;
        ctx.fillRect(-1.5,-1.5,3,3);
      }
      ctx.restore();
    },
    close(){}
  };
}

export function createOrb(canvas,shadow,light,accent) {
  const pigment=accent.match(/[a-f\d]{2}/gi).map(channel=>parseInt(channel,16)/255);
  const motion=orbMotion();
  let lastPose,material;
  // Sample the layout box, independent of the animated transform. Keep the
  // extra pixels on high-density phones without an unbounded GPU allocation.
  function resize() {
    const side=Math.min(1280,Math.round(canvas.clientWidth*Math.max(2,globalThis.devicePixelRatio || 1)));
    if (!side || side===canvas.width && side===canvas.height) return;
    canvas.width=canvas.height=side;
    material?.resize?.();
    if (lastPose) material.draw(lastPose,pigment);
  }
  resize();
  const gl=canvas.getContext('webgl',{antialias:true,alpha:true,powerPreference:'low-power'});
  material=gl && renderer(gl);
  function useFallback() {
    if (gl) {
      canvas.removeEventListener('webglcontextlost',useFallback);
      const replacement=canvas.cloneNode();
      canvas.replaceWith(replacement);
      canvas=replacement;
    }
    material=fallback(canvas);
    if (lastPose) material.draw(lastPose,pigment);
  }
  if (!material) useFallback();
  else {
    // A quick reopen can reuse a WebGL context sized for a different card.
    material.resize();
    canvas.addEventListener('webglcontextlost',useFallback);
  }
  const observer=typeof ResizeObserver==='function' ? new ResizeObserver(resize) : null;
  observer?.observe(canvas.parentElement);
  return {
    get held(){return motion.held;},
    pulse:motion.pulse,
    pull:motion.pull,
    release:motion.release,
    paint(now,state,still) {
      const p=motion.update(now,state,still);
      lastPose=p;
      const gap=Math.max(0,.425-p.y/2+p.lift);
      canvas.style.transform='translate('+p.offset*100+'%,'+(-p.lift*100)+'%)';
      light.style.transform='translate('+p.offset*35+'%,'+(-p.lift*31)+'%) scale('+(p.x+.28)+')';
      light.style.opacity=String(.145+p.pressure*.25+p.wave*.64);
      shadow.style.transform='translateX('+p.offset*86+'%) scale('+(p.x*1.22+gap)+','+(.8+gap*2.7)+')';
      shadow.style.opacity=String(.93*Math.exp(-gap*5));
      material.draw(p,pigment);
    },
    close() {
      observer?.disconnect();
      canvas.removeEventListener('webglcontextlost',useFallback);
      material.close();
    }
  };
}
