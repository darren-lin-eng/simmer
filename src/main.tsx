import { render } from 'preact';
import { registerSW } from 'virtual:pwa-register';
import './styles/fonts.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/screens.css';
import './styles/cook.css';
import './styles/log.css';
import './styles/settings.css';
import './styles/aero.css';
import './styles/print.css';
import { App } from './app';
import { init } from './state/store';
import { offerUpdate } from './ui/shell';

const root = document.getElementById('app');
if (root) render(<App />, root);
void init();

if ('serviceWorker' in navigator) {
  const updateSW = registerSW({
    onNeedRefresh() {
      // Never reload on its own: the person may be mid-recipe.
      offerUpdate(updateSW);
    },
  });
}
