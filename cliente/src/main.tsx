import { createRoot } from 'react-dom/client';
import { App } from './App';
import './estilos/base.css';
import './estilos/jogo.css';
import './estilos/editor.css';

createRoot(document.getElementById('raiz')!).render(<App />);
