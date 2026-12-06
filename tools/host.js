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
const net = require('net');
const http = require('http');
const os = require('os');
const fs = require('fs');
const path = require('path');

const WANTED_PORT = Number(process.env.PORT) || 3000;
const NO_TUNNEL = process.argv.includes('--lan-only');
const children = [];
let PORT = WANTED_PORT;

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

// ---------- 0. is the port free? ----------
// Without this the server dies with a raw EADDRINUSE stack trace, which tells a
// non-technical host nothing at all. Usually it means they already have the game
// running in another window.
function portFree(port) {
  return new Promise((resolve) => {
    const probe = net.createServer();
    probe.once('error', () => resolve(false));
    probe.once('listening', () => probe.close(() => resolve(true)));
    // No host argument, so this binds exactly the way server.js does (dual-stack "::").
    // Probing 0.0.0.0 instead gives a false "free" on Windows when something already
    // holds the IPv6 any-address, and then the real server dies with EADDRINUSE.
    probe.listen(port);
  });
}

// Is the thing already on that port our own game? Then say so plainly.
function isLapRush(port) {
  return new Promise((resolve) => {
    const req = http.get({ host: '127.0.0.1', port, path: '/clips.json', timeout: 1500 }, (res) => {
      let body = '';
      res.on('data', (c) => { body += c; if (body.length > 4000) req.destroy(); });
      res.on('end', () => {
        try { const j = JSON.parse(body); resolve(!!(j && j.happy && j.mystery)); } catch (e) { resolve(false); }
      });
    });
    req.on('error', () => resolve(false));
    req.on('timeout', () => { req.destroy(); resolve(false); });
  });
}

async function choosePort() {
  if (await portFree(WANTED_PORT)) return WANTED_PORT;

  if (await isLapRush(WANTED_PORT)) {
    banner([
      'Lap Rush is ALREADY running on this computer.',
      '',
      'Look for the other black window - it has your link in it.',
      '',
      'If you want to start fresh, close that window first,',
      'then run this again.',
    ]);
    process.exit(0);
  }

  // something else owns it (another app, or a half-dead copy): step aside quietly
  for (let p = WANTED_PORT + 1; p <= WANTED_PORT + 20; p++) {
    if (await portFree(p)) {
      console.log(`  Port ${WANTED_PORT} is taken by something else - using ${p} instead.\n`);
      return p;
    }
  }
  banner([
    'Could not find a free port to run on.',
    '',
    'Restarting the computer is the simplest fix.',
  ]);
  process.exit(1);
}

// ---------- 1. the game server ----------
async function main() {
  PORT = await choosePort();

  console.log('Starting the Lap Rush server…');
  // Piped rather than inherited so everything also lands in a log file. When the server
  // dies, the reason has usually scrolled off the screen - this keeps it.
  const logPath = path.join(__dirname, '..', 'last-run.log');
  const log = fs.createWriteStream(logPath, { flags: 'w' });
  const server = spawn(process.execPath, [require.resolve('../server.js')], {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, PORT: String(PORT) },
  });
  children.push(server);

  const tailLines = [];
  const keep = (chunk) => {
    const text = chunk.toString();
    process.stdout.write(text);
    log.write(text);
    for (const line of text.split('\n')) {
      if (line.trim()) tailLines.push(line);
    }
    while (tailLines.length > 40) tailLines.shift();
  };
  server.stdout.on('data', keep);
  server.stderr.on('data', keep);

  server.on('exit', (code) => {
    if (code === 0) { console.log('\nThe game server stopped.'); shutdown(0); return; }
    // show why, right here, instead of making them scroll
    const why = tailLines.filter((l) => /Error|error|CRASH|throw|at /.test(l)).slice(-12);
    banner([
      'The game server stopped unexpectedly.',
      '',
      ...(why.length ? ['Last thing it said:'] : ['Nothing obvious was logged.']),
      ...why.map((l) => '  ' + l.trim().slice(0, 100)),
      '',
      'The full log is in:  last-run.log',
      'Start the game again to carry on.',
    ]);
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
  const scan = (chunk) => {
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
    // Surface real tunnel problems only. "stream N canceled by remote with error
    // code 0" is a browser hanging up on a video it has finished buffering - it
    // happens constantly with the reaction clips and means nothing is wrong.
    const noise = /canceled by remote|context canceled|error code 0|level=info|Request failed error="stream/i;
    if (/ERR|error|failed/i.test(text) && !noise.test(text)) {
      process.stderr.write('  [tunnel] ' + text.trim().slice(0, 300) + '\n');
    }
  };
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
      console.error(`
The tunnel exited (code ${code}). The game is still running locally.`);
      banner(lanAddresses().map((u) => 'Friends on your Wi-Fi:  ' + u));
    }
  });

  setTimeout(() => {
    if (!shown) console.log('  …still setting up the tunnel. This can take up to a minute the first time.');
  }, 20000);
}

main().catch((e) => {
  console.error('\nSomething went wrong starting up:', e && e.message);
  shutdown(1);
});
