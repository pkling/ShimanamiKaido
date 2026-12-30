export type BikeId = 'cross' | 'ebike' | 'mamachari' | 'kids';
export interface BikeSpec { id: BikeId; /** rider + bike, kg */ mass: number; /** easy sustained power, W */ easy: number; /** pushing, W */ push: number; cda: number; crr: number; /** wheel radius, m */ wheel: number; /** cruise speed the rider settles at, m/s */ cruise: number; maxSpeed: number; assist: boolean; gears: number[]; rider: 'adult' | 'child'; lean: number; color: string }
export const BIKES: Record<BikeId, BikeSpec> = {
  cross: { id: 'cross', mass: 81, easy: 95, push: 190, cda: 0.44, crr: 0.0055, wheel: 0.342, cruise: 6.1, maxSpeed: 14.5, assist: false, gears: [1.5, 1.9, 2.4, 3.0, 3.7, 4.5], rider: 'adult', lean: 0.62, color: '#1c6e8c' },
  ebike: { id: 'ebike', mass: 95, easy: 80, push: 150, cda: 0.5, crr: 0.007, wheel: 0.348, cruise: 6.2, maxSpeed: 13.5, assist: true, gears: [1.4, 1.9, 2.5, 3.2, 4.0], rider: 'adult', lean: 0.5, color: '#3b4249' },
  mamachari: { id: 'mamachari', mass: 88, easy: 85, push: 165, cda: 0.58, crr: 0.009, wheel: 0.33, cruise: 4.7, maxSpeed: 11, assist: false, gears: [1.9, 2.5, 3.3], rider: 'adult', lean: 0.2, color: '#b7413a' },
  kids: { id: 'kids', mass: 33, easy: 38, push: 80, cda: 0.3, crr: 0.011, wheel: 0.254, cruise: 3.7, maxSpeed: 8.5, assist: false, gears: [1.3, 1.6, 2.0, 2.5, 3.0, 3.6], rider: 'child', lean: 0.42, color: '#ff5fa2' },
};
export const BIKE_IDS = Object.keys(BIKES) as BikeId[];
