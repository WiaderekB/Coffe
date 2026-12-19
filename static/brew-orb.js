// Orthographic view of a soft, deformable sphere. All dimensions are relative
// to the viewport radius. Damping keeps the surface continuous between steps.
const {cos,sin,PI}=Math;
export function pose(mode,t,progress) {
  const breath=sin(t*1.6);
  let size=.744+.031*breath, width=1,height=1, swell=.035, wave=0, spin=0, taper=0;
  switch (mode) {
    case 'ready': case 'done':
      // Settle a little more weight near the base.
      taper=.052;
      width=1.02;
      height=.975;
      if (mode==='done') {size=.76+.013*breath;swell=.012;}
      break;
    case 'countdown':
      size=.79-.19*progress;
      break;
    case 'pour': case 'dilute':
      size=.61+.17*progress;
      width=.94;
      height=1.045;
      taper=.15;
      wave=.071;
      break;
    case 'wait':
      size=.63+.046*sin(t*1.24);
      swell=.019;
      break;
    case 'stir':
      size=.73;
      spin=.095;
      break;
    case 'press':
      size=.74;
      height=1.045-.47*progress;
      width=.84+.34*progress;
      break;
    case 'filter':
      size=.78-.18*progress;
      wave=.04;
      break;
    case 'paused':
      size=.64;
      swell=0;
      break;
  }
  return {x:size*width,y:size*height,z:size,swell,wave,spin,taper};
}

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
  uniform vec3 touch;
  uniform float t;
  varying mediump vec3 normal;
  varying mediump vec2 surface;

  vec3 deform(vec3 n) {
    float x=n.x, y=n.y, z=n.z;
    float swell=.66*sin(3.2*x+1.6*y+.85*t)*cos(3.*y-1.17*t)
                +.55*sin(3.75*y+2.6*z+.94*t)*cos(2.8*x-.97*t);
    // Downward travelling waves, strongest at the silhouette.
    float wave=.77*sin(7.7*y+4.3*t+1.9*x+.64*z)
               +.33*sin(9.4*y+3.1*t-3.1*x+.96*z)
               +.19*cos(8.*x+1.7*t-1.6*y);
    vec2 lobe=vec2(x*(x*x-3.*y*y),y*(3.*x*x-y*y));
    float whirl=dot(lobe,vec2(cos(3.6*t),sin(3.6*t)));
    float edge=1.-z*z;
    float r=1.+shape.x*swell+shape.y*wave*(.06+.94*edge*edge)+shape.z*whirl;
    vec2 delta=n.xy-touch.xy;
    r-=touch.z*exp(-dot(delta,delta)*6.)*max(z,0.);
    return vec3(x*(1.-shape.w*y),y,z)*r*scale;
  }
  void main() {
    vec3 n=point;
    surface=n.xy;
    vec3 u=normalize(cross(n,abs(n.y)<.9?vec3(0.,1.,0.):vec3(1.,0.,0.)));
    vec3 v=cross(n,u);
    vec3 p=deform(n);
    vec3 a=deform(normalize(n+.003*u))-p;
    vec3 b=deform(normalize(n+.003*v))-p;
    normal=normalize(cross(a,b));
    gl_Position=vec4(p.xy,-p.z,1.);
  }`;

const fragment=`
  precision mediump float;
  varying mediump vec3 normal;
  varying mediump vec2 surface;
  uniform vec3 pigment;
  uniform vec2 water;

  void main() {
    vec3 n=normalize(normal);
    vec3 key=normalize(vec3(-.69,.88,.67));
    float d=dot(n,key);
    float diffuse=smoothstep(-.66,.94,d);
    vec3 shade=pigment*pigment*.48+vec3(.026,.045,.031);
    vec3 lit=mix(pigment,vec3(1.,.992,.89),.2);
    vec3 color=mix(shade,lit,diffuse);
    // Broad key, coloured bounce from the floor and a darker reflection
    // of the surrounding green at grazing angles.
    float satin=pow(max(0.,dot(n,normalize(vec3(-.51,.64,.65)))),16.);
    color=mix(color,vec3(1.,.996,.92),.39*satin);
    vec3 room=vec3(.094,.153,.122);
    float bounce=max(0.,dot(n,normalize(vec3(.55,-.84,-.16))));
    color+=bounce*bounce*(.33*pigment+.54*room);
    float facing=clamp(n.z,0.,1.);
    float edge=pow(1.-facing,2.4);
    color=mix(color,mix(room,pigment,.23),edge*(.57-.26*n.y));
    if (water.x>-1.2) {
      float depth=water.x-surface.y+.033*sin(5.*surface.x+water.y)+.035*surface.x*surface.x;
      color*=1.-.14*smoothstep(-.07,.15,depth);
      color+=.09*(1.-smoothstep(0.,.068,abs(depth)));
    }
    // Premultiplied alpha blends the last few pixels with the light behind it.
    float coverage=.18+.82*smoothstep(0.,.245,facing);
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
    draw(p,t,ink,look) {
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.uniform3f(scale,p.x,p.y,p.z);
      gl.uniform4f(shape,p.swell,p.wave,p.spin,p.taper);
      gl.uniform3f(touch,look.x,look.y,look.pressure);
      gl.uniform2f(water,look.level,t*3.1);
      gl.uniform3fv(pigment,ink);
      gl.uniform1f(time,t);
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
    draw(p,t,ink,look) {
      if (!ctx) return;
      const half=canvas.width/2;
      ctx.setTransform(half,0,0,-half,half,half);
      ctx.clearRect(-1,-1,2,2);
      ctx.scale(p.x,p.y);
      ctx.beginPath();
      for(let i=0;i<144;i++) {
        const a=2*PI*i/144,x=cos(a),y=sin(a);
        const r=1+p.swell*sin(3*a-t)+p.wave*sin(8.7*y+4.3*t+2.7*x)+p.spin*cos(3*a-3.6*t);
        ctx.lineTo(x*r*(1-p.taper*y),y*r);
      }
      const color=(shade,light=0)=>'rgb('+ink.map(v=>Math.round(255*(v*shade+light))).join(',')+')';
      const gradient=ctx.createRadialGradient(-.46,.54,0,-.12,.15,1.3);
      gradient.addColorStop(0,color(.45,.55));
      gradient.addColorStop(.43,color(1));
      gradient.addColorStop(.82,color(.47));
      gradient.addColorStop(1,color(.47,.08));
      ctx.fillStyle=gradient;
      ctx.fill();
      ctx.save();
      ctx.clip();
      if (look.level>-1.2) {
        const water=ctx.createLinearGradient(0,look.level-.13,0,look.level+.08);
        water.addColorStop(0,'#18271f24');
        water.addColorStop(.65,'#ffffff14');
        water.addColorStop(1,'#ffffff00');
        ctx.fillStyle=water;
        ctx.fillRect(-1.5,-1.5,3,3);
      }
      ctx.restore();
    },
    close(){}
  };
}

// Drag only the drawing, leaving the hit target and brew clock in place.
// Bound the integration step to keep the rebound stable on slower phones.
export function spring(axis,target,dt) {
  while (dt>0) {
    const h=Math.min(dt,1/120);
    axis.speed+=((target-axis.value)*255-axis.speed*16)*h;
    axis.value+=axis.speed*h;
    dt-=h;
  }
}

export function createOrb(canvas,shadow,light,accent) {
  const gl=canvas.getContext('webgl',{antialias:true,alpha:true,powerPreference:'low-power'});
  let material=gl && renderer(gl);
  function useFallback() {
    if (gl) {
      canvas.removeEventListener('webglcontextlost',useFallback);
      const replacement=canvas.cloneNode();
      canvas.replaceWith(replacement);
      canvas=replacement;
    }
    material=fallback(canvas);
  }
  if (!material) useFallback();
  else canvas.addEventListener('webglcontextlost',useFallback);
  const pigment=accent.match(/[a-f\d]{2}/gi).map(channel=>parseInt(channel,16)/255);
  const current=pose('ready',0,0);
  const horizontal={value:0,speed:0},vertical={value:0,speed:0},compression={value:0,speed:0};
  const look={x:0,y:0,pressure:0,level:-2};
  let last=0,time=0,mode='',age=0,held=false;
  let dragX=0,dragY=0,originX=0,originY=0,travel=0;
  function bounce(strength) {
    vertical.speed=Math.max(-2.8,vertical.speed-strength);
    compression.speed=Math.min(3,compression.speed+strength);
  }
  return {
    get held(){return held;},
    pulse(){bounce(.98);},
    pull(dx,dy) {
      if (!held) {originX=dx;originY=dy;travel=0;}
      travel=Math.max(travel,Math.hypot(dx-originX,dy-originY));
      held=true;
      const scale=1/Math.max(1,Math.hypot(dx,dy)*2);
      dragX=dx*scale;
      dragY=dy*scale;
      look.x=2*dragX/current.x;
      look.y=-2*dragY/current.y;
    },
    release() {
      held=false;
      // A tap gives a hop. A drag retains both velocity components on release.
      if (travel<.045) bounce(2);
      travel=0;
    },
    paint(now,state,still) {
      const dt=Math.max(0,Math.min(.08,(now-last)/1000));
      last=now;
      const next=state.paused ? 'paused' : state.phase==='running' ? state.step.action : state.phase;
      if (mode!==next) {
        mode=next;
        age=0;
        if (mode==='done') bounce(2.6);
        else if (mode!=='countdown') compression.speed+=.74;
      }
      if (!still && !state.paused) {time+=dt;age+=dt;}
      const t=still ? 0 : time;
      const target=pose(mode,t,(still || state.remaining==null) ? .5 : state.progress);
      const k=still ? 1 : 1-Math.exp(-dt*9);
      for (const key in current) current[key]+=(target[key]-current[key])*k;
      if (still) {
        for (const axis of [horizontal,vertical,compression]) axis.value=axis.speed=0;
      } else {
        // A little anticipation and a soft double lift while waiting for Start.
        const beat=mode==='ready' && !held ? age%8.6 : -1;
        const bump=(center,width)=>Math.exp(-(((beat-center)/width)**2));
        const dip=bump(.65,.12),hop=bump(.93,.14)+.38*bump(1.37,.11);
        spring(horizontal,held ? dragX*.32 : .011*hop,dt);
        spring(vertical,held ? dragY*.22 : .025*dip-.066*hop,dt);
        spring(compression,held ? .067 : .075*dip-.045*hop,dt);
      }
      const lift=.014*sin(t*1.6)-vertical.value;
      const squash=Math.max(-.075,Math.min(.11,compression.value));
      const height=current.y*(1-squash),width=current.x*(1+squash);
      const gap=Math.max(0,.425-height/2+lift);
      canvas.style.transform='translate('+horizontal.value*100+'%,'+(-lift*100)+'%)';
      light.style.transform='translate('+horizontal.value*35+'%,'+(-lift*31)+'%) scale('+(width+.28)+')';
      light.style.opacity=String(.145+look.pressure*.25+(mode==='pour' ? current.wave*.4 : 0));
      shadow.style.transform='translateX('+horizontal.value*86+'%) scale('+(width*1.22+gap)+','+(.8+gap*2.7)+')';
      shadow.style.opacity=String(.83*Math.exp(-gap*6));

      look.pressure+=((held && !still ? .15 : 0)-look.pressure)*k;
      const filling=(mode==='pour' || mode==='dilute') && state.remaining!=null;
      look.level=filling && !still ? 2.26*state.progress-1.13 : -2;
      material.draw({...current,x:width,y:height},t,pigment,look);
    },
    close() {
      canvas.removeEventListener('webglcontextlost',useFallback);
      material.close();
    }
  };
}
