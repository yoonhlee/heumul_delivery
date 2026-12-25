export const G = { STATIC: 1, CARGO: 2, PLAYER: 4, GATE: 8, OFF: 16, BRIDGE: 32, DEBRIS: 64 };
export const groups = (member, filter) => ((member << 16) | filter) >>> 0;
export const GR = {
  static: groups(G.STATIC, G.CARGO | G.PLAYER | G.DEBRIS),
  off: groups(G.OFF, G.CARGO | G.PLAYER | G.DEBRIS),
  bridge: groups(G.BRIDGE, G.CARGO | G.PLAYER | G.DEBRIS),
  rope: groups(G.BRIDGE, G.CARGO),
  gate: groups(G.GATE, G.CARGO | G.PLAYER | G.DEBRIS),
  cargo: groups(G.CARGO, G.STATIC | G.PLAYER | G.GATE | G.OFF | G.BRIDGE),
  duck: groups(G.CARGO, G.PLAYER | G.GATE), // 숙인 기린 목
  player: groups(G.PLAYER, G.STATIC | G.PLAYER | G.CARGO | G.GATE | G.OFF | G.BRIDGE),
  playerFlat: groups(G.PLAYER, G.STATIC | G.OFF | G.BRIDGE),
  playerGhost: groups(G.PLAYER, G.STATIC | G.GATE | G.OFF | G.BRIDGE),
  debris: groups(G.DEBRIS, G.STATIC | G.OFF | G.BRIDGE | G.GATE),
  groundRay: groups(G.PLAYER, G.STATIC | G.CARGO | G.OFF | G.BRIDGE | G.GATE),
  groundRayHold: groups(G.PLAYER, G.STATIC | G.OFF | G.BRIDGE | G.GATE),
  cargoRay: groups(G.PLAYER, G.CARGO),
  worldRay: groups(G.DEBRIS, G.STATIC | G.OFF | G.BRIDGE),
};
