export type BikeId = 'cross' | 'ebike' | 'mamachari' | 'kids' | 'cargo';
export interface BikeSpec { id: BikeId; /** rider + bike, kg */ mass: number; /** easy sustained power, W */ easy: number; /** pushing, W */ push: number; cda: number; crr: number; /** wheel radius, m */ wheel: number; /** front wheel, if it is another size */ wheelF?: number; /** room it takes in a picture, next to a cross bike */ view: number; /** longer than the others, from the middle to either end, m */ long?: number; /** a child rides along, in a seat behind or a box in front */ passenger?: true; /** shown on the bicycle screen only while Shift is held, and fetched only then */ hidden?: true; /** cruise speed the rider settles at, m/s */ cruise: number; maxSpeed: number; assist: boolean; gears: number[]; rider: 'adult' | 'child'; lean: number; color: string }
export const BIKES: Record<BikeId, BikeSpec> = {
  cross: { id: 'cross', mass: 81, easy: 95, push: 190, cda: 0.44, crr: 0.0055, wheel: 0.342, cruise: 6.1, maxSpeed: 14.5, assist: false, gears: [1.5, 1.9, 2.4, 3.0, 3.7, 4.5], rider: 'adult', lean: 0.62, view: 1, color: '#1c6e8c' },
  ebike: { id: 'ebike', mass: 95, easy: 80, push: 150, cda: 0.5, crr: 0.007, wheel: 0.348, cruise: 6.2, maxSpeed: 13.5, assist: true, gears: [1.4, 1.9, 2.5, 3.2, 4.0], rider: 'adult', lean: 0.5, view: 1, color: '#3b4249' },
  mamachari: { id: 'mamachari', mass: 110, easy: 85, push: 165, cda: 0.58, crr: 0.009, wheel: 0.33, cruise: 4.7, maxSpeed: 11, assist: false, gears: [1.9, 2.5, 3.3], rider: 'adult', lean: 0.2, view: 1, passenger: true, color: '#b7413a' },
  kids: { id: 'kids', mass: 33, easy: 38, push: 80, cda: 0.3, crr: 0.011, wheel: 0.254, cruise: 3.7, maxSpeed: 8.5, assist: false, gears: [1.3, 1.6, 2.0, 2.5, 3.0, 3.6], rider: 'child', lean: 0.42, view: 0.73, color: '#ff5fa2' },
  cargo: { id: 'cargo', mass: 152, easy: 85, push: 160, cda: 0.68, crr: 0.009, wheel: 0.335, wheelF: 0.255, cruise: 5.4, maxSpeed: 11.5, assist: true, gears: [1.2, 1.6, 2.1, 2.8, 3.6], rider: 'adult', lean: 0.15, view: 1.25, long: 0.35, passenger: true, hidden: true, color: '#34373b' },
};
/** Whose painted face each person wears. The same three people appear on every bicycle. */
export const FACES: Record<`rider_${BikeId}` | 'passenger', string> = { rider_cross: 'blond', rider_ebike: 'dark', rider_mamachari: 'dark', rider_kids: 'girl', rider_cargo: 'blond', passenger: 'girl' };
export const BIKE_IDS = Object.keys(BIKES) as BikeId[];
/** Every model a bicycle needs. */
export const modelsOf = (b: BikeId) => [`bike_${b}`, `rider_${b}`, ...(BIKES[b].passenger ? [`passenger_${b}`] : [])];
