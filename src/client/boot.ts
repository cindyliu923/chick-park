// Sort out signing in (and fold an account's save into this device's) before the game reads its saves.
import { initAccount } from './account';

await initAccount();
await import('./main');
