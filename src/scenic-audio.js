import {routeAt, STEP_RATE, GRAMOPHONE} from './haunt-motion.js';

const sat = n => Math.max(0, Math.min(1, n));
const move = (param, to, now, tau = .08) => param.setTargetAtTime(to, now, tau);
const side = azimuth => .91 * Math.sin(azimuth);

// Sustained friction and resonant tones need a longer attack and release
// than a strike. All sources still participate in RideAudio's shot cleanup.
function swell(a, bus, when, pan, kind, hz, end, level, length, attack, release, q = .85) {
  const g = a.channel(bus, 0, pan);
  g.gain.setValueAtTime(0, when);
  g.gain.linearRampToValueAtTime(level, when + attack);
  g.gain.setValueAtTime(level, when + length - release);
  g.gain.linearRampToValueAtTime(0, when + length);
  const noise = kind === 'noise';
  const s = noise ? a.ctx.createBufferSource() : a.ctx.createOscillator();
  const resonator = noise ? a.filter('bandpass', hz, q) : s;
  if (noise) {
    s.buffer = a.noise;
    s.connect(resonator);
  } else {
    s.type = kind;
  }
  resonator.connect(g);
  resonator.frequency.setValueAtTime(hz, when);
  resonator.frequency.exponentialRampToValueAtTime(end, when + length);
  a.play(s, when, length, noise ? Math.random() : 0);
  return resonator.frequency;
}

// The cabin door is behind the rider, the two elevator doors separate symmetrically.
function slide(a, bus, now, look, open, elevator) {
  const length = elevator ? (open ? 1.36 : 1.27) : 2.20;
  const tracks = elevator ? [-1, 1] : [1];
  for (const direction of tracks) {
    const lateral = direction * (elevator ? 1.08 : .77);
    const center = elevator && open ? 0 : Math.PI;
    const pan = a.panner();
    pan.connect(bus);
    pan.pan.setValueAtTime(side(look + center + (open ? 0 : lateral)), now);
    pan.pan.linearRampToValueAtTime(side(look + center + (open ? lateral : 0)), now + length);
    a.latch(now, elevator ? .22 : .43, side(center + look));
    swell(a, pan, now, 0, 'noise', 227, 145, .24, length, .15, .21);
    swell(a, pan, now, 0, 'noise', 1430, 621, .059, length, .09, .13, 1.4);
    swell(a, pan, now, 0, 'sine', 101, 94, .014, length, .27, .32);
    const stop = now + length - .04;
    a.hit(stop, 189, 74, .13, .53, 0, 'triangle', pan);
    a.hit(stop, 984, 254, .29, .19, 0, 'noise', pan);
  }
}

function gull(a, now, look, gain) {
  for (const [delay, tone, azimuth, duration] of [[0, 1153, -.8, .57], [.52, 1326, -.52, .29]]) {
    const at = now + delay, pan = side(look + azimuth);
    const f = swell(a, a.mix, at, pan, 'triangle', tone * .79, tone * .61,
      gain, duration, duration * .28, duration * .59);
    f.exponentialRampToValueAtTime(tone, at + duration * .3);
    f.exponentialRampToValueAtTime(tone * .68, at + duration);
    swell(a, a.mix, at, pan, 'noise', tone * 2, tone, gain * 1.83, duration, .07, .15, 5);
  }
}

// Wheel rotation controls bearing loads and the station's contribution. No
// motor or passing joints during the sightseeing stop at the top.
export function wheelSound(a, {phase, crossed, now, height, top, look, v, angle}) {
  const drive = sat(v / 9.19);
  const high = sat((height - 2.65) / (top - 2.65));
  const station = (1 - high) ** 5;
  const near = phase === 'menu' || phase === 'boarding' || phase === 'arrival' || phase === 'finish';
  const gust = .72 + .08 * Math.sin(now * .37) + .07 * Math.cos(now * .71 + .4);
  a.airflow(now, height, Math.sin(look), .019 * drive, high * .54, gust, 0, false);
  a.listen(now, Math.sin(look), 0);
  a.background(now, look, near ? .83 : .47 * station, phase);
  move(a.gear.gain, drive * (.006 + .024 * station), now);
  move(a.hum.frequency, 38 + 25 * drive, now);
  move(a.motor.level, drive * (.117 + .23 * station), now);
  move(a.motor.frequency, 87 + 58 * drive, now);
  move(a.brake.level, drive * (.036 + .061 * station) * (.76 + .21 * Math.cos(angle * 40)), now);
  move(a.brake.frequency, 426 + 36 * Math.sin(angle * 20), now);
  move(a.breath.level, 0, now);

  const spoke = Math.floor(angle * 40 / (2 * Math.PI));
  if (drive > .03 && a.spoke !== undefined && a.spoke < spoke) {
    const pan = side(look + (spoke % 2 ? -.81 : .52));
    const weight = (.19 + .28 * station) * drive;
    a.hit(now, 218, 124, weight * .14, .36, pan, 'triangle');
    a.hit(now + .027, 613, 231, weight * .3, .22, -pan, 'noise');
    if (spoke % 3 === 1) {
      swell(a, a.station, now + .1, pan, 'noise', 923, 548, .082, .63, .19, .31, 20);
    }
  }
  a.spoke = spoke;
  if (phase === 'boarding') {
    if (crossed(.55)) slide(a, a.station, now, look, false, false);
    if (crossed(2.81)) a.latch(now, .74, side(look + Math.PI));
    if (crossed(3.33)) a.bell(now, 588, .053, -.39);
  } else if (phase === 'ascent' || phase === 'descent') {
    if (crossed(.12)) a.hit(now, 118, 53, .126, .98, -.14, 'triangle');
    if (crossed(phase === 'ascent' ? 26 : 13)) {
      // Distant ferry, two slightly drifting notes across the bay.
      const pan = side(look + .87);
      for (const freq of [139, 173]) {
        swell(a, a.mix, now, pan, 'triangle', freq, freq - 1, .022, 2.33, .31, 1.09);
      }
    }
    if (phase === 'descent' && crossed(31.8)) gull(a, now, look, .017);
  } else if (phase === 'panorama') {
    if (crossed(.07)) a.latch(now, .21, side(look - 1.15));
    if (crossed(2.48)) gull(a, now, look, .021);
    // The motor falls quiet. A few pitched glass chimes drift up with
    // the sky lanterns and die away before the wheel starts down.
    for (const [offset,hz,where] of [[.68,392,-.78],[1.31,587,.64],[2.09,740,.26],
      [3.8,494,-.59],[4.62,659,.12],[5.57,784,.71],[6.44,988,-.19]]) {
      if (!crossed(offset)) continue;
      const pan = side(look + where);
      a.hit(now, hz, hz * .998, .043, 3.15, pan, 'sine', a.mix, .038);
      a.hit(now, hz * 2.009, hz * 2, .011, 1.75, pan, 'sine', a.mix, .011);
    }
  } else if (phase === 'arrival') {
    if (crossed(.41)) a.latch(now, .65, side(look));
    if (crossed(.75)) slide(a, a.station, now, look, true, false);
  }
}

// A short stereo room response: distinct early wall reflections followed
// by progressively diffuse, dark taps. Cache the impulse, never the tail.
function openHotel(a) {
  const c = a.ctx, rate = c.sampleRate;
  if (!a.hotelImpulse) {
    a.hotelImpulse = c.createBuffer(2, Math.round(rate * 1.12), rate);
    for (let channel = 0; channel < 2; channel++) {
      const data = a.hotelImpulse.getChannelData(channel);
      for (let i = Math.round(.044 * rate); i < data.length; i++) {
        data[i] = (Math.random() - .5) * .045 * Math.exp(-6 * i / rate) * Math.sqrt(48000 / rate);
      }
      for (const [delay, gain] of [[.021, .35], [.039, -.26], [.067, .21], [.113, -.13]]) {
        data[Math.round((delay + channel * .008) * rate)] += gain;
      }
    }
  }
  const dry = c.createGain(), echo = c.createConvolver();
  echo.normalize = false;
  echo.buffer = a.hotelImpulse;
  dry.connect(a.mix);
  dry.connect(a.filter('lowpass', 2950, -.2)).connect(echo).connect(a.mix);
  a.hotel = {dry, echo, nextDrip: c.currentTime + 1.06};
}

export function closeHotel(a) {
  a.hotel.dry.disconnect();
  a.hotel.echo.disconnect();
  a.hotel = undefined;
}

function knock(a, now, pan, strength) {
  const bus = a.hotel.dry;
  a.hit(now, 458, 320, strength * .45, .122, pan, 'noise', bus);
  a.hit(now, 170, 119, strength * .15, .411, pan, 'triangle', bus);
  a.hit(now + .004, 271, 248, strength * .08, .315, pan, 'sine', bus);
}

function creak(a, now, pan, strength) {
  const bus = a.hotel.dry;
  swell(a, bus, now, pan, 'noise', 247, 144, strength * .32, 1.66, .21, .51, 7);
  const f = swell(a, bus, now, pan, 'noise', 759, 428, strength * .46, 1.41, .28, .4, 28);
  for (const [dt, hz] of [[.18, 943], [.29, 814], [.61, 570], [.78, 628], [1.29, 426]]) {
    f.exponentialRampToValueAtTime(hz, now + dt);
  }
  for (let i = 0; i < 12; i++) {
    a.hit(now + .026 * i + .0019 * i * i, 904, 271, strength * (.13 - .007 * i),
      .13, pan, 'noise', bus);
  }
}

// Short strokes scheduled against the same phase crossings as the props.
// Envelopes, voices and echoes are disconnected by the normal pause path.
function machinery(a, phase, crossed, now, look, soft) {
  const bus=a.hotel.dry, gain=soft?.32:1;
  const rattle=(pan,duration,base)=>{
    for(let i=0,dt=0;dt<duration;i++,dt+=.049+.006*i){
      const hz=base*(1+.17*Math.cos(i*7));
      a.hit(now+dt,hz*2.7,hz*.57,.124*gain,.094,pan,'noise',bus);
      a.hit(now+dt+.006,hz,hz*.941,.029*gain,.23,pan,'triangle',bus);
    }
  };
  const piston=(pan,weight)=>{
    knock(a,now,pan,1.45*weight*gain);
    a.hit(now,3500,315,.68*weight*gain,.48,pan,'noise',bus,.018);
    a.hit(now+.03,98,37,.17*weight*gain,.57,pan,'sine',bus,.031);
  };
  if(phase==='lobby'){
    if(crossed(7.58)){
      const desk=side(look-.25);
      piston(desk,.91);rattle(desk,.37,823);
      swell(a,bus,now,desk,'noise',320,1538,.19*gain,.48,.21,.21,17);
    }
    if(crossed(8.14)){
      knock(a,now,side(look),1.22*gain);
      if(!soft)a.reaction('startle',.31,.12);
    }
    if(crossed(8.85))rattle(side(look-.2),.41,512);
  } else if(phase==='hall'){
    for(const [at,azimuth] of [[4.87,1.17],[5.2,-1.1]]){
      if(crossed(at)){
        const pan=side(look+azimuth);
        piston(pan,.83);rattle(pan,.62,351);
        swell(a,bus,now,pan,'noise',1990,420,.29*gain,.68,.14,.43,6);
      }
    }
    if(crossed(7.24))knock(a,now,side(look-1.24),1.63*gain);
    if(crossed(13.37))rattle(side(look+.13),.66,1327);
    if(crossed(13.93)){
      piston(side(look),1.17);
      swell(a,bus,now,side(look-.15),'triangle',277,74,.041*gain,1.07,.038,.86);
    }
    if(crossed(15.01))rattle(side(look-.22),.78,1096);
  } else if(phase==='music'){
    for(let i=0;i<15;i++){
      if(!crossed(12.16+i*.121))continue;
      const pan=side(look+Math.sin(i*3.81)*1.43);
      const hz=550+350*Math.cos(i*2.4);
      for(let j=0;j<3;j++){
        swell(a,bus,now+.064*j,pan,'noise',hz*4,hz,.11*gain,.098,.034,.062,1.53);
      }
      if(i%5===0)swell(a,bus,now,pan,'sine',3020,4210,.015*gain,.105,.037,.06);
    }
  } else if(phase==='room'){
    for(const at of [3.64,5.48,6.82]){
      if(!crossed(at))continue;
      const pan=side(look+(at===5.48?1:-1)*.7);
      rattle(pan,.81,347);
      swell(a,bus,now,pan,'noise',at>6?284:87,at>6?87:284,.53*gain,.92,.12,.16,4);
    }
    if(crossed(4.5)||crossed(5.7))piston(side(look),1.38);
    if(crossed(7.78))knock(a,now,side(look+.7),1.21*gain);
  }
}

// A heel strike followed by a softer scuff. Distance keeps the left/right
// sequence aligned with the gait through stops and after a pause.
function footstep(a, now, v, distance, elapsed) {
  const step = Math.floor(distance * STEP_RATE / (2 * Math.PI) + .25);
  if (a.foot !== undefined && step > a.foot && v > .1) {
    const bus = a.hotel.dry, pan = step % 2 ? .19 : -.19;
    // The runner muffles the heel, except on the bare tile as we turn
    // through the music room and cross the elevator threshold.
    const {x} = routeAt(elapsed);
    const tile = x > .79 && x < 5 || x > 21;
    const weight = (.36 + .41 * v) * (.81 + Math.random() * .38);
    const scuff = tile ? .22 : .098;
    a.floorboard ??= a.impactBuffer([[83, .052, .61], [176, .027, .33], [388, .011, .18]]);
    a.strike(a.floorboard, now, weight * (tile ? .21 : .15), pan, .8 + Math.random() * .31);
    a.hit(now, 381 + 101 * Math.random(), 164, .29 * weight, .36, pan, 'noise', bus);
    a.hit(now + .047 + Math.random() * .055, 1100 + Math.random() * 372, 465,
      scuff * weight, .24 + .088 * Math.random(), pan, 'noise', bus, .026);
    if (Math.random() < .12 && !tile) {
      swell(a, bus, now + .09, pan, 'noise', 755 + Math.random() * 175, 432, .078, .47, .125, .24, 14);
    }
  }
  a.foot = step;
}

// A worn 78 rpm waltz in 3/4. The horn follows its position in the room,
// including an automatic turn toward it, rather than staying in one ear.
const waltz = [
  [55, 71, 74, 79], [52, 78, 76, 71], [48, 72, 76, 79], [50, 78, 74, 69],
  [47, 71, 74, 78], [48, 79, 81, 83], [45, 84, 79, 76], [50, 78, 76, 75]
];
function record(a, now, elapsed, look, crossed) {
  const h = a.hotel;
  if (!h.horn) {
    h.horn = a.ctx.createGain();
    h.horn.gain.value = 0;
    h.direction = a.panner();
    h.horn.connect(a.filter('highpass', 239, .42)).connect(a.filter('lowpass', 3000, .5))
      .connect(h.direction).connect(h.dry);
  }
  const {x, z, yaw} = routeAt(elapsed);
  const dx = GRAMOPHONE[0] - x, dz = z - GRAMOPHONE[1];
  const bearing = look + yaw + Math.atan2(dx, dz);
  const gain = elapsed >= 47 ? 0 : 1.67 / Math.hypot(dx, dz);
  move(h.horn.gain, gain, now, gain ? .08 : .005);
  move(h.direction.pan, side(bearing), now);
  if (!gain) return;
  // A scratch passes the needle on each revolution, independent of the tune.
  const revolution = 60 / 78;
  if (crossed(Math.floor((elapsed - 35) / revolution) * revolution)) {
    a.hit(now, 4470, 2610, .183, .043, 0, 'noise', h.horn);
    a.hit(now + .032, 3120, 1614, .102, .061, 0, 'noise', h.horn);
  }
  const beat = Math.floor((elapsed - 35) * 2);
  if (crossed(beat / 2)) {
    const bar = waltz[Math.floor(beat / 3)];
    const wow = 1 + .006 * Math.sin(elapsed * 8.168);
    const tone = key => wow * 440 * 2 ** ((key - 69) / 12);
    const note = tone(bar[beat % 3 + 1]);
    const f = swell(a, h.horn, now, 0, 'triangle', note, note * .997, .095, .59, .047, .23);
    for (let i = 1; i < 7; i++) f.linearRampToValueAtTime(note * (i % 2 ? 1.006 : .995), now + .082 * i);
    a.hit(now, note * 2, note * 2, .027, .48, 0, 'sine', h.horn);
    const bass = tone(bar[0] + (beat % 3 ? 12 : 0));
    a.hit(now, bass, bass, .092, 1.76, 0, 'triangle', h.horn, .012);
    a.hit(now + .053, bass * 1.5, bass * 1.5, .054, 1.38, 0, 'triangle', h.horn, .014);
  }
}

// Nonverbal whisper, made from two bands of filtered air. They separate
// and narrow as the breath passes behind the listener.
function whisper(a, now, look, strength) {
  const pan = a.panner();
  pan.connect(a.hotel.dry);
  pan.pan.setValueAtTime(side(look + 2.05), now);
  pan.pan.linearRampToValueAtTime(side(look + 3.99), now + 1.26);
  swell(a, pan, now, 0, 'noise', 2800, 1260, .089 * strength, .64, .27, .27, 1.7);
  swell(a, pan, now + .26, 0, 'noise', 590, 430, .32 * strength, .94, .12, .34, 4);
  swell(a, pan, now + .42, 0, 'noise', 2120, 1190, .17 * strength, .84, .16, .37, 6);
}

function lobby(a, now, look, crossed) {
  const bus = a.hotel.dry;
  if (crossed(.43)) {
    // A distant rumble outside the window dies away as the door closes.
    swell(a, bus, now, side(look - 1), 'noise', 108, 57, .54, 2.84, .39, 2.24);
    swell(a, bus, now + .24, side(look + .68), 'noise', 137, 63, .41, 2.41, .53, 1.58);
  }
  if (crossed(3)) {
    const behind = side(look + 2.73);
    knock(a, now, behind, 1.36);
    a.hit(now + .018, 110, 59, .221, .87, behind, 'triangle', bus);
    a.latch(now + .042, .6, behind);
  }
  if (crossed(7.3)) {
    const desk = side(look - .52);
    a.hit(now, 2094, 1260, .18, .068, desk, 'noise', bus);
    for (const [hz, gain, length] of [[1070, .12, 3.18], [1074, .066, 2.61], [2882, .042, 1.16]]) {
      a.hit(now + .018, hz, hz * .999, gain, length, desk, 'sine', bus);
    }
  }
  if (crossed(11)) creak(a, now, side(look + .16), .56);
}

function hall(a, now, look, crossed, strength) {
  if (crossed(4.2)) {
    const right = side(look + 1.27);
    for (const [delay, gain] of [[0, .93], [.224, 1.13], [.601, .75]]) {
      knock(a, now + delay, right, gain * strength);
    }
  }
  if (crossed(8.8)) {
    const pan = a.panner();
    pan.connect(a.hotel.dry);
    pan.pan.setValueAtTime(side(look - .67), now);
    pan.pan.linearRampToValueAtTime(side(look + .74), now + .55);
    swell(a, pan, now, 0, 'noise', 1318, 151, .32 * strength, .55, .18, .29);
  }
  if (crossed(13.4)) {
    knock(a, now, side(look - 2.57), strength * .88);
    whisper(a, now + .23, look, strength);
  }
  if (crossed(17)) {
    creak(a, now, side(look - .52), .72);
    creak(a, now + .26, side(look + .52), .67);
  }
}

function blackout(a, now, look, crossed, strength) {
  const bus = a.hotel.dry;
  if (crossed(2)) {
    knock(a, now, side(look + 2.83), 1.47 * strength);
    a.latch(now + .023, .58 * strength, side(look + 2.79));
  }
  for (let i = 0; i < 5; i++) {
    if (crossed(6 + i)) {
      const pan = side(look + (i % 2 ? -1 : 1) * (.21 + i * .26));
      a.hit(now, 2410, 361, .15 + .037 * i, .17, pan, 'noise', bus);
      a.hit(now, 190, 66, .046 + .019 * i, .51, pan, 'triangle', bus);
    }
  }
  if (crossed(11)) {
    a.reaction('intake', .05, .17);
    swell(a, bus, now, side(look), 'triangle', 152, 148, .034 * strength, 3.35, .87, 1.07);
    swell(a, bus, now, side(look - .42), 'noise', 538, 682, .123 * strength, 3.33, 1.19, .81, 9);
  }
  // Progressively shorter pulse intervals, a single approach, sudden quiet.
  for (const beat of [11.18, 11.94, 12.6, 13.19, 13.72, 14.19]) {
    if (crossed(beat)) a.pulse(now, .85 * strength);
  }
  if (crossed(14.5)) {
    const pan = side(look);
    swell(a, bus, now, pan, 'noise', 168, 1804, .42 * strength, .94, .84, .08);
    swell(a, bus, now, pan, 'noise', 59, 186, 1.08 * strength, .94, .85, .08);
    swell(a, bus, now, pan, 'triangle', 69, 36, .121 * strength, .95, .83, .09);
  }
  if (crossed(17)) {
    a.latch(now, .42 * strength, side(look + .4));
    a.hit(now + .021, 214, 101, .102, .46, 0, 'triangle', bus);
  }
}

export function hotelSound(a, {phase, crossed, elapsed, now, look, v, distance, comfort}) {
  const outside = phase === 'menu' || phase === 'finish';
  const u = outside ? 0 : elapsed;
  const strength = comfort ? .49 : 1;
  const rain = .34 + .66 * (1 - sat((u - 2.9) / .3));
  const quiet = 1 - .97 * sat((u - 69.38) / .12) * (1 - sat((u - 71) / .2));
  const dread = sat((u - 56) / 8) * (1 - sat((u - 68.7) / .8));
  const live = u < 64 ? 1 - .2 * Math.max(0, Math.floor(u) - 59) : u >= 71 ? 1 : 0;
  const vinyl = u > 35 && u < 47 ? sat((u - 35) / 7) : 0;
  // Rain retreats behind the closing door. The last lamp takes the mains
  // hum with it, leaving space for the figure at the end of the corridor.
  move(a.park.gain, 0, now, .018);
  move(a.airBus.gain, quiet, now, .03);
  move(a.seats.pan, 0, now);
  for (const [i, wind] of a.wind.entries()) {
    const gust = .77 + .22 * Math.sin(.51 * now + 2 * i);
    move(wind.level, gust * (.115 + .166 * rain), now);
    move(wind.frequency, 113 + gust * 130, now);
  }
  move(a.rain.level, quiet * .021 * rain, now);
  move(a.hiss.level, .041 * rain, now);
  move(a.hiss.frequency, 1750, now);
  move(a.pressure.level, .117 + .33 * dread, now);
  move(a.pressure.frequency, 72 + 13 * Math.sin(.43 * now), now);
  move(a.gear.gain, .013 * live, now);
  move(a.hum.frequency, 50, now);
  move(a.motor.level, .074 * live, now);
  move(a.motor.frequency, 197, now);
  move(a.brake.level, .051 * vinyl, now, .016);
  move(a.brake.frequency, 2631, now);
  move(a.breath.level, quiet * (.019 + .072 * dread) * Math.max(0, Math.sin(2.69 * u)), now);
  move(a.breath.frequency, 754 + 143 * Math.cos(2.69 * u), now);
  if (outside) return;
  if (!a.hotel) openHotel(a);
  const bus = a.hotel.dry;
  footstep(a, now, v, distance, elapsed);
  machinery(a,phase,crossed,now,look,comfort);
  if (u < 59 && now >= a.hotel.nextDrip) {
    const pan = side(look + (Math.random() < .5 ? -1.3 : .84));
    const freq = 795 + 635 * Math.random();
    a.hit(now, freq, freq * 1.53, .021, .173, pan, 'sine', bus, .003);
    a.hit(now, 2260, 890, .082, .138, pan, 'noise', bus);
    a.hit(now + .044, 3200, 1260, .036, .088, pan, 'noise', bus);
    a.hotel.nextDrip = now + 2.32 + Math.random() * 4.55;
  }
  if (phase === 'lobby') lobby(a, now, look, crossed);
  if (phase === 'hall') hall(a, now, look, crossed, strength);
  if (phase === 'music') {
    record(a, now, elapsed, look, crossed);
    if (crossed(12)) {
      a.hit(now, 4280, 554, .24, .24, .11, 'noise', bus);
      knock(a, now + .026, .1, .71);
    }
    if (crossed(14.4)) whisper(a, now, look, strength * .76);
  }
  if (phase === 'room') blackout(a, now, look, crossed, strength);
  if (phase === 'exit') {
    if (crossed(0)) slide(a, bus, now, look, true, true);
    if (crossed(5.8)) slide(a, bus, now, look, false, true);
    if (crossed(7.11)) a.bell(now, 659, .071, -.18, bus);
  }
}
