const net = require('net');
const url = process.argv[2];
if (!url) { console.error('Usage: node inspect-cdp2.cjs <ws-url>'); process.exit(1); }

const wsUrl = new URL(url);
const key = Buffer.from(Math.random().toString().slice(2)).toString('base64');
const sock = net.connect(parseInt(wsUrl.port), wsUrl.hostname);
let upgraded = false, buffer = Buffer.alloc(0), msgId = 1, pendingResponses = 0;

function sendFrame(data) {
  const payload = Buffer.from(JSON.stringify(data));
  const len = payload.length;
  let header;
  if (len < 126) { header = Buffer.alloc(2); header[0] = 0x81; header[1] = len; }
  else if (len < 65536) { header = Buffer.alloc(4); header[0] = 0x81; header[1] = 126; header.writeUInt16BE(len, 2); }
  else { header = Buffer.alloc(10); header[0] = 0x81; header[1] = 127; header.writeBigUInt64BE(BigInt(len), 2); }
  sock.write(Buffer.concat([header, payload]));
}

function parseFrame(buf) {
  if (buf.length < 2) return null;
  const len = buf[1] & 0x7f;
  let offset = 2;
  if (len === 126) { offset = 4; if (buf.length < 4) return null; }
  else if (len === 127) { offset = 10; if (buf.length < 10) return null; }
  const dataLen = len < 126 ? len : (len === 126 ? buf.readUInt16BE(2) : Number(buf.readBigUInt64BE(2)));
  if (buf.length < offset + dataLen) return null;
  return { data: buf.slice(offset, offset + dataLen).toString(), consumed: offset + dataLen };
}

function evalJS(expr) {
  sendFrame({ id: msgId++, method: 'Runtime.evaluate', params: { expression: expr, returnByValue: true } });
  pendingResponses++;
}

sock.on('connect', () => {
  sock.write(`GET ${wsUrl.pathname}${wsUrl.search} HTTP/1.1\r\nHost: ${wsUrl.host}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${key}\r\nSec-WebSocket-Version: 13\r\n\r\n`);
});

sock.on('data', (data) => {
  buffer = Buffer.concat([buffer, data]);
  if (!upgraded) {
    const idx = buffer.indexOf('\r\n\r\n');
    if (idx >= 0) {
      upgraded = true;
      buffer = buffer.slice(idx + 4);
      // Enable console output
      sendFrame({ id: msgId++, method: 'Runtime.enable' });
      pendingResponses++;
      // Check DOM state
      evalJS(`
        JSON.stringify({
          inputBar: !!document.querySelector('.pi-composer'),
          allBtns: Array.from(document.querySelectorAll('button')).map(b => ({
            text: b.textContent.trim().slice(0,30),
            rect: b.getBoundingClientRect ? {x: Math.round(b.getBoundingClientRect().x), y: Math.round(b.getBoundingClientRect().y), w: Math.round(b.getBoundingClientRect().width)} : null
          })).filter(b => b.text.length > 0 && b.text.length < 30).slice(-15),
          portalMenus: document.body.querySelectorAll('.pi-control-menu').length,
          errors: window.__errors || []
        })
      `);
    }
  } else {
    while (buffer.length > 0) {
      const frame = parseFrame(buffer);
      if (!frame) break;
      try {
        const msg = JSON.parse(frame.data);
        if (msg.method === 'Runtime.consoleAPICalled') {
          console.log('CONSOLE:', msg.params.args.map(a => a.value || a.description || '').join(' '));
        } else if (msg.method === 'Runtime.exceptionThrown') {
          console.log('EXCEPTION:', msg.params.exceptionDetails.text, msg.params.exceptionDetails.exception?.description?.slice(0,300));
        } else if (msg.id) {
          pendingResponses--;
          if (msg.result && msg.result.result) {
            console.log('EVAL RESULT:', typeof msg.result.result.value === 'string' ? msg.result.result.value : JSON.stringify(msg.result.result.value || msg.result.result).slice(0,800));
          }
          if (pendingResponses <= 0) { sock.end(); setTimeout(() => process.exit(0), 200); }
        }
      } catch(e) {}
      buffer = buffer.slice(frame.consumed);
    }
  }
});
sock.on('error', (e) => { console.error('Socket error:', e.message); process.exit(1); });
setTimeout(() => { console.log('TIMEOUT'); process.exit(0); }, 10000);
