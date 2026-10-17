/* Blue en module ES : `import Blue from 'blue-agent'` (ou ce fichier).

   Le cœur reste un seul script (src/blue.js), qui pose window.Blue ; ce
   module le charge pour son effet et en rend l'interface, pour une
   application construite avec un empaqueteur (Vite, webpack, esbuild). Les
   styles s'importent à part : `import 'blue-agent/blue.css'`, et le dossier
   assets/ doit être servi (l'option `assets` dit où). */
import './blue.js';

const Blue = window.Blue;
export const { monter, relais, version, textes } = Blue;
export default Blue;
