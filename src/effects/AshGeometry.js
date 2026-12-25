import * as THREE from 'three';

// Star-shaped profiles, in angular order. A short radius cuts a notch
// without overlapping neighbouring triangles. Dimensions are relative to size.
const profiles = [
  [.58,.37,.52,.43,.55],
  [.53,.49,.25,.56,.45,.36],
  [.58,.35,.51,.42,.54,.24,.48],
  [.47,.56,.31,.49,.57,.37,.52,.26],
  [.56,.39,.25,.52,.41,.58,.28,.46,.42],
];

function makeFlake(radii, variant, capacity) {
  const vertices = [0,.042,0], colors = [.72,.69,.66], indices = [];
  const n = radii.length;
  const rim = radii.map((radius,i) => {
    const angle = (i+.14*Math.sin(4*i+variant))*2*Math.PI/n;
    return [radius*Math.cos(angle), radius*Math.sin(angle)];
  });
  // Normalize projected area so changing the outline does not change the
  // amount of paper represented by a shard. The inner ring follows its fold.
  let area=0;
  for (let i=0;i<n;i++) {
    const [x,z]=rim[i], [u,v]=rim[(i+1)%n];
    area += (x*v-z*u)/2;
  }
  const scale = Math.sqrt(.62/area);
  for (let i=0;i<n;i++) {
    const x=rim[i][0]*scale, z=rim[i][1]*scale;
    const across=x*Math.cos(variant)+z*Math.sin(variant);
    const curl=.36*across*across;
    const crease=.5+.5*Math.sin(i*3.2+variant);
    vertices.push(.52*x,.023+curl*.25+.043*crease,.52*z,
                  x,curl+.026*(1-crease),z);
    const mid=.63+.31*crease;
    const edge=.42+.44*(1-crease);
    colors.push(mid,mid*.99,mid*.96,edge,edge,edge);
    const a=1+2*i, b=1+2*((i+1)%n);
    indices.push(0,b,a, a,b,b+1, a,b+1,a+1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  const material = new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide});
  const mesh = new THREE.InstancedMesh(geometry,material,capacity);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled=false;
  mesh.count=0;
  return mesh;
}

export function createAshMeshes(capacity) {
  const slots=Math.ceil(capacity/profiles.length);
  return profiles.map((radii,i)=>makeFlake(radii,i,slots));
}
