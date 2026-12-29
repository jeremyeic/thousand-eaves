// ===== PROTOCOL: compact moves + messages, shared by internet, nearby and sound =====
const P = (() => {
const b36 = (n,w) => n.toString(36).padStart(w,'0'), UNDO_DEPTH = 12, SETS = 'a';       // which rules: a the first ones. A copy that doesn't know the letter must wait for an update
const MOVE = /^(u|e|n|w|d[0-3]|p[0-5][0-9a-z]{2}[0-3])$/;
// FNV-1a over everything that matters for play (not names, playback or whose screen it is)
const canon = S => JSON.stringify([S.n,S.map,S.x,S.rng,S.round,S.on,S.cur,S.first,S.b.c,S.b.p,S.b.pr,S.b.v,S.b.left,S.hand,S.deck,S.show,S.need,S.twice,S.ask,S.sum,S.past,S.over]);
function fnv(s){ let h=0x811c9dc5; for(let i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h,0x01000193)>>>0; } return h>>>0; }
const check = S => (fnv(canon(S))%36).toString(36), shortHash = s => b36(fnv('ea:'+s)%1679616,4), stateHash = S => b36(fnv(canon(S))%1679616,4).toUpperCase();
function rand(n){ let g=''; const a=new Uint8Array(n); crypto.getRandomValues(a); for(const x of a) g+=(x%36).toString(36); return g; }
const newGid = () => rand(5), rand3 = () => rand(3), cleanName = s => String(s||'').replace(/[^A-Za-z0-9 ._-]/g,'').trim().slice(0,8);
const seatsN = n => E.SEATS.slice(0,Math.max(2,Math.min(4,n||2)));
// A game is replayed as a short stack of states, so 'u' (undo) can go to the one before. An undo is never refused here:
// lists of moves are replayed by other devices and saved games. Whether it is offered is up to the page.
const fresh = G => [E.newGame({gid:G.gid,n:G.n||2,map:G.map||'a',x:G.x||0})];
function step(stack,code){
  if(!MOVE.test(code)) throw new Error('Unknown move code '+code);
  const top=stack[stack.length-1]; if(code==='u'){ if(stack.length<2) return stack; const back=Object.assign({},stack[stack.length-2],{v:top.v+1,fx:[{k:'undo',w:top.by}]}); return [...stack.slice(0,-2),back]; }
  return [...stack.slice(-UNDO_DEPTH),E.apply(top,code)];
}
// What a step from a to b brought to light that nobody could know before. A step that brought nothing may be taken back in the same turn.
const news = (a,b) => a.deck.length!==b.deck.length||a.round!==b.round||a.rng!==b.rng?'tile':JSON.stringify(a.show)!==JSON.stringify(b.show)?'tile':'';
function replay(G,upto){ let st=fresh(G); const n=upto==null?G.moves.length:upto; for(let i=0;i<n;i++) st=step(st,G.moves[i]); return st; }
// ---- messages: one line each, at most 20 characters, except the internet-only snapshot S. Move numbers have two base-36 digits
// (1295 at most): the shared SYNC block reads them that way. After the game's code: rules letter, map letter, players, options (one hex digit), host's seat
const setOf = () => 'a', X1 = x => (x&15).toString(16);
const bots = G => Object.keys(G.bots||{}).sort().map(s => s+G.bots[s]).join('');
const head5 = (G,seat) => setOf(G)+(G.map||'a')+(G.n||2)+X1(G.x)+seat;
const msgN = G => 'N'+G.gid+head5(G,G.hostSeat)+cleanName(G.names[G.hostSeat]);                      // the invite
const msgC = G => bots(G) ? ['C'+G.gid+bots(G)] : [];                                                // computer players: seat and level
const msgH = (G,name,seat) => 'H'+G.gid+G.nonce+(seat||'-')+cleanName(name);                          // a guest asks the host for a seat, perhaps a certain one
const msgK = (G,seat,nonce,name) => 'K'+G.gid+(seat||'-')+nonce+cleanName(name);                     // the host gives it one (- when full)
const msgM = (G,i,chk) => 'M'+G.gid+b36(i,2)+G.moves[i]+chk;
const msgX = (G,seat) => 'X'+G.gid+seat, msgY = (G,seat) => 'Y'+G.gid+seat, msgA = (G,seat,id) => 'A'+G.gid+seat+(id||'-');
const msgL = (G,seat) => 'L'+G.gid+seat+cleanName(G.names[seat]);                                    // somebody changed their name
const msgR = G => 'R'+G.gid+b36(Math.min(G.moves.length,1295),2)+rand3();                           // "I have this many moves"
const msgS = G => 'S'+G.gid+head5(G,G.role==='local'?'L':G.hostSeat||'A')+'|'+(bots(G)||'-')+'|'+seatsN(G.n).map(s => cleanName(G.names[s])).join('|')+'|'+G.moves.join('.');
const readBots = (t,n) => { const o={}; if(t&&t!=='-') for(const [,s,l] of t.matchAll(/([A-D])([0-2])/g)) if(E.SEATS.indexOf(s)<n) o[s]=+l; return o; };
function head(rest){ const m=/^([a-z])([a-z])([2-9])([0-9a-f])([A-DL])/.exec(rest); if(!m) return null; const n=+m[3], x=parseInt(m[4],16), newer=!SETS.includes(m[1])||!E.MAPS[m[2]]||n>4; if(!newer&&m[5]!=='L'&&E.SEATS.indexOf(m[5])>=n) return null; return {set:m[1],map:m[2],n,x,hostSeat:m[5],newer}; }
function parse(t){
  t=String(t||'').trim(); const type=t[0], gid=t.slice(1,6), rest=t.slice(6); if(!/^[0-9a-z]{5}$/.test(gid)) return null;
  if(type==='S'){
    const h=head(rest), q=rest.slice(5).split('|'); if(!h) return null; if(h.newer) return {type,gid,...h}; if(q[0]!==''||q.length!==h.n+3) return null;
    const moves=q[h.n+2]?q[h.n+2].split('.'):[]; if(moves.some(c => !MOVE.test(c))) return null;
    return {type,gid,...h,bots:readBots(q[1],h.n),names:Object.fromEntries(seatsN(h.n).map((s,i) => [s,cleanName(q[i+2])||'Player '+(i+1)])),moves};
  }
  if(t.length>20||t.length<7) return null; let m;
  if(type==='N'){ const h=head(rest); return h&&h.hostSeat!=='L'?{type,gid,...h,name:cleanName(rest.slice(5))||'Host'}:null; }
  if(type==='C') return /^([A-D][0-2]){1,3}$/.test(rest)?{type,gid,bots:readBots(rest,4)}:null;
  if(type==='H') return (m=/^([0-9a-z]{3})([A-D-])(.*)$/.exec(rest))?{type,gid,nonce:m[1],seat:m[2]==='-'?null:m[2],name:cleanName(m[3])||'Guest'}:null;
  if(type==='K') return (m=/^([A-D-])([0-9a-z]{3})(.*)$/.exec(rest))?{type,gid,seat:m[1]==='-'?null:m[1],nonce:m[2],name:cleanName(m[3])||'Guest'}:null;
  if(type==='M'){ const code=rest.slice(2,-1); return /^[0-9a-z]{2}/.test(rest)&&MOVE.test(code)?{type,gid,i:parseInt(rest.slice(0,2),36),code,chk:rest.slice(-1)}:null; }
  if(type==='X'||type==='Y') return /^[A-D]$/.test(rest)?{type,gid,seat:rest}:null;
  if(type==='A') return /^[A-D]([0-9a-z]{8}|-)$/.test(rest)?{type,gid,seat:rest[0],id:rest[1]==='-'?null:rest.slice(1)}:null;
  if(type==='L') return (m=/^([A-D])(.+)$/.exec(rest))&&cleanName(m[2])?{type,gid,seat:m[1],name:cleanName(m[2])}:null;
  if(type==='R') return /^[0-9a-z]{5}$/.test(rest)?{type,gid,n:parseInt(rest.slice(0,2),36),nonce:rest.slice(2)}:null;
  return null;
}
return {SETS,setOf,X1,MOVE,UNDO_DEPTH,step,news,replay,fresh,seatsN,check,shortHash,stateHash,newGid,rand3,cleanName,msgN,msgC,msgH,msgK,msgM,msgX,msgY,msgA,msgR,msgL,msgS,parse,fnv};
})();
