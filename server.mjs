// Single development entry: game assets and multiplayer APIs share one port.
import { startNetworkServers } from './network-server.mjs';
import { spawn } from 'node:child_process';

let browserOpened = false;
startNetworkServers({
  onListening({ host, port }) {
    if (process.env.npm_lifecycle_event !== 'start' || browserOpened ||
        !['127.0.0.1', 'localhost', '0.0.0.0', '::'].includes(host)) return;
    browserOpened = true;
    const url = `http://localhost:${port}/`;
    const command = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'rundll32' : 'xdg-open';
    const args = process.platform === 'win32' ? ['url.dll,FileProtocolHandler', url] : [url];
    const browser = spawn(command, args, { stdio: 'ignore', detached: true });
    browser.on('error', () => console.error(`无法自动打开浏览器，请手动访问：${url}`));
    browser.unref();
  },
});
