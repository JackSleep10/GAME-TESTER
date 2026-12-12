import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const OUT_DIR = path.resolve("D:/Test Game Develop/public/assets/pixel");

// Standard CRC32 table for PNG chunk checksums
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, "ascii");
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type: RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // filter type 0
    rgba.copy(raw, rowStart + 1, y * stride, (y + 1) * stride);
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    makeChunk("IHDR", ihdr),
    makeChunk("IDAT", compressed),
    makeChunk("IEND", Buffer.alloc(0)),
  ]);
}

function hexToRgba(hex, alpha = 255) {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const a = clean.length === 8 ? parseInt(clean.slice(6, 8), 16) : alpha;
  return [r, g, b, a];
}

function renderGrid(name, grid, palette, scale = 2, expectedSize = 16) {
  if (grid.length !== expectedSize) {
    throw new Error(`${name}: expected ${expectedSize} rows, got ${grid.length}`);
  }
  const rgbaMap = { ".": [0, 0, 0, 0] };
  for (const [k, v] of Object.entries(palette)) {
    rgbaMap[k] = Array.isArray(v) ? v : hexToRgba(v);
  }

  const outW = expectedSize * scale;
  const outH = expectedSize * scale;
  const buf = Buffer.alloc(outW * outH * 4);

  for (let y = 0; y < expectedSize; y++) {
    const row = grid[y];
    if (row.length !== expectedSize) {
      throw new Error(`${name} row ${y}: expected length ${expectedSize}, got ${row.length}`);
    }
    for (let x = 0; x < expectedSize; x++) {
      const ch = row[x];
      const color = rgbaMap[ch];
      if (!color) {
        throw new Error(`${name}: unknown palette key "${ch}" at (${x},${y})`);
      }
      for (let sy = 0; sy < scale; sy++) {
        for (let sx = 0; sx < scale; sx++) {
          const idx = ((y * scale + sy) * outW + (x * scale + sx)) * 4;
          buf[idx] = color[0];
          buf[idx + 1] = color[1];
          buf[idx + 2] = color[2];
          buf[idx + 3] = color[3];
        }
      }
    }
  }

  return encodePng(outW, outH, buf);
}

/**
 * Adds a 1px dark outline ('k') around every non-transparent pixel that has
 * an exposed cardinal neighbor, without overwriting already-drawn pixels.
 */
function withOutline(grid) {
  const h = grid.length;
  const w = grid[0].length;
  const out = grid.map((r) => r.split(""));
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (grid[y][x] !== ".") continue;
      for (const [dx, dy] of dirs) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx >= 0 && nx < w && ny >= 0 && ny < h && grid[ny][nx] !== ".") {
          out[y][x] = "k";
          break;
        }
      }
    }
  }
  return out.map((r) => r.join(""));
}

const OUTLINE = "#141013";

// ---------- Sprite definitions ----------
const SPRITES = [
  // 1. Player: Vanguard (Golden-amber knight with steel helm, shield, broadsword)
  {
    name: "player_vanguard",
    scale: 2,
    size: 16,
    palette: {
      k: OUTLINE,
      h: "#d8dee9", // steel highlight
      s: "#9aa5b4", // steel mid
      d: "#5b6472", // steel dark
      v: "#1e232b", // visor slit
      g: "#ffd26a", // gold highlight
      a: "#e8a33d", // amber armor
      b: "#8f561b", // dark bronze
      c: "#c0392b", // cape / crest red
      w: "#f5f7fa", // blade shine
    },
    grid: withOutline([
      "......cccc......",
      ".....hhhhhc.....",
      "....hsssssd.....",
      "....hsvvvvs.....",
      "....dsssssd.....",
      "..ggggaaaaggg...",
      ".ghggaaaaaaab...",
      ".gshbaaggaaabs..",
      ".gshbaaaaaaabw..",
      ".gsdbaaaaaaabw..",
      ".gddbaabbaaabw..",
      "..dd.bbbbbb..s..",
      ".....bb..bb..b..",
      ".....dd..dd.....",
      "....ddd..ddd....",
      "................",
    ]),
  },

  // 2. Player: Arcanist (Cobalt-blue hooded mage with glowing cyan/violet staff)
  {
    name: "player_arcanist",
    scale: 2,
    size: 16,
    palette: {
      k: OUTLINE,
      l: "#b8d4ff", // light blue
      b: "#7aa3e8", // mid cobalt
      d: "#2d4a8a", // dark robe
      v: "#171c2b", // hood shadow
      e: "#6ef3ff", // glowing eyes / orb
      p: "#c36aff", // violet magic core
      t: "#8b5a2b", // wood staff
      g: "#ffd26a", // gold trim
    },
    grid: withOutline([
      "......llll......",
      ".....lbbbbl.....",
      "....lbbbbbbd....",
      "....lbveevbd....",
      "....dbvvvvbd....",
      ".....dggggd..ep.",
      "....lbbbbbd.epep",
      "...llbbbbdd..ep.",
      "...lbbbbbbdd.t..",
      "...dbbbggbdd.t..",
      "....dbbbbbd..t..",
      "....dbbbbdd..t..",
      "....dddddd...t..",
      "....dd..dd...t..",
      "................",
      "................",
    ]),
  },

  // 3. Player: Ranger (Emerald-cloaked archer with hood and wooden bow)
  {
    name: "player_ranger",
    scale: 2,
    size: 16,
    palette: {
      k: OUTLINE,
      h: "#c7f29b", // leaf highlight
      g: "#a3d977", // emerald cloak
      d: "#4b7b2c", // dark green
      f: "#e6b89c", // face skin
      e: "#1f241c", // eyes
      w: "#8c5a3c", // wooden bow
      b: "#5d4037", // leather / boots
      s: "#dce3ea", // bowstring / arrow tip
    },
    grid: withOutline([
      "......hhhh......",
      ".....hggggh.....",
      "....hggggggd....",
      "....hgfeefgd....",
      "....dgffffgd....",
      ".....dbbbbd..ww.",
      "....hgggggd.w.s.",
      "...hhggggddw..s.",
      "...hggbbgddw.ss.",
      "...dgbbbbddw..s.",
      "....dggggddw..s.",
      "....dgg.ggd.ww..",
      ".....bb.bb......",
      ".....bb.bb......",
      "....bbb.bbb.....",
      "................",
    ]),
  },

  // 4. Enemy: Grunt (Ashen skeleton warrior with red glowing eyes & rusted blade)
  {
    name: "enemy_grunt",
    scale: 2,
    size: 16,
    palette: {
      k: OUTLINE,
      w: "#e5e0d8", // bone light
      m: "#b3aca2", // bone mid
      d: "#6e6862", // bone shadow
      r: "#ff3b30", // glowing red eyes
      a: "#8c6239", // rusted iron
      s: "#a89f96", // blade
    },
    grid: withOutline([
      "................",
      ".....wwwwww.....",
      "....wwwwwwww....",
      "....wwrwwrww....",
      "....wwwwwwww....",
      ".....mwmwmw.....",
      "....dddddddd..s.",
      "...ddmmmmmmdd.s.",
      "...d.mdmmdm.d.s.",
      "...d.mmmmmm.d.a.",
      ".....dm..md...a.",
      ".....mm..mm.....",
      ".....dd..dd.....",
      "....ddd..ddd....",
      "................",
      "................",
    ]),
  },

  // 5. Enemy: Elite (Dark-armored knight with gold horns & amber eyes)
  {
    name: "enemy_elite",
    scale: 2,
    size: 16,
    palette: {
      k: OUTLINE,
      g: "#ffd700", // gold horn/trim
      o: "#d47d2a", // amber glow
      a: "#4a4453", // dark steel
      l: "#736b80", // steel highlight
      d: "#27222e", // deep armor
      p: "#8e44ad", // elite aura
    },
    grid: withOutline([
      "...g........g...",
      "...gg.llll.gg...",
      "....gaaaaaag....",
      "....aaoooaa.....",
      "....aaaaaaaa....",
      "..ggllddddllgg..",
      ".gglaaggggaalgg.",
      ".glaaappppaaalg.",
      ".daaaappppaaaad.",
      ".daaaaggggaaaad.",
      "..ddaaaddaaaad..",
      "....dddddddd....",
      "....aa....aa....",
      "...ddd....ddd...",
      "................",
      "................",
    ]),
  },

  // 6. Enemy: Boss (24x24 -> 48x48 Ashen Lord with horned crown, blazing eyes, greatsword)
  {
    name: "enemy_boss",
    scale: 2,
    size: 24,
    palette: {
      k: OUTLINE,
      g: "#ffd700", // crown gold
      r: "#e83a3a", // crimson plate
      h: "#ff7675", // crimson highlight
      d: "#5c1a1b", // dark crimson
      b: "#2a232b", // obsidian armor
      m: "#4a404f", // obsidian highlight
      f: "#ffae00", // blazing eyes / core
      s: "#d8dee9", // greatsword steel
      w: "#ffffff", // sword glint
    },
    grid: withOutline([
      "....gg............gg....",
      "....ggg..g....g..ggg....",
      ".....gg.ggg..ggg.gg.....",
      "......gbbbbbbbbbbg......",
      "......bmmmmmmmmmmb......",
      ".....bmbbffbbffbbmb.....",
      ".....bmbbbbbbbbbbmb.....",
      "......bbbbggggbbbb......",
      "...hhrrrrrrrrrrrrrrhh...",
      "..hrrrrrrrrrrrrrrrrrrh..",
      ".hrrbbmrrffffffrrmbbrrh.",
      ".drbbbmrrffggffrrmbbbrd.",
      ".drbbbbrrffffffrrbbbbrd.",
      "..ddbbbrrrrrrrrrrbbbddw.",
      "...dbbbddddddddddbbbdsw.",
      "...dbbbggggggggggbbbds..",
      "....bbbddddddddddbbbs...",
      "....bbbmbbbbbbbbmbbbs...",
      "....bbbbmbbbbbbmbbbbg...",
      ".....bbbb......bbbb.g...",
      ".....bbbb......bbbb.....",
      "....ddddd......ddddd....",
      "....bbbbb......bbbbb....",
      "........................",
    ]),
  },

  // 7. Tile: Ashen Outskirts floor (seamless 16x16 -> 32x32)
  {
    name: "tile_floor_ashen",
    scale: 2,
    size: 16,
    palette: {
      a: "#3d3a33",
      b: "#35322c",
      c: "#47433b",
      d: "#2b2823",
    },
    grid: [
      "aaaaabaaaaacaaaa",
      "acaaabaaaaaabaaa",
      "aaadaaaaacaaaaaa",
      "aaaaaaaaaaaaabaa",
      "abaaacaaaaadaaaa",
      "dddddbaaaaaaaaaa",
      "aaaaadaaacaaaaab",
      "acaaaaaaabaaaaaa",
      "aaaaabaaaaaaacaa",
      "aaadaaaaaabaaaaa",
      "aaaaaaaaaaaaadaa",
      "abaaaaaaacdddddd",
      "aaaaacaaabaaaaaa",
      "aaaaabaaaaaaaaab",
      "acaaaaaadaaaaaaa",
      "aaaaabaaaaacaaaa",
    ],
  },

  // 8. Tile: Forgotten Crypt floor
  {
    name: "tile_floor_crypt",
    scale: 2,
    size: 16,
    palette: {
      a: "#2b2a35",
      b: "#23222c",
      c: "#343342",
      d: "#1b1a22",
    },
    grid: [
      "aaaaaaabaaaaaaac",
      "acaaaaabaaaaaaaa",
      "dddddddbdddddddd",
      "aaaaaaabaaaaaaab",
      "aaacaaabaaacaaab",
      "aaaaaaabaaaaaaab",
      "aaaaaaabaaaaaaab",
      "dddddddddddddddd",
      "aaabaaaaaaacaaab",
      "aaabaaaaaaaaaaab",
      "aaabaaacaaaaaaab",
      "dddddddbdddddddd",
      "aaaaaaabaaacaaaa",
      "acaaaaabaaaaaaaa",
      "aaaaaaabaaaaaaab",
      "aaaaaaabaaaaaaac",
    ],
  },

  // 9. Tile: Corrupted Rift floor
  {
    name: "tile_floor_rift",
    scale: 2,
    size: 16,
    palette: {
      a: "#3a2b3d",
      b: "#2e2130",
      c: "#4c3752",
      p: "#7c4dff",
    },
    grid: [
      "aaaaaabaaaacaaaa",
      "acaaaabaaaaaaaaa",
      "aaabaaaaaaabaaaa",
      "aaabaaapaaaaaaaa",
      "aaaaaabaaaaaacaa",
      "abaaaaaaaaabaaaa",
      "aaaaaacaaaaaaaaa",
      "aaabaaaaaaapaaaa",
      "aaaaabaaaaabaaaa",
      "acaaaaaaacaaaaaa",
      "aaaaabaaaaaaaaba",
      "aapaaaaabaaaaaaa",
      "aaaaaacaaaaabaaa",
      "abaaaaaaaaaaaaaa",
      "aaaaaaabaaacaaaa",
      "aaaaaabaaaaaaaaa",
    ],
  },

  // 10. Tile: Fallen Sanctum floor
  {
    name: "tile_floor_sanctum",
    scale: 2,
    size: 16,
    palette: {
      a: "#4a2b2b",
      b: "#3b2020",
      c: "#5b3636",
      g: "#7a5330",
    },
    grid: [
      "aaaaaaabaaaaaaab",
      "acaaaaabaaacaaab",
      "bbbbbbbbbbbbbbbb",
      "aaabaaaaaaabaaaa",
      "aaabaaagaaabaaac",
      "aaabaaaaaaabaaaa",
      "bbbbbbbbbbbbbbbb",
      "aaaaaaabaaaaaaab",
      "aaacaaabaaaaaaab",
      "aaaaaaabaaagaaab",
      "bbbbbbbbbbbbbbbb",
      "aaabaaaaaaabaaaa",
      "aaabaaaaaaabaaac",
      "aaabaaacaaabaaaa",
      "bbbbbbbbbbbbbbbb",
      "aaaaaaabaaaaaaab",
    ],
  },

  // 11. Tile: Stone wall brick
  {
    name: "tile_wall",
    scale: 2,
    size: 16,
    palette: {
      k: "#1d1814",
      h: "#6c5b4d",
      m: "#4f4237",
      d: "#362c24",
    },
    grid: [
      "kkkkkkkkkkkkkkkk",
      "hhhhhhhkhhhhhhhh",
      "hmmmmmmkmmmmmmmd",
      "hmmmmmmkmmmmmmmd",
      "mddddddkdddddddm",
      "kkkkkkkkkkkkkkkk",
      "hhhkhhhhhhhhhkhh",
      "mmmkmmmmmmmmmkmd",
      "mmmkmmmmmmmmmkmd",
      "dddkdddddddddkdm",
      "kkkkkkkkkkkkkkkk",
      "hhhhhhhkhhhhhhhh",
      "hmmmmmmkmmmmmmmd",
      "hmmmmmmkmmmmmmmd",
      "dddddddldddddddd".replace("l", "k"),
      "kkkkkkkkkkkkkkkk",
    ],
  },

  // 12. Portal Exit
  {
    name: "portal_exit",
    scale: 2,
    size: 16,
    palette: {
      k: OUTLINE,
      g: "#ffd700",
      y: "#fff3a8",
      p: "#9b59b6",
      v: "#c36aff",
      c: "#6ef3ff",
    },
    grid: withOutline([
      "....gggggggg....",
      "...gyyyyyyyyg...",
      "..gyyvvvvvvyyg..",
      "..gyvvppppvvyg..",
      ".gyvpccccccpvyg.",
      ".gyvpcwwwwcpvyg.".replace(/w/g, "y"),
      ".gyvpccyyccpvyg.",
      ".gyvpcyyyccpvyg.",
      ".gyvpccyyccpvyg.",
      ".gyvpccccccpvyg.",
      "..gyvvppppvvyg..",
      "..gyyvvvvvvyyg..",
      "...gyyyyyyyyg...",
      "....gggggggg....",
      "................",
      "................",
    ]),
  },

  // 13. Loot Bag (Brown/gold pixel pouch matching reference style)
  {
    name: "loot_bag",
    scale: 2,
    size: 16,
    palette: {
      k: OUTLINE,
      h: "#c9864c", // leather light
      b: "#9c5e2d", // leather mid
      d: "#663a19", // leather shadow
      g: "#ffd700", // gold tie / gleam
      c: "#4ad96e", // emerald emblem
    },
    grid: withOutline([
      ".....hhhhhh.....",
      ".....bbbbbb.....",
      "......gggg......",
      ".....hbbbbd.....",
      "....hhbbbbdd....",
      "...hhbbccbbdd...",
      "..hhbbccccbbdd..",
      "..hbbccccccbbd..",
      "..hbbccccccbbd..",
      "..hbbbccccbbbd..",
      "..dbbbbccbbbbd..",
      "..dbbbbbbbbbbd..",
      "...dddddddddd...",
      "....dddddddd....",
      "................",
      "................",
    ]),
  },

  // 14. Icon: HP Potion (Ruby-red potion bottle with cork & shine)
  {
    name: "icon_hp_pot",
    scale: 2,
    size: 16,
    palette: {
      k: OUTLINE,
      c: "#b3743b", // cork
      g: "#d7e7f5", // glass highlight
      s: "#9cb5cb", // glass rim
      l: "#ff7b89", // bright red shine
      r: "#e6223a", // red liquid
      d: "#960e24", // dark liquid
      w: "#ffffff", // white gleam
    },
    grid: withOutline([
      "......cccc......",
      "......cccc......",
      ".....ggggss.....",
      "......ggss......",
      "......ggss......",
      "....ggggssss....",
      "...gggwllrrss...",
      "..ggwllrrrrrss..",
      "..gwlrrrrrrrrd..",
      "..grrrrrrrrrdd..",
      "..grrrrrrrrrdd..",
      "..drrrrrrrrddd..",
      "...drrrrrrddd...",
      "....dddddddd....",
      "................",
      "................",
    ]),
  },

  // 15. Icon: MP Potion (Purple/sapphire potion bottle inspired by reference image)
  {
    name: "icon_mp_pot",
    scale: 2,
    size: 16,
    palette: {
      k: OUTLINE,
      c: "#b3743b", // cork
      g: "#d7e7f5", // glass highlight
      s: "#9cb5cb", // glass rim
      l: "#d475ff", // bright purple shine
      p: "#9b26ff", // purple liquid
      d: "#560ba8", // dark purple
      w: "#ffffff", // white gleam
    },
    grid: withOutline([
      "......cccc......",
      "......cccc......",
      ".....ggggss.....",
      "......ggss......",
      "......ggss......",
      "....ggggssss....",
      "...gggwllppss...",
      "..ggwllpppppss..",
      "..gwlppppppppd..",
      "..gppppppppppd..",
      "..gpppppppppdd..",
      "..dppppppppddd..",
      "...dppppppddd...",
      "....dddddddd....",
      "................",
      "................",
    ]),
  },

  // 16. Icon: Gold Coin (Shiny gold coin inspired by reference image)
  {
    name: "icon_gold",
    scale: 2,
    size: 16,
    palette: {
      k: OUTLINE,
      w: "#fff7b2", // shine
      y: "#ffd019", // gold bright
      o: "#f09300", // gold mid
      d: "#b55c00", // gold dark
    },
    grid: withOutline([
      ".....yyyyyy.....",
      "...wwyyyyyyoo...",
      "..wyyyooooyyoo..",
      "..yyooddddooyo..",
      ".wyooodyyooodyo.",
      ".yyoodyyyyoodyo.",
      ".yyoodyyyyoodyo.",
      ".yyoodyyyyoodyo.",
      ".yyoodyyyyoodyo.",
      ".oyoodyyyyooodo.",
      ".oyoooyyyoooodo.",
      "..ooodddddoooo..",
      "..ooooddddoooo..",
      "...oooooooooo...",
      ".....dddddd.....",
      "................",
    ]),
  },

  // 17. Icon: Material Ruby Gem (Faceted red gem matching reference image)
  {
    name: "icon_mat",
    scale: 2,
    size: 16,
    palette: {
      k: OUTLINE,
      w: "#ffffff",
      l: "#ff758f",
      r: "#e61938",
      d: "#940822",
    },
    grid: withOutline([
      "................",
      "....llllllll....",
      "...llwwwwllll...",
      "..llwllllrrrrr..",
      ".llwwlrrrrrrrrd.",
      ".llrrrrrrrrrrdd.",
      ".lrrrrrrrrrrrdd.",
      "..rrrrrrrrrrdd..",
      "...rrrrrrrrdd...",
      "....rrrrrrdd....",
      ".....rrrrdd.....",
      "......rrdd......",
      ".......dd.......",
      "................",
      "................",
      "................",
    ]),
  },

  // 18. Icon: Weapon (Sword / Cleaver)
  {
    name: "icon_weapon",
    scale: 2,
    size: 16,
    palette: {
      k: OUTLINE,
      w: "#f5f8fc",
      s: "#aeb9c7",
      d: "#667180",
      g: "#ffd019",
      b: "#7c4a26",
    },
    grid: withOutline([
      "............ww..",
      "...........www..",
      "..........wwsw..",
      ".........wwssd..",
      "........wwssd...",
      ".......wwssd....",
      "......wwssd.....",
      ".....wwssd......",
      "...gwwssd.......",
      "..gggssd........",
      "...gggb.........",
      "..gg.bb.........",
      ".gg..b..........",
      "gg..............",
      "................",
      "................",
    ]),
  },

  // 19. Icon: Wand / Staff
  {
    name: "icon_wand",
    scale: 2,
    size: 16,
    palette: {
      k: OUTLINE,
      c: "#6ef3ff",
      p: "#b47aff",
      w: "#ffffff",
      g: "#ffd019",
      t: "#8b5a2b",
      d: "#593515",
    },
    grid: withOutline([
      "...........ccc..",
      "..........cwcwc.",
      "..........ccppc.",
      "...........cpp..",
      ".........g......",
      "........gt......",
      ".......gtd......",
      "......gtd.......",
      ".....gtd........",
      "....gtd.........",
      "...gtd..........",
      "..gtd...........",
      "..td............",
      "..d.............",
      "................",
      "................",
    ]),
  },

  // 20. Icon: Bow
  {
    name: "icon_bow",
    scale: 2,
    size: 16,
    palette: {
      k: OUTLINE,
      l: "#b87a4b",
      w: "#804e28",
      d: "#4f2e15",
      s: "#e0e7ef",
      g: "#ffd019",
    },
    grid: withOutline([
      "....lll.........",
      "...ll..s........",
      "..ll....s.......",
      ".lw......s......",
      ".lw.......s.....",
      ".lw........s....",
      ".gg.........s...",
      ".gg.........s...",
      ".wd........s....",
      ".wd.......s.....",
      ".wd......s......",
      "..dd....s.......",
      "...dd..s........",
      "....ddd.........",
      "................",
      "................",
    ]),
  },

  // 21. Icon: Helmet
  {
    name: "icon_helmet",
    scale: 2,
    size: 16,
    palette: {
      k: OUTLINE,
      w: "#eef3f8",
      s: "#9aa6b5",
      d: "#556070",
      g: "#ffd019",
      v: "#1d1a21",
    },
    grid: withOutline([
      "......gggg......",
      "....wwwwssss....",
      "...wwwssssssd...",
      "..wwwssssssssd..",
      "..wwssssssssdd..",
      "..wwssggggssdd..",
      "..sssvvvvvvssd..",
      "..sssvvvvvvssd..",
      "..sssvvssvvssd..",
      "..ddsvvssvvsdd..",
      "..ddssssssssdd..",
      "...dd......dd...",
      "................",
      "................",
      "................",
      "................",
    ]),
  },

  // 22. Icon: Chest armor
  {
    name: "icon_chest",
    scale: 2,
    size: 16,
    palette: {
      k: OUTLINE,
      w: "#e8eef5",
      s: "#94a2b3",
      d: "#535f70",
      g: "#ffd019",
    },
    grid: withOutline([
      "..www......www..",
      ".wwssw....wsssd.",
      ".wsssgwwwwgsssd.",
      ".wssssggggssssd.",
      ".dssssssssssssd.",
      "..ddssssssssdd..",
      "...dssssssssd...",
      "...dsssggsssd...",
      "...dssssssssd...",
      "...dssssssssd...",
      "...dggggggggd...",
      "...dddddddddd...",
      "....dddddddd....",
      "................",
      "................",
      "................",
    ]),
  },

  // 23. Icon: Gloves
  {
    name: "icon_gloves",
    scale: 2,
    size: 16,
    palette: {
      k: OUTLINE,
      h: "#c78550",
      b: "#8c5228",
      d: "#573014",
      g: "#ffd019",
    },
    grid: withOutline([
      "................",
      "....hh.hh.hh....",
      "...hhb.bb.bbh...",
      "...hbbbbbbbbh...",
      "..hhbbbbbbbbbd..",
      "..hbbbbbbbbbbd..",
      "..hbbbbbbbbbbd..",
      "...dbbbbbbbbd...",
      "...dggggggggd...",
      "...dhhhhhhhhd...",
      "...dbbbbbbbbd...",
      "....dddddddd....",
      "................",
      "................",
      "................",
      "................",
    ]),
  },

  // 24. Icon: Boots
  {
    name: "icon_boots",
    scale: 2,
    size: 16,
    palette: {
      k: OUTLINE,
      h: "#b87948",
      b: "#824d26",
      d: "#4c2b12",
      g: "#ffd019",
    },
    grid: withOutline([
      "................",
      "...hhhh.........",
      "...hbbb.........",
      "...hggg.........",
      "...hbbb.........",
      "...hbbbb........",
      "...hbbbbbh......",
      "...hbbbbbbhh....",
      "...hbbbbbbbbh...",
      "...dbbbbbbbbd...",
      "...dddddddddd...",
      "................",
      "................",
      "................",
      "................",
      "................",
    ]),
  },

  // 25. Icon: Ring
  {
    name: "icon_ring",
    scale: 2,
    size: 16,
    palette: {
      k: OUTLINE,
      c: "#7af3ff",
      b: "#2a9dff",
      y: "#ffe14d",
      g: "#f09f19",
      d: "#9c5600",
    },
    grid: withOutline([
      "................",
      "......cccc......",
      ".....ccbbcc.....",
      ".....cbbbbd.....",
      "....yyyyyyyy....",
      "...yyggggggyy...",
      "..yygg....ggyy..",
      "..ygd......dgy..",
      "..ygd......dgy..",
      "..dgd......dgd..",
      "...ddg....gdd...",
      "....dddddddd....",
      ".....dddddd.....",
      "................",
      "................",
      "................",
    ]),
  },

  // 26. Icon: Amulet
  {
    name: "icon_amulet",
    scale: 2,
    size: 16,
    palette: {
      k: OUTLINE,
      y: "#ffe14d",
      g: "#f09f19",
      d: "#9c5600",
      p: "#d475ff",
      v: "#8a2be2",
      w: "#ffffff",
    },
    grid: withOutline([
      ".....yy..yy.....",
      "....y......y....",
      "...y........y...",
      "...g........g...",
      "....g......g....",
      ".....gggggg.....",
      ".....yppppy.....",
      "....ygpwppgy....",
      "....ygppppgy....",
      "....dgvvvvgd....",
      ".....dgvvgd.....",
      "......dddd......",
      "................",
      "................",
      "................",
      "................",
    ]),
  },

  // 27. Skill: Basic Attack
  {
    name: "skill_basic",
    scale: 2,
    size: 16,
    palette: {
      k: OUTLINE,
      w: "#ffffff",
      s: "#cdd7e3",
      d: "#667180",
      g: "#ffd019",
    },
    grid: withOutline([
      ".............ww.",
      "............www.",
      "...........wwsw.",
      "..........wwssd.",
      ".........wwssd..",
      "........wwssd...",
      ".......wwssd....",
      "......wwssd.....",
      "....gwwssd......",
      "...gggssd.......",
      "....gggd........",
      "...gg...........",
      "..gg............",
      "................",
      "................",
      "................",
    ]),
  },

  // 28. Skill: Cleave (Golden-amber wide slash arc)
  {
    name: "skill_cleave",
    scale: 2,
    size: 16,
    palette: {
      k: OUTLINE,
      w: "#fff6cc",
      y: "#ffd019",
      o: "#f07b19",
      r: "#c0392b",
    },
    grid: withOutline([
      ".......wwww.....",
      ".....wwyyyyww...",
      "...wwyyyyyyyyw..",
      "..wyyyyooooyyy..",
      ".wyyyoorrrrooy..",
      ".wyyoorr..rrro..",
      ".yyorr..........",
      ".yyor...........",
      ".yor............",
      ".yor............",
      "..or............",
      "................",
      "................",
      "................",
      "................",
      "................",
    ]),
  },

  // 29. Skill: Shield Bash
  {
    name: "skill_shield",
    scale: 2,
    size: 16,
    palette: {
      k: OUTLINE,
      g: "#ffd019",
      o: "#c97a16",
      w: "#d8e3f0",
      s: "#7d90a8",
      b: "#3a5b8c",
    },
    grid: withOutline([
      "...gggggggggg...",
      "..gwwwwwwwwwwg..",
      "..gwbbbbbbbbwg..",
      "..gwbbbggbbbwg..",
      "..gwbbbggbbbwg..",
      "..gwbggggggbwg..",
      "..gwbbbggbbbwg..",
      "..gwbbbggbbbwg..",
      "...gwbbbbbbwg...",
      "...gsbbbbbbso...",
      "....gsbbbbsg....",
      ".....gsbbsg.....",
      "......gsgg......",
      ".......oo.......",
      "................",
      "................",
    ]),
  },

  // 30. Skill: Fireball (Bright flame inspired by reference image)
  {
    name: "skill_fireball",
    scale: 2,
    size: 16,
    palette: {
      k: OUTLINE,
      w: "#fff9b0",
      y: "#ffd019",
      o: "#ff7b00",
      r: "#e62e19",
    },
    grid: withOutline([
      ".......r........",
      "......rro.......",
      ".....rrooo......",
      "....rrooyor.....",
      "...rrooyyyoo....",
      "...rooywwyyor...",
      "..rrooywwwyorr..",
      "..rooywwwwyyor..",
      "..rooywwwwyyor..",
      "..rooyywwyyoor..",
      "...rooyyyyoor...",
      "...rroooooorr...",
      "....rrrrrrrr....",
      ".....rrrrrr.....",
      "................",
      "................",
    ]),
  },

  // 31. Skill: Frost Nova
  {
    name: "skill_frost",
    scale: 2,
    size: 16,
    palette: {
      k: OUTLINE,
      w: "#ffffff",
      c: "#8ff7ff",
      b: "#36b8ff",
      d: "#1d63b8",
    },
    grid: withOutline([
      ".......cc.......",
      "...c...ww...c...",
      "....c..cc..c....",
      "..c..cbbbbc..c..",
      "...ccbbwwbbcc...",
      "....bbwwwwbb....",
      ".ccbbwwccwwbbcc.",
      ".wwccwcwwcwccww.",
      ".ccbbwwccwwbbcc.",
      "....bbwwwwbb....",
      "...ccbbwwbbcc...",
      "..c..cbbbbc..c..",
      "....c..cc..c....",
      "...c...dd...c...",
      ".......dd.......",
      "................",
    ]),
  },

  // 32. Skill: Rapid Shot (Triple arrows)
  {
    name: "skill_rapid",
    scale: 2,
    size: 16,
    palette: {
      k: OUTLINE,
      w: "#ffffff",
      s: "#b8c7d9",
      t: "#9c6234",
      g: "#a3d977",
    },
    grid: withOutline([
      "..........ww....",
      ".........wwss...",
      "........tt......",
      "..g....tt...ww..",
      "..gg..tt...wwss.",
      ".....tt...tt....",
      "..g......tt.....",
      "..gg....tt..ww..",
      ".......tt..wwss.",
      "......tt..tt....",
      "..g......tt.....",
      "..gg....tt......",
      ".......tt.......",
      "................",
      "................",
      "................",
    ]),
  },

  // 33. Skill: Evade (Yellow lightning bolt matching reference image)
  {
    name: "skill_evade",
    scale: 2,
    size: 16,
    palette: {
      k: OUTLINE,
      w: "#fff8b8",
      y: "#ffd919",
      o: "#f59e0b",
    },
    grid: withOutline([
      ".......wwwww....",
      "......wwyyyy....",
      ".....wyyyyo.....",
      "....wyyyyo......",
      "...wyyyyo.......",
      "..wyyyyyyyyy....",
      "..yyyyyyyyyyo...",
      "......yyyyoo....",
      ".....yyyyo......",
      "....yyyyo.......",
      "...yyyyo........",
      "..yyyoo.........",
      "..yyo...........",
      "..oo............",
      "................",
      "................",
    ]),
  },
];

fs.mkdirSync(OUT_DIR, { recursive: true });
for (const sprite of SPRITES) {
  const png = renderGrid(sprite.name, sprite.grid, sprite.palette, sprite.scale, sprite.size);
  const outPath = path.join(OUT_DIR, `${sprite.name}.png`);
  fs.writeFileSync(outPath, png);
  console.log(`Generated ${outPath} (${png.length} bytes)`);
}
console.log(`Total PNGs generated: ${SPRITES.length}`);
