import { Game } from './game';
const game = new Game(document.getElementById('view') as HTMLCanvasElement);
(window as unknown as { __game: Game }).__game = game;
game.boot().catch((e: unknown) => { console.error(e); game.ui?.error('The scenery didn’t load', 'Check your connection, then reload the page. Any saved ride is safe.'); });
