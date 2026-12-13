// The page's look first (linked in the page's head by the build, so nothing shows unstyled while
// the rest loads), then sort out signing in (and fold an account's save into this device's) before
// the game reads its saves.
import './style.css';
import { initAccount } from './account';

await initAccount();
await import('./main');
