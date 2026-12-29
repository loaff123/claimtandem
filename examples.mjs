const sample = {
  level: 9,
  claims: 0,
  left: 3,
  renewals: 5,
  base: 1200,
  excess: 200,
  damage: 1110,
  losses: [
    [0, 90],
    [400, 5],
    [900, 3],
    [3000, 2],
  ],
}
export const examples = [
  sample,
  { ...sample, losses: [[0, 1]] },
  { ...sample, level: 14, renewals: 1, left: 0, damage: 380, losses: [[0, 1]] },
]
