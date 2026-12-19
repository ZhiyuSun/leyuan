import * as T from 'three';

const {sin, cos, PI} = Math;
const cream = 0xeae4d7, ink = 0x201c1a, denim = 0x374b60, coral = 0xac382b;
const aqua = 0x326964, lemon = 0xcf8f32, violet = 0x716978, pink = 0xcc8b74;
const peach = 0xefbd91, bronze = 0xba7857, umber = 0x39241c;

function joint(parent, x = 0, y = 0, z = 0) {
  const node = new T.Object3D();
  node.position.set(x, y, z);
  parent.add(node);
  return node;
}

// A fixed directional shadow map would leave shadows behind moving feet.
// Use a soft contact patch plus a longer patch along the sunset direction.
function shadows() {
  const pixels = new Uint8Array(64 * 64 * 4).fill(255);
  for (let i = 0; i < 4096; i++) {
    const d = Math.hypot((i % 64) - 31.5, (i >> 6) - 31.5) / 32;
    pixels[4*i + 3] = 255 * Math.min(1, Math.max(0, 1 - d*d) * 1.4);
  }
  const map = new T.DataTexture(pixels, 64, 64);
  map.magFilter = map.minFilter = T.LinearFilter;
  map.needsUpdate = true;
  return new T.MeshBasicMaterial({map, transparent: true, opacity: .37, depthWrite: false});
}

// Each walker eases to a stop and turns on the spot. Distance, rather than
// elapsed time, sets the stride so the planted foot tracks the pavement.
function stroll(t, [near, far, seconds, offset], scale, base, body) {
  const leg = seconds + 3.2;
  const u = (t + offset) % (2 * leg);
  const backward = u >= leg;
  const elapsed = u % leg;
  const travel = Math.min(elapsed, seconds);
  const vel = Math.min(travel, seconds - travel, 1);
  const path = travel < 1 ? travel ** 2 / 2 :
    travel > seconds - 1 ? seconds - 1 - vel ** 2 / 2 : travel - .5;
  const distance = (near - far) * path / (seconds - 1);
  const turn = T.MathUtils.smootherstep(elapsed - seconds, .9, 3);
  body.rotation.y = (backward ? 0 : PI) + PI * turn;
  base.position.z = backward ? far + distance : near - distance;
  return { phase: distance / (.72 * scale), stride: vel };
}

export function makeGuests(scene, station, orbit) {
  const ground=makeCrowd(scene);
  const passengers=makeCrowd(station,'station');
  const spectators=makeCrowd(orbit,'orbit');
  return (t,camera)=>{
    ground(t);
    if(camera.position.distanceTo(orbit.position)<80)spectators(t);
    if(camera.position.distanceTo(station.position)<65)passengers(t);
  };
}

function makeCrowd(scene,location) {
  const boarding=location==='station',plaza=location==='orbit';
  const root = new T.Group();
  const batches = new Map();
  const round = new T.SphereGeometry(1, 12, 8);
  const bead = new T.SphereGeometry(1, 8, 4);
  const tube = new T.CylinderGeometry(1, 1, 1, 8);
  const flared = new T.CylinderGeometry(.67, 1, 1, 12);
  const shade = new T.PlaneGeometry().rotateX(-PI / 2);
  const lit = new T.MeshLambertMaterial();
  const stamp = new T.Object3D();
  function piece(anchor, geo, color, x, y, z, w, h = w, d = w, rx = 0, ry = 0, rz = 0) {
    stamp.position.set(x, y, z);
    stamp.rotation.set(rx, ry, rz);
    stamp.scale.set(w, h, d);
    stamp.updateMatrix();
    if (!batches.has(geo)) batches.set(geo, []);
    batches.get(geo).push({ anchor, color, local: stamp.matrix.clone() });
  }

  const actors = [];
  function person(x, z, yaw, scale, skin, hair, shirt, pants, options = {}) {
    const { hat, buns, skirt, bag, balloon, wave, walk } = options;
    const seed = actors.length * 2.41;
    const base = joint(root, x, options.floor??(boarding?.285:0), z);
    base.scale.setScalar(scale);
    const body = joint(base);
    body.rotation.y = yaw;
    const pelvis = joint(body);
    const chest = joint(pelvis);
    const head = joint(chest, 0, .673, .022);
    // Heads are 22–26 cm high. Vary proportions slightly with age.
    head.scale.set(.347,.464,.449).multiplyScalar(scale<.9?1.18:1);
    const legLength=.412, longPants=!skirt&&pants!==violet;
    piece(base, shade, 0x262222, 0, .012, 0, .94, 1, .61);
    if(!boarding&&!options.floor)piece(base, shade, 0x554336, -.26, .009, 1.26, 3.6, 1, .57, 0, 1.36);
    piece(chest, round, shirt, 0, .329, 0, .204, .199, .123);
    piece(chest, tube, shirt, 0, .196, 0, .176, .379, .12);
    piece(chest, tube, shirt, 0, .039, 0, .181, .08, .126);
    piece(chest, tube, skin, 0, .526, 0, .062, .137, .065);
    piece(chest, bead, shirt, 0, .488, 0, .092, .034, .087);
    piece(chest, bead, pants, 0, -.018, 0, .174, .103, .12);
    if (skirt) {
      piece(chest, flared, pants, 0, .004, 0, .276, .268, .216);
      piece(chest, tube, cream, 0, -.118, 0, .275, .025, .216);
    }
    if (bag) {
      piece(chest, round, bag, 0, .242, -.156, .178, .218, .113);
      piece(chest, bead, lemon, 0, .169, -.236, .117, .079, .052);
      for (const side of [-1, 1])
        piece(chest, bead, bag, .128 * side, .30, .10, .028, .16, .043, -.27);
    }

    // The face looks along local +Z. Rounded bangs, two different hair
    // silhouettes and little peaks on the caps remain visible from above.
    piece(head, round, skin, 0, .012, 0, .26, .242, .237);
    piece(head, bead, skin, 0, -.082, .067, .215, .17, .176);
    piece(head, bead, skin, 0, -.053, .235, .039, .049, .053);
    piece(head, round, hair, 0, .085, -.053, .279, .225, .25, -.23);
    piece(head, bead, hair, -.087, .143, .159, .185, .079, .091, 0, 0, .31);
    piece(head, bead, hair, .146, .124, .153, .098, .063, .068, 0, 0, -.57);
    piece(head, bead, 0x773e31, 0, -.141, .222, .061, .007, .009);
    for (const s of [-1, 1]) {
      piece(head, bead, skin, s*.253, -.03, 0, .053, .064, .042);
      piece(head, bead, hair, s*.237, .063, .055, .035, .088, .056);
      piece(head, bead, ink, s*.094, -.005, .22, .039, .009, .013);
      piece(head, bead, hair, s*.098, .031, .222, .054, .011, .012);
      if (buns) {
        piece(head, bead, shirt, s*.192, .179, -.079, .111);
        piece(head, round, hair, s*.247, .196, -.097, .109, .116, .114);
      }
    }
    if (hat) {
      piece(head, round, hat, 0, .193, -.015, .283, .156, .265);
      piece(head, bead, hat, 0, .157, .191, .257, .025, .176, .09);
      piece(head, bead, cream, 0, .246, .23, .052, .05, .021, .39);
      piece(head, bead, cream, 0, .347, -.017, .032, .021, .032);
    }

    let float;
    if (balloon) {
      float = joint(root);
      piece(float, tube, cream, 0, .51, 0, .008, 1.02, .008);
      piece(float, flared, balloon, 0, 1.03, 0, .034, .067, .033);
      piece(float, round, balloon, 0, 1.326, 0, .234, .294, .234);
      piece(float, bead, 0xffeddb, -.108, 1.465, .175, .041, .066, .012, -.45, -.55, -.33);
    }
    const limbs = [-1, 1].map(s => {
      const arm = joint(chest, s*.191, .433);
      const elbow = joint(arm, 0, -.292);
      const hand = joint(elbow, 0, -.292);
      piece(arm, round, shirt, 0, -.057, 0, .067, .112, .078);
      piece(arm, tube, shirt, 0, -.118, 0, .064, .13, .072);
      piece(arm, tube, skin, 0, -.236, 0, .041, .138, .043);
      piece(elbow, round, skin, 0, -.048, 0, .042, .107, .044);
      piece(elbow, tube, skin, 0, -.161, 0, .032, .189, .034);
      piece(hand, bead, skin, 0, 0, 0, .031, .081, .043);
      piece(hand, bead, skin, -s*.022, .01, .03, .016, .042, .021);
      const thigh = joint(pelvis, .091*s);
      const knee = joint(thigh, 0, -legLength);
      const foot = joint(knee, 0, -legLength);
      const lower=longPants?pants:skin;
      piece(thigh, tube, lower, 0, -.295, 0, .066, .219, .073);
      piece(thigh, round, skirt?skin:pants, 0, -.153, 0, .087, .23, .11);
      if(!skirt)piece(thigh, tube, pants, 0, -.169, 0, .085, .29, .095);
      piece(knee, bead, lower, 0, 0, 0, .065, .061, .072);
      piece(knee, round, lower, 0, -.118, -.014, .064, .16, .074);
      piece(knee, flared, lower, 0, -.205, 0, .064, .412, .072, PI);
      piece(knee, tube, longPants?pants:cream, 0, -.358, 0, .055, .137, .059);
      piece(foot, bead, cream, 0, -.056, .064, .064, .026, .143);
      piece(foot, bead, hat || ink, 0, -.026, .055, .063, .054, .139);
      return { s, arm, elbow, hand, thigh, knee, foot };
    });

    actors.push(t => {
      const idle = sin(1.9*t + seed);
      const {phase, stride} = walk ? stroll(t, walk, scale, base, body) : {phase:0, stride:0};
      pelvis.position.y = .896 + .005*idle - stride*(.042 + .012*cos(4*PI*phase));
      chest.rotation.y = stride * .105*cos(2*PI*phase) + .057*idle;
      chest.rotation.z = .025*sin(t + seed);
      head.rotation.set((wave ? -.15 : 0) + .049*sin(1.63*t + seed), .28*sin(.85*t + seed), .057*idle);
      for (const {s, arm, elbow, hand, thigh, knee, foot} of limbs) {
        const u = (phase + (s < 0 ? .5 : 0)) % 1;
        const swing = Math.max(0, 2*u - 1);
        const dz = stride * (u < .5 ? .18 - .72*u : .36*swing - .18 - .114*sin(2*PI*swing));
        const dy = pelvis.position.y - .08 - stride * .101*sin(PI*swing)**2;
        // Solve two equal length leg segments for the desired ankle point.
        const bend = Math.acos(Math.min(1, Math.hypot(dy, dz)/(2*legLength)));
        thigh.rotation.x = -Math.atan2(dz, dy) - bend;
        knee.rotation.x = 2*bend;
        foot.rotation.x = -thigh.rotation.x - knee.rotation.x;
        arm.rotation.set(dz*1.9 + .12, 0, s*(.114 + .033*idle));
        elbow.rotation.set(-.3 + .09*idle, 0, 0);
        if (s < 0 && wave) {
          arm.rotation.set(-.29, 0, -1.18);
          elbow.rotation.set(-.35, 0, -1.52 + .35*sin(t*5.4));
        }
        if (s > 0 && float) {
          arm.rotation.set(-.28, 0, .36);
          elbow.rotation.set(-1.42, 0, .19);
          hand.getWorldPosition(float.position);
          float.rotation.set(.12*cos(t + seed), 0, -.142 + .087*sin(1.37*t + seed));
        }
      }
    });
  }

  if(plaza){
    // Spectators behind the perimeter fence and the two platform attendants.
    person(11.99,1.4,-1.61,1.04,bronze,ink,aqua,denim,{floor:2.28,hat:lemon});
    person(-11.4,-1.81,1.42,1.02,peach,umber,aqua,denim,{floor:2.28,hat:lemon});
    person(-7.45,-23.4,.43,.98,bronze,ink,coral,ink,{wave:true});
    person(-8.36,-23.8,.26,1.03,peach,umber,cream,denim,{hat:aqua});
    person(8.54,-24,-.72,.96,peach,ink,lemon,denim,{buns:true});
    person(9.3,-23.35,-.41,1.03,bronze,umber,cream,ink,{bag:violet});
    person(20.4,10.7,-1.83,1.01,bronze,ink,lemon,ink,{hat:denim});
    person(20.3,11.8,-2,.97,peach,umber,pink,violet,{bag:coral});
    person(8.82,23.67,-2.88,1.04,peach,ink,coral,denim,{hat:cream});
    person(7.91,23.44,-2.72,.95,bronze,ink,cream,denim,{wave:true});
  }else if(boarding){
    // A dispatcher behind the glass and passengers waiting behind the gates.
    person(4.13,3.02,-2.27,1.05,peach,ink,denim,ink,{hat:coral});
    person(-.28,2.17,-2.84,1.01,bronze,ink,aqua,denim);
    person(-2.2,2.35,-2.66,.96,peach,umber,cream,violet,{buns:true});
    person(-4.21,2.09,-2.64,1.05,peach,ink,denim,ink,{hat:cream});
    person(-7,2.24,-2.85,1,bronze,umber,lemon,denim);
    person(-9.11,2.22,-2.34,.95,peach,ink,pink,denim);
    person(-11.18,2.25,-2.21,1.02,peach,umber,coral,denim,{hat:denim});
  }else{
    person(-2.97,-7.45,.71,1.04,bronze,umber,aqua,denim,{bag:coral});
    person(-1.98,-6.31,.12,.79,peach,ink,lemon,denim,{buns:true,skirt:true,balloon:coral,wave:true});
    person(2.63,-7.32,-.37,.94,peach,umber,coral,violet,{wave:true,hat:lemon});
    person(-.48,-12,0,1.01,peach,umber,cream,denim,{walk:[-6.12,-16.2,12.7,20.1],hat:coral,bag:aqua});
    person(.71,-10,0,.94,bronze,ink,violet,ink,{walk:[-6.63,-15.84,12.2,3.1],buns:true,bag:lemon});
    person(-3.03,-13.62,1.5,1.02,peach,ink,cream,aqua,{hat:denim});
    person(-2.05,-13.34,-.92,.83,bronze,umber,pink,denim,{balloon:aqua,skirt:true});
    person(2.59,-14,0,1.02,bronze,umber,lemon,denim,{walk:[-9.41,-16.52,9.9,5.93],hat:aqua,bag:violet});
  }

  // The rig hierarchy is just a matrix source. One draw per primitive
  // renders every person, regardless of which pose the actor is in.
  const groups = [];
  for (const [geo, items] of batches) {
    const inst = new T.InstancedMesh(geo, geo === shade ? shadows() : lit, items.length);
    inst.instanceMatrix.setUsage(T.DynamicDrawUsage);
    inst.receiveShadow = geo !== shade;
    inst.boundingSphere = plaza ? new T.Sphere(new T.Vector3(0,1,0),29)
      : boarding ? new T.Sphere(new T.Vector3(-4,1,2),10)
      : new T.Sphere(new T.Vector3(0, 1, -11), 8);
    items.forEach(({color}, i) => inst.setColorAt(i, new T.Color(color)));
    scene.add(inst);
    groups.push({inst, items});
  }
  const m = new T.Matrix4();
  function update(t) {
    for (const animate of actors) animate(t);
    root.updateMatrixWorld(true);
    for (const {inst, items} of groups) {
      items.forEach(({anchor, local}, i) => inst.setMatrixAt(i, m.multiplyMatrices(anchor.matrixWorld, local)));
      inst.instanceMatrix.needsUpdate = true;
    }
  }
  update(0);
  return update;
}
