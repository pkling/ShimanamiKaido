import { T } from './core/i18n';
import { Game } from './game';
const game = new Game(document.getElementById('view') as HTMLCanvasElement);
(window as unknown as { __game: Game }).__game = game;
game.boot().catch((e: unknown) => { console.error(e); game.ui?.error(T().error.load, T().error.loadNote); });
