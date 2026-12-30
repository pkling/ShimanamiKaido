import type { Quality } from './save';
export interface Preset { dpr: number; msaa: number; bloom: boolean; shadow: number; shadowR: number; detail: number; cloudW: number; cloudSteps: number; cloudTiles: number; march: number; veg: { near: number; mid: number; far: number; density: number; grass: number; /** how far tufts reach, m */ grassR: number }; town: { near: number; far: number }; road: number }
export const PRESETS: Record<Exclude<Quality, 'auto'>, Preset> = {
  low: { dpr: 1, msaa: 0, bloom: false, shadow: 1024, shadowR: 45, detail: 1.35, cloudW: 1024, cloudSteps: 20, cloudTiles: 48, march: 8, veg: { near: 26, mid: 110, far: 620, density: 0.55, grass: 3500, grassR: 38 }, town: { near: 130, far: 1800 }, road: 500 },
  medium: { dpr: 1.25, msaa: 2, bloom: true, shadow: 2048, shadowR: 60, detail: 1.7, cloudW: 1536, cloudSteps: 28, cloudTiles: 48, march: 12, veg: { near: 40, mid: 170, far: 1100, density: 0.8, grass: 9000, grassR: 48 }, town: { near: 200, far: 3200 }, road: 800 },
  high: { dpr: 1.75, msaa: 4, bloom: true, shadow: 3072, shadowR: 75, detail: 2.1, cloudW: 2048, cloudSteps: 40, cloudTiles: 64, march: 18, veg: { near: 55, mid: 230, far: 1700, density: 1, grass: 17000, grassR: 60 }, town: { near: 300, far: 5000 }, road: 1100 },
  ultra: { dpr: 2, msaa: 4, bloom: true, shadow: 4096, shadowR: 90, detail: 2.6, cloudW: 3072, cloudSteps: 56, cloudTiles: 96, march: 26, veg: { near: 75, mid: 300, far: 2400, density: 1.15, grass: 26000, grassR: 74 }, town: { near: 420, far: 7000 }, road: 1500 },
};
/** Pick a starting tier from what the browser will tell us. Dynamic resolution handles the rest. */
export function autoQuality(gpu: string, cores: number, mobile: boolean): Exclude<Quality, 'auto'> {
  const g = gpu.toLowerCase(); if (/swiftshader|llvmpipe|software|basic render/.test(g)) return 'low';
  if (mobile) return /apple|adreno \(tm\) [789]|mali-g7[1-9]|xclipse|immortalis/.test(g) && cores >= 6 ? 'medium' : 'low';
  if (/rtx [3-9]0|rtx 50|rx [679]\d{3}|m[1-9] (max|ultra)/.test(g)) return 'ultra'; if (/rtx|gtx 1[06-9]|radeon|rx |arc|apple m|m[1-9] pro/.test(g)) return 'high'; return 'medium';
}
