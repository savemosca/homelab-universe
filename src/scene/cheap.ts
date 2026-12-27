import * as THREE from 'three'

/**
 * Light detail works out light as matt paint does: no gloss, which on rough stone, wood and fur is hardly seen, and is
 * most of the work for each pixel. It is changed in the parts that every lit material is put together from, so that none
 * has to know. A material that is already in use stays as it is: call it before a canvas is made.
 */
const own = { pars: THREE.ShaderChunk.lights_physical_pars_fragment, main: THREE.ShaderChunk.lights_physical_fragment, begin: THREE.ShaderChunk.lights_fragment_begin }
const matt = {
  pars: /* glsl */ `
struct PhysicalMaterial { vec3 diffuseColor; };
void RE_Direct_Matt(const in IncidentLight directLight,const in vec3 geometryPosition,const in vec3 geometryNormal,const in vec3 geometryViewDir,const in vec3 geometryClearcoatNormal,const in PhysicalMaterial material,inout ReflectedLight reflectedLight){
  reflectedLight.directDiffuse+=saturate(dot(geometryNormal,directLight.direction))*directLight.color*BRDF_Lambert(material.diffuseColor);
}
void RE_IndirectDiffuse_Matt(const in vec3 irradiance,const in vec3 geometryPosition,const in vec3 geometryNormal,const in vec3 geometryViewDir,const in vec3 geometryClearcoatNormal,const in PhysicalMaterial material,inout ReflectedLight reflectedLight){
  reflectedLight.indirectDiffuse+=irradiance*BRDF_Lambert(material.diffuseColor);
}
#define RE_Direct RE_Direct_Matt
#define RE_IndirectDiffuse RE_IndirectDiffuse_Matt
`,
  // What metal takes from the colour it gives back as gloss, and there is none here.
  main: /* glsl */ `PhysicalMaterial material; material.diffuseColor=diffuseColor.rgb*(1.-.5*metalnessFactor);`,
  // Between these it prepares for the gloss.
  begin: own.begin.replace('#ifdef STANDARD', '#ifdef GLOSS'),
}
export function mattLight(on: boolean) {
  const { pars, main, begin } = on ? matt : own
  THREE.ShaderChunk.lights_physical_pars_fragment = pars
  THREE.ShaderChunk.lights_physical_fragment = main
  THREE.ShaderChunk.lights_fragment_begin = begin
}
