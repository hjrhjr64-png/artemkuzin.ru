// PBR values for the exported material. The preview also models a studio
// environment, with broad light panels and a reflecting floor.
export const materials = {
  foil:        {title:'Фольга',    metallic:.77, roughness:.22},
  latex:       {title:'Латекс',    metallic:.09, roughness:.27},
  matte:       {title:'Матовый',   metallic:0,   roughness:.68},
  chrome:      {title:'Хром',      metallic:1,   roughness:.10},
  pearl:       {title:'Жемчуг',    metallic:.24, roughness:.31},
  iridescent:  {title:'Перламутр', metallic:.56, roughness:.19},
  velvet:      {title:'Бархат',    metallic:0,   roughness:.91},
  candy:       {title:'Карамель',  metallic:.04, roughness:.14}
};

const clamp = v => Math.max(0, Math.min(1, v));
const square = v => v * v;
const fourth = v => square(v * v);
const lobe = distance => 1 / square(1 + distance);
const strip = v => 1 / (1 + fourth(v));

// Rotate the light rig about the viewing axis. Positions remain in object
// space so the pleats travel with the film when the text turns.
export function makeShader({material='foil', color='#ff487a', light=-35, shine=70}) {
  const angle = light * Math.PI / 180;
  const sx = Math.sin(angle), sy = Math.cos(angle);
  const gloss = shine / 70;
  const rgb = parseInt(color.slice(1), 16);
  const red = rgb >> 16, green = rgb >> 8 & 255, blue = rgb & 255;
  const dark = 1 - Math.max(red, green, blue) / 255;
  const pigment = 1 - .15 * square(Math.min(red, green, blue) / 255);
  const foil = material === 'foil', metal = foil || material === 'chrome';
  const matte = material === 'matte', velvet = material === 'velvet', pearl = material === 'pearl';
  const iridescent = material === 'iridescent', candy = material === 'candy';

  return function shade(out, offset, nx, ny, nz, x, y, z) {
    nz = clamp(nz);
    let seam = 0, fold = 0, bend = 0;
    if (foil) {
      // Short pinches run back from the heat seal, strongest near the rim.
      // Two non-aligned wave trains avoid a uniform corrugated edge.
      const edge = 1 - nz;
      bend = Math.sin(13 * x - 11 * y + 6 * z);
      const wave = Math.sin(10 * x + 17 * y + 4 * bend);
      const a = Math.sin(168 * x + 31 * y + 3 * wave);
      const b = Math.sin(154 * y - 42 * x + 6 * bend);
      fold = (ny * a + nx * b) * edge * (.24 + .66 * edge) / (1 + 38 * z * z);
      seam = clamp(1 - Math.abs(z) * 112);
      const twist = .023 * wave + .20 * fold;
      const tilt = .025 * bend + .105 * fold;
      const dx = twist * ny + tilt * nx;
      const dy = -twist * nx + tilt * ny;
      nx += dx * nz;
      ny += dy * nz;
      nz = clamp(nz - tilt * (1 - nz * nz));
    }

    // Light-space normal and its reflection vector. A small sky bounce lifts
    // black finishes without desaturating bright pigments.
    const u = nx * sy - ny * sx, v = nx * sx + ny * sy;
    const facing = clamp(.82 * v + .57 * nz);
    const rim = 1 - nz, grazing = rim * rim * rim;
    const ru = 2 * u * nz, rv = 2 * v * nz, rz = 2 * nz * nz - 1;
    const key = .6 * rv - .8 * rz;
    const front = clamp(.5 + rv + .6 * rz);
    const spot = square(ru) + square(key);
    const back = clamp(-v);
    let tone, highlight, r = red, g = green, b = blue;
    let lift = dark * (4 + 24 * facing + 13 * grazing);
    let warm = 0, cool = 0;

    if (metal) {
      // Reflections of the floor, near wall, large softbox and narrow kickers.
      const floor = 2 * nz * (ny + .14 * nx) + .21 + .11 * rz
        + .08 * x + .08 * y + .05 * bend;
      const sky = clamp(.5 + floor * (foil ? 4.7 : 10));
      const bounce = clamp(-floor * 1.5);
      const horizon = strip((floor - .07) * (foil ? 8 : 17));
      const edge = strip((floor + .37) * 7);
      const width = foil ? 6.4 : 7.6;
      const box = front * strip(width * (key + .24 * ru)) * strip(ru * 1.68);
      const rail = strip((ru + .38 * rv - .78) * 11) * strip((rv + .25) * 1.9);
      const side = strip((ru - .26 * rv + .77) * 12) * strip((rv - .11) * 1.65);
      const band = strip((rv + .57 + .25 * ru) * 9) * strip((ru - .15) * 1.7);
      const lightbox = box + .95 * lobe(spot * 14) * front;
      if (foil) {
        const ribbon = strip(17 * (ru + .7 * rv - .27)) * strip(2.5 * (rv + .61));
        const returnLight = strip(12 * (rv + .36 * ru - .78)) * strip(1.7 * ru) * clamp(-rz * 3);
        tone = .20 + .56 * facing + .32 * sky + .66 * bounce + .24 * grazing
          + .2 * fold - .31 * seam + .09 * rail;
        highlight = .82 * lightbox + .52 * rail * clamp(.5 - rz) + .39 * side * clamp(.5 + rz)
          + .37 * horizon + .26 * edge + .35 * ribbon + .48 * returnLight + .16 * band
          + .025 * sky + .19 * grazing + .36 * seam + .19 * fold;
        lift += 11 * sky + 11 * bounce;
        cool = 21 * (1 - facing) + 7 * side;
        warm = 12 * bounce;
      } else {
        tone = .09 + .51 * sky + .83 * bounce + .21 * facing + .17 * grazing;
        highlight = lightbox + .6 * rail + .42 * side + .47 * horizon + .33 * edge + .55 * band + .22 * sky
          + .36 * grazing + .16 * bounce;
        lift += 29 * sky + 14 * bounce;
        cool = 28 * sky + 15 * side;
        warm = 32 * bounce;
      }
    } else if (matte) {
      tone = .38 + .6 * facing + .12 * back + .06 * grazing;
      highlight = .19 * lobe(spot * 1.45) * front + .05 * grazing;
      cool = 10 * (1 - facing);
    } else if (velvet) {
      // A soft fabric sheen spreads towards silhouettes and fades head on.
      tone = .15 + .63 * facing * facing + .1 * back;
      highlight = .75 * rim * (.64 + .36 * facing) + .13 * square(facing);
      cool = 14 * (1 - facing);
    } else if (pearl) {
      tone = .39 + .55 * facing + .21 * back + .15 * grazing;
      highlight = .43 * lobe(spot * 4) * front + .48 * lobe(spot * 42) * front
        + .26 * grazing + .14 * clamp(-rv) + .12;
      lift += 23;
      warm = 31 * clamp(rv + ru);
      cool = 38 * clamp(-rv - ru);
    } else if (iridescent) {
      // Thin-film colour shift follows incidence, tinted by the chosen dye.
      const phase = 8.5 * rim + 2.2 * ru + 1.5 * rv + .5;
      const cycle = Math.sin(phase), skew = .866 * Math.cos(phase);
      const mix = .31 + .25 * rim;
      r += mix * (150 + 105 * cycle - r);
      g += mix * (150 - 52 * cycle - 105 * skew - g);
      b += mix * (150 - 52 * cycle + 105 * skew - b);
      tone = .66 + .47 * facing + .18 * back + .18 * grazing;
      highlight = front * (.73 * lobe(14 * spot) + .6 * strip(7 * key) * strip(1.7 * ru))
        + .33 * grazing + .31 * strip(8 * (rv + .67 + .3 * ru))
        + .24 * strip(9 * (ru + .47 * rv - .81));
    } else if (candy) {
      // Simulated transmission concentrates colour on the far side.
      const caustic = clamp(-rv + .15 * ru) * strip(3 * (rz - .32));
      tone = .24 + .62 * nz + .24 * facing + .54 * caustic;
      highlight = front * (1.58 * lobe(32 * spot) + .25 * lobe(4 * spot))
        + .43 * caustic + .49 * grazing + .54 * lobe(36 * (square(ru - .46) + square(rv - .54)));
      warm = 29 * caustic;
      cool = 14 * rim;
    } else {
      // Latex has a broader specular lobe than the hard candy coating.
      tone = .33 + .68 * facing + .16 * back + .18 * rim;
      highlight = front * (.94 * lobe(9 * square(ru) + 21 * square(key)) + .2 * lobe(3 * spot))
        + .3 * grazing + .31 * lobe(14 * square(ru - .79) + 6 * square(rv + .16));
      cool = 11 * (1 - facing);
    }

    const white = clamp(gloss * highlight);
    const dye = tone * (1 - white) * pigment;
    const neutral = lift * (1 - white) + 255 * white;
    out[offset] = r * dye + neutral + warm;
    out[offset + 1] = g * dye + neutral + .24 * cool + .32 * warm;
    out[offset + 2] = b * dye + neutral + cool;
  };
}
