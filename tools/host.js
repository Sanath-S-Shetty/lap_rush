// Host Lap Rush from THIS computer and give friends a public link.
//
//   npm run host
//
// Starts the game server, then opens a Cloudflare quick tunnel so people outside your
// network can reach it. No account, no port forwarding, no router settings - the tunnel
// dials out from your machine, so your firewall never has to let anything in.
//
// The link is https, which matters: browsers only hand over a microphone on a secure
// address, so voice chat works here and does NOT work on a plain 192.168.x.x LAN address.
const { spawn } = require('child_process');
const os = require('os');

const PORT = process.env.PORT || 3000;
const NO_TUNNEL = process.argv.includes('--lan-only');
const children = [];

function shutdown(code) {
  for (const c of children) { try { c.kill(); } catch (e) { /* already gone */ } }
  process.exit(code || 0);
}
process.on('SIGINT', () => { console.log('\nShutting down…'); shutdown(0); });
process.on('SIGTERM', () => shutdown(0));

function banner(lines) {
  const width = Math.max(...lines.map((l) => l.length)) + 2;
  console.log('\n  ┌' + '─'.repeat(width) + '┐');
  for (const l of lines) console.log('  │ ' + l.padEnd(width - 1) + '│');
  console.log('  └' + '─'.repeat(width) + '┘\n');
}

function lanAddresses() {
  const out = [];
  for (const addrs of Object.values(os.networkInterfaces())) {
    for (const a of addrs || []) {
      if (a.family === 'IPv4' && !a.internal) out.push(`http://${a.address}:${PORT}`);
    }
  }
  return out;
}

// ---------- 1. the game server ----------
console.log('Starting the Lap Rush server…');
const server = spawn(process.execPath, [require.resolve('../server.js')], {
  stdio: ['ignore', 'inherit', 'inherit'],
  env: { ...process.env, PORT: String(PORT) },
});
children.push(server);
server.on('exit', (code) => {
  console.error(`\nThe game server stopped (exit ${code}).`);
  shutdown(code || 1);
});

if (NO_TUNNEL) {
  setTimeout(() => {
    banner([
      'Hosting on this computer (local network only)',
      '',
      ...lanAddresses().map((u) => 'Friends on your Wi-Fi:  ' + u),
      '',
      'Voice chat needs https, so it will NOT work on these',
      'addresses. Drop --lan-only to get a public https link.',
    ]);
  }, 1200);
  return;
}

// ---------- 2. the public tunnel ----------
// npx fetches cloudflared on first run (~30 MB) and caches it after that.
console.log('Opening a public tunnel (first run downloads cloudflared, ~30MB)…\n');
const tunnel = spawn('npx', ['-y', 'cloudflared', 'tunnel', '--url', `http://localhost:${PORT}`], {
  shell: true,                       // npx is a .cmd on Windows
  stdio: ['ignore', 'pipe', 'pipe'],
});
children.push(tunnel);

let shown = false;
function scan(chunk) {
  const text = chunk.toString();
  const m = text.match(/https:\/\/[-a-z0-9]+\.trycloudflare\.com/i);
  if (m && !shown) {
    shown = true;
    banner([
      'Lap Rush is live — your computer is the server',
      '',
      'Send your friends this link:',
      '   ' + m[0],
      '',
      'Voice chat (V) works on this link because it is https.',
      '',
      ...lanAddresses().map((u) => 'Same Wi-Fi, lower lag:  ' + u),
      '',
      'Keep this window open. Ctrl+C stops the game for everyone.',
    ]);
  }
  // surface real problems, but not cloudflared's routine chatter
  if (/ERR|error|failed/i.test(text) && !/level=info/i.test(text)) {
    process.stderr.write('  [tunnel] ' + text.trim().slice(0, 300) + '\n');
  }
}
tunnel.stdout.on('data', scan);
tunnel.stderr.on('data', scan);

tunnel.on('error', (e) => {
  console.error('\nCould not start the tunnel:', e.message);
  banner([
    'The tunnel failed, but the game IS running on this computer.',
    '',
    ...lanAddresses().map((u) => 'Friends on your Wi-Fi:  ' + u),
    '',
    'For a public link, try running this yourself in another window:',
    `   npx cloudflared tunnel --url http://localhost:${PORT}`,
  ]);
});

tunnel.on('exit', (code) => {
  if (code !== 0 && !shown) {
    console.error(`\nThe tunnel exited (code ${code}). The game is still running locally.`);
    banner(lanAddresses().map((u) => 'Friends on your Wi-Fi:  ' + u));
  }
});

setTimeout(() => {
  if (!shown) console.log('  …still setting up the tunnel. This can take up to a minute the first time.');
}, 20000);
