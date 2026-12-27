import { BVHShaderGLSL } from 'three-mesh-bvh'
import { windowsGlsl } from '../world.ts'

/** The tree of the library, but from any root and no further than `most`: many trees share its textures. */
const between = () => {
  const from = BVHShaderGLSL.bvh_ray_functions, cut = from.slice(from.indexOf('bool _bvhIntersectFirstHit('))
  const swaps: [string, string][] = [['bool _bvhIntersectFirstHit(', 'bool bvhFrom(uint root, float most,'], ['stack[ 0 ] = 0u;', 'stack[ 0 ] = root;'], ['float triangleDistance = INFINITY;', 'float triangleDistance = most;']]
  return swaps.reduce((s, [a, b]) => { if (!s.includes(a)) throw new Error(`three-mesh-bvh has changed: ${a}`); return s.replace(a, b) }, cut)
}

const head = /* glsl */ `
  precision highp isampler2D; precision highp usampler2D;
  #define BVH_STACK_DEPTH 32
  ${BVHShaderGLSL.common_functions}
  ${BVHShaderGLSL.bvh_struct_definitions}
  ${BVHShaderGLSL.bvh_ray_functions}
  uniform BVH uBvh; uniform sampler2D uPaint,uStuff; uniform float uReady,uOpen,uLift;
  uniform vec3 uSunDir,uSun,uAbove,uBelow;
  struct Hit { vec3 at; vec3 n; vec3 albedo; vec3 glow; float d; int kind; };
  /** Light from the sky, as the hemisphere light of the scene has it. */
  vec3 skyLight(vec3 n){return mix(uBelow,uAbove,.5*n.y+.5)*.31831;}
`
/** Casting rays at a `Traced` scene. Goes into the head of a fragment shader, with the uniforms of that scene. */
export const castGlsl = /* glsl */ `${head}
  ${windowsGlsl}
  vec3 sunFrom(vec3 o){return uSunDir;}
  bool blocked(vec3 o,vec3 d){
    uvec4 f; vec3 n,b; float side,dist;
    return bvhIntersectFirstHit(uBvh,o,d,f,n,b,side,dist);
  }
  /** What a ray meets. far: 0 draws each window, 1 only their light. */
  bool follow(vec3 o,vec3 d,float far,out Hit h){
    uvec4 f=uvec4(0u); vec3 n=vec3(0.,1.,0.),b=vec3(0.); float side=1.,dist=0.;
    h=Hit(o,n,vec3(0.),vec3(0.),INFINITY,0);
    if(!bvhIntersectFirstHit(uBvh,o,d,f,n,b,side,dist)) return false;
    vec4 paint=textureSampleBarycoord(uPaint,b,f.xyz);
    int row=int(paint.a+.5);
    vec4 a=texelFetch(uStuff,ivec2(0,row),0),e=texelFetch(uStuff,ivec2(1,row),0);
    h.at=o+d*dist; h.n=normalize(n); h.d=dist; h.kind=int(a.a+.5);
    h.albedo=a.rgb*paint.rgb;
    if(h.kind==1){
      vec4 roof=texelFetch(uStuff,ivec2(2,row),0),busy=texelFetch(uStuff,ivec2(3,row),0);
      if(h.n.y>.5) h.albedo=roof.rgb;
      else windows(h.at-texelFetch(uStuff,ivec2(4,row),0).xyz,h.n,busy.z,busy.x,busy.y,e.a,roof.a,e.rgb,far,h.albedo,h.glow);
    } else if(h.kind==2){ h.glow=h.albedo; h.albedo=vec3(0.); }
    else h.glow=e.rgb;
    return true;
  }
  /** What a surface looks like without asking further rays. */
  vec3 plainly(Hit h){return h.albedo*(uSun*.31831*max(dot(h.n,uSunDir),0.)+skyLight(h.n))+h.glow;}
`

/** The same for `Afloat`: one tree for each shape, and a list of where things are. */
export const afloatGlsl = /* glsl */ `${head}
  uniform sampler2D uBodies; uniform int uCount; uniform float uFar,uStar;
  ${between()}
  vec3 sunFrom(vec3 o){return uStar>.5?normalize(-o):uSunDir;}
  /** The nearest thing within that distance, or any if that is enough. */
  bool first(vec3 o,vec3 d,float most,bool any,inout uvec4 f,inout vec3 n,inout vec3 b,inout float dist,inout int row){
    bool found=false; float side=1.;
    for(int i=0;i<uCount;i++){
      vec4 ball=texelFetch(uBodies,ivec2(0,i),0); vec3 to=ball.xyz-o; float along=dot(to,d);
      if(dot(to,to)-along*along>ball.w*ball.w||along< -ball.w||along-ball.w>most) continue;
      vec4 x=texelFetch(uBodies,ivec2(1,i),0),y=texelFetch(uBodies,ivec2(2,i),0),z=texelFetch(uBodies,ivec2(3,i),0),p=vec4(o,1.);
      if(!bvhFrom(uint(texelFetch(uBodies,ivec2(4,i),0).x+.5),most,uBvh.position,uBvh.index,uBvh.bvhBounds,uBvh.bvhContents,vec3(dot(x,p),dot(y,p),dot(z,p)),vec3(dot(x.xyz,d),dot(y.xyz,d),dot(z.xyz,d)),f,n,b,side,dist)) continue;
      found=true; if(any) return true;
      most=dist; row=i; n=normalize(n.x*x.xyz+n.y*y.xyz+n.z*z.xyz);
    }
    return found;
  }
  bool blocked(vec3 o,vec3 d){uvec4 f=uvec4(0u); vec3 n=vec3(0.),b=vec3(0.); float dist=0.; int row=0; return first(o,d,uFar,true,f,n,b,dist,row);}
  bool follow(vec3 o,vec3 d,float far,out Hit h){
    uvec4 f=uvec4(0u); vec3 n=vec3(0.,1.,0.),b=vec3(0.); float dist=0.; int row=0;
    h=Hit(o,n,vec3(0.),vec3(0.),INFINITY,0);
    if(!first(o,d,far,false,f,n,b,dist,row)) return false;
    h.at=o+d*dist; h.n=n; h.d=dist;
    h.albedo=texelFetch(uStuff,ivec2(0,row),0).rgb*textureSampleBarycoord(uPaint,b,f.xyz).rgb; h.glow=texelFetch(uStuff,ivec2(1,row),0).rgb;
    return true;
  }
  vec3 plainly(Hit h){return h.albedo*(uSun*.31831*max(dot(h.n,sunFrom(h.at)),0.)+skyLight(h.n))+h.glow;}
`

/** Random numbers, other ones for each pixel and each frame. */
export const chanceGlsl = /* glsl */ `
  uvec4 seed;
  void sow(uvec2 at,uint n){seed=uvec4(at,n,at.x*1973u+at.y*9277u+n*26699u);}
  vec2 chance(){
    seed=seed*1664525u+1013904223u;
    seed.x+=seed.y*seed.w; seed.y+=seed.z*seed.x; seed.z+=seed.x*seed.y; seed.w+=seed.y*seed.z;
    seed^=seed>>16u;
    seed.x+=seed.y*seed.w; seed.y+=seed.z*seed.x; seed.z+=seed.x*seed.y; seed.w+=seed.y*seed.z;
    return vec2(seed.xy)*2.3283064365386963e-10;
  }
  mat3 basis(vec3 n){
    float s=n.z>=0.?1.:-1.,a=-1./(s+n.z),b=n.x*n.y*a;
    return mat3(vec3(1.+s*n.x*n.x*a,s*b,-s*n.x),vec3(b,s+n.y*n.y*a,-n.y),n);
  }
  /** More of them where a matt surface takes more light. */
  vec3 scattered(vec3 n,vec2 u){float r=sqrt(u.x),a=6.2831853*u.y;return normalize(basis(n)*vec3(r*cos(a),r*sin(a),sqrt(max(0.,1.-u.x))));}
  /** The sun and the moon are discs, so shadows are soft. Larger than the real ones: this is a model on a table. */
  vec3 towardsSun(vec3 sun,vec2 u){float r=.045*sqrt(u.x),a=6.2831853*u.y;return normalize(basis(sun)*vec3(r*cos(a),r*sin(a),1.));}
`

export const fullVertex = 'void main(){gl_Position=vec4(position.xy,0.,1.);}'
