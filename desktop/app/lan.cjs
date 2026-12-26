'use strict';

const os = require('node:os');
const net = require('node:net');
const dgram = require('node:dgram');
const { pathToFileURL } = require('node:url');
const { randomBytes } = require('node:crypto');

const PORT = 47177;
const DISCOVERY = 47178;
const VERSION = 'meteor-lan-2';
const privateIP = ip => net.isIPv4(ip) &&
  /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.)/.test(ip);
const bits = ip => ip.split('.').reduce((a,v) => (a << 8) | Number(v), 0);
function sameNetwork(ip, nic) {
  return privateIP(ip) && ((bits(ip) ^ bits(nic.address)) & bits(nic.netmask)) === 0;
}
function broadcast(nic) {
  const n = bits(nic.address) | ~bits(nic.netmask);
  return [24,16,8,0].map(shift => (n >>> shift) & 255).join('.');
}
function interfaces() {
  return Object.entries(os.networkInterfaces()).flatMap(([name,entries]) =>
    entries.filter(n => !n.internal && privateIP(n.address) && net.isIPv4(n.netmask))
      .map(({address,netmask}) => ({name,address,netmask})));
}
const closeUDP = s => { try { s.close(); } catch {} };

// One short discovery request per interface. Only show replies from the
// responding peer's address. No service URLs or credentials in advertisements.
function discover(nic) {
  return new Promise(resolve => {
    const socket = dgram.createSocket('udp4');
    const nonce = randomBytes(8).toString('hex');
    const found = new Map();
    const timer = setTimeout(finish, 850);
    function finish() {
      clearTimeout(timer);
      closeUDP(socket);
      resolve([...found.values()]);
    }
    socket.on('error', finish);
    socket.on('message', (data, peer) => {
      if (peer.port !== DISCOVERY || !sameNetwork(peer.address,nic) || data.length > 1024) return;
      try {
        const {id,room} = JSON.parse(data);
        if (id !== nonce || !room || !/^[A-F0-9]{6}$/.test(room.code) ||
            !['leader','deathmatch'].includes(room.mode) || !['waiting','loading','playing','finished'].includes(room.phase) ||
            !Number.isInteger(room.players) || !Number.isInteger(room.maxPlayers) ||
            room.players < 1 || room.players > room.maxPlayers || room.maxPlayers !== 2 ||
            typeof room.hostName !== 'string' || found.size >= 64) return;
        found.set(peer.address, {...room,hostName:room.hostName.slice(0,16),address:peer.address});
      } catch { /* Unrelated datagram. */ }
    });
    socket.bind(0, nic.address, () => {
      const query = Buffer.from(VERSION + ' ' + nonce);
      try {
        socket.setBroadcast(true);
        socket.send(query, DISCOVERY, broadcast(nic), () => {});
        socket.send(query, DISCOVERY, nic.address, () => {});
      } catch { finish(); }
    });
  });
}

function advertise(nic, rooms) {
  const socket = dgram.createSocket({type:'udp4', reuseAddr:true});
  // If broadcast is blocked or unavailable, invitations still work over TCP.
  socket.on('error', () => closeUDP(socket));
  socket.on('message', (msg,peer) => {
    if (!sameNetwork(peer.address,nic) || msg.length !== VERSION.length + 17) return;
    const [version,id] = msg.toString().split(' ');
    if (version !== VERSION || !/^[0-9a-f]{16}$/.test(id)) return;
    const [room] = rooms.list().rooms;
    if (room) socket.send(JSON.stringify({id,room}), peer.port, peer.address, () => {});
  });
  socket.bind(DISCOVERY);
  return socket;
}

class LanRooms {
  constructor(serverFile) {
    this.serverFile = serverFile;
    this.generation = 0;
  }
  async find() {
    const adapters = interfaces();
    const rows = (await Promise.all(adapters.map(discover))).flat();
    return {adapters,rooms:[...new Map(rows.map(r=>[r.address,r])).values()]};
  }
  async host(address) {
    const nic = interfaces().find(n=>n.address===address);
    if (!nic) throw Error('请选择本机的局域网地址');
    if (this.server || this.starting) throw Error('本机已经在创建或主持房间');
    this.starting = true;
    const generation = this.generation;
    try {
      const {createNetworkServer, NetworkRooms} = await import(pathToFileURL(this.serverFile).href);
      const rooms = new NetworkRooms();
      const key = randomBytes(20).toString('hex');
      const server = createNetworkServer({rooms,allowRequest:(req,url)=>{
        if (!sameNetwork(req.socket.remoteAddress,nic) || req.headers.origin ||
            req.headers['x-meteor-lan'] !== VERSION || req.headers.host !== address+':'+PORT) return false;
        if (url.pathname==='/api/rooms/create') return req.headers['x-meteor-host']===key && !rooms.rooms.size;
        return /^\/api\/rooms\/(join|list|[A-F0-9]{6}\/(events|loadout|ready|start|loaded|sync|leave|team|rematch))$/.test(url.pathname);
      }});
      server.maxConnections = 160;
      await new Promise((resolve,reject)=>{
        server.once('error',reject);
        server.listen(PORT,address,resolve);
      });
      if (generation!==this.generation) {server.close();throw Error('已取消创建');}
      this.server = server;
      this.address = address;
      this.key = key;
      this.socket = advertise(nic, rooms);
      this.timer = setInterval(()=>{
        if (!rooms.list().rooms.length) this.close();
      }, 3000);
      return key;
    } finally {this.starting=false;}
  }
  close() {
    this.generation++;
    clearInterval(this.timer);
    if (this.socket) closeUDP(this.socket);
    this.server?.close();
    this.server?.closeAllConnections();
    this.server = this.socket = this.address = this.key = this.hostToken = null;
  }
}

module.exports = {LanRooms, PORT, VERSION, sameNetwork, interfaces, broadcast};
