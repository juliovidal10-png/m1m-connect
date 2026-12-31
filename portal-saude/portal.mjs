import http from 'node:http';
import {createHash,createHmac} from 'node:crypto';
import {isIP} from 'node:net';
const DEFAULT_MAX_BODY=12*1024*1024;
const MAX_RESPONSE=20*1024*1024;
const ROUTES=new Set(['recepcao/index.php','recepcao/primeiro-acesso.php','recepcao/painel.php']);
// Fixed, audited public static files; no wildcard file paths, private directories or APIs.
const ASSETS=new Set(['assets/apple-touch-icon.png','assets/apple-touch-icon-v20261204-01.png','assets/favicon-192-v20261204-01.png','assets/favicon-32-v20261204-01.png','assets/favicon-512-v20261204-01.png','assets/favicon-v20261204-01.ico','assets/img/apple-touch-icon-v20261204-01.png','assets/img/institucional/logo-m1m-saude-painel.png','assets/img/institucional/logo-m1m-saude.png','assets/img/institucional/simbolo-m1m-saude.png','assets/img/logo-m1m-saude-email.png','assets/img/logo-m1m-saude-v20261204-03.webp','assets/img/logo-m1m-saude.webp','assets/img/og-m1m-saude.jpg','assets/img/profissional-saude.webp','assets/og-m1m-saude.jpg']);
const isAsset=p=>ASSETS.has(p)||/^assets\/img\/identidade\/[a-z0-9_-]{1,96}\.webp$/.test(p);
const SAFE_TYPES=/^(?:text\/html|text\/plain|application\/json|image\/(?:png|jpeg|webp|gif|x-icon|vnd.microsoft.icon)|audio\/(?:mpeg|ogg|wav|webm|mp4|x-wav))(?:\s*;|$)/i;
const headerBase={'cache-control':'no-store, private','referrer-policy':'no-referrer','x-content-type-options':'nosniff','x-frame-options':'DENY','permissions-policy':'camera=(), microphone=(self), geolocation=()','x-robots-tag':'noindex, nofollow'};
function send(res,status,msg){res.writeHead(status,{...headerBase,'content-type':'text/plain; charset=utf-8'});res.end(msg);}
function parseConfig(c){
 if(!c||typeof c!=='object')throw Error('config');
 const publicURL=new URL(c.publicOrigin);
 if(publicURL.protocol!=='https:'||publicURL.href!==publicURL.origin+'/'||publicURL.username||publicURL.password||publicURL.port)throw Error('public origin');
 // Pilot only. Multi-tenant rollout requires dedicated review; no arbitrary destination.
 if(!c.clinic||typeof c.clinic!=='object'||c.clinic.slug!=='clinicor')throw Error('clinic');
 const host=c.clinic.hostname;
 if(typeof host!=='string'||!/^clinicor-provisorio-96e024cc\.saude\.m1mconnect\.com\.br$/.test(host))throw Error('upstream allowlist');
 if(typeof c.clinic.basicUsername!=='string'||!c.clinic.basicUsername||/[:\r\n\x00]/.test(c.clinic.basicUsername)||typeof c.clinic.basicPassword!=='string'||!c.clinic.basicPassword||/[\r\n\x00]/.test(c.clinic.basicPassword))throw Error('upstream auth');
 const digest=createHash('sha256').update(host).digest('hex').slice(0,24).toUpperCase();
 const names=new Set(['M1MSAUDE'+digest+'RECEP','M1MSAUDE'+digest+'RECUP']);
 const prefix='/saude/'+c.clinic.slug+'/';
 let ingress=null;if(c.ingress!==undefined){if(!c.ingress||typeof c.ingress.proxyIp!=='string'||!isIP(c.ingress.proxyIp)||typeof c.ingress.ipSecretHex!=='string'||!/^[a-f0-9]{64}$/.test(c.ingress.ipSecretHex))throw Error('ingress config');ingress={proxyIp:c.ingress.proxyIp,ipSecret:Buffer.from(c.ingress.ipSecretHex,'hex')};}
 return {publicOrigin:publicURL.origin,publicHost:publicURL.host,prefix,host,names,ingress,basic:'Basic '+Buffer.from(c.clinic.basicUsername+':'+c.clinic.basicPassword).toString('base64')};
}
function verifiedClientIp(req,ingress){
 const peer=String(req.socket.remoteAddress||'').replace(/^::ffff:/,'');
 const claimed=req.headers['x-forwarded-for'];
 // One canonical IP only, supplied by the separately verified trusted TLS ingress.
 if(peer!==ingress.proxyIp||req.headers['x-forwarded-proto']!=='https'||typeof claimed!=='string'||!isIP(claimed))return null;
 return claimed;
}
export function signClientIp(ip,ts,body,host,secret){
 return createHmac('sha256',secret).update(['M1M-PORTAL-IP-V1',host,ip,String(ts),createHash('sha256').update(body).digest('hex')].join('\n')).digest('hex');
}
function allowedCookie(header,names){
 if(!header)return '';
 const arr=header.split(';').map(s=>s.trim()).filter(s=>{const i=s.indexOf('=');return i>0&&names.has(s.slice(0,i))&&/^[a-zA-Z0-9,-]{1,128}$/.test(s.slice(i+1));});
 if(arr.length!==new Set(arr.map(s=>s.split('=')[0])).size)throw Error('duplicate cookies');
 return arr.join('; ');
}
function rewriteCookie(raw,names,prefix){
 const [first,...attrs]=raw.split(';').map(x=>x.trim());const eq=first.indexOf('=');
 if(eq<=0||!names.has(first.slice(0,eq))||!/^([A-Za-z0-9,-]{0,128})$/.test(first.slice(eq+1)))return null;
 // Explicitly drop Domain and upstream Path; only preserve validated expiry/max-age attributes.
 const expiry=attrs.filter(x=>/^max-age=-?\d+$/i.test(x)||/^expires=[A-Za-z0-9 ,:+-]+$/i.test(x));
 return [first,'Path='+prefix+'recepcao/','Secure','HttpOnly','SameSite=Strict',...expiry].join('; ');
}
function targetPath(req,prefix){
 const raw=req.url||'/';
 if(raw.length>8192||!raw.startsWith('/')||raw.startsWith('//')||/[\x00-\x20\\#]/.test(raw))return null;
 const q=raw.indexOf('?');const pathname=q<0?raw:raw.slice(0,q),query=q<0?'':raw.slice(q);
 // Do not decode or normalize path; encoded slash, encoded dots and traversal all fail exact match.
 if(!pathname.startsWith(prefix))return null;
 const relative=pathname.slice(prefix.length);
 if(!ROUTES.has(relative)&&!isAsset(relative))return null;
 // Tokens must stay in fragments; never in query/access logs, even if provided by user.
 const p=new URLSearchParams(query);for(const k of p.keys())if(/^(?:token|senha|password|code|codigo|csrf)$/i.test(k))return null;
 return {relative,query,asset:isAsset(relative)};
}
function safeLocation(raw,upstream,c){
 if(typeof raw!=='string'||!raw||raw.length>8192||/[\x00-\x20\\]/.test(raw)||raw.startsWith('//'))return null;
 try{
  const url=new URL(raw,upstream);if(url.origin!=='https://'+c.host||url.username||url.password||url.hash||!ROUTES.has(url.pathname.slice(1)))return null;
  if(!targetPath({url:c.prefix+url.pathname.slice(1)+url.search},c.prefix))return null;
  return c.prefix+url.pathname.slice(1)+url.search;
 }catch{return null;}
}
function rewriteHTML(html,prefix){
 // Native page links/forms/fetch use relative paths. Only exact absolute static attributes are scoped.
 return html.replace(/\b(src|href)=(["'])(\/assets\/[^"'<>\s?#]+)\2/g,(all,attr,quote,asset)=>isAsset(asset.slice(1))?attr+'='+quote+prefix+asset.slice(1)+quote:all);
}
async function limitBody(req,max){let total=0;const chunks=[];for await (const chunk of req){total+=chunk.length;if(total>max)throw Error('body limit');chunks.push(chunk);}return Buffer.concat(chunks);}
async function limitResponse(r,max){let total=0;const chunks=[];if(!r.body)return Buffer.alloc(0);for await(const chunk of r.body){total+=chunk.length;if(total>max)throw Error('response limit');chunks.push(chunk);}return Buffer.concat(chunks);}
export function createPortal(config,{transport=fetch,maxBody=DEFAULT_MAX_BODY}={}){
 const c=parseConfig(config);
 return http.createServer(async(req,res)=>{
  try{
   if(req.headers.host!==c.publicHost)return send(res,404,'Endereco nao disponivel.');
   const clientIp=c.ingress?verifiedClientIp(req,c.ingress):null;if(c.ingress&&!clientIp)return send(res,403,'Ingresso invalido.');
   if((req.url===c.prefix||req.url===c.prefix.slice(0,-1))&&['GET','HEAD'].includes(req.method)){res.writeHead(302,{...headerBase,location:c.prefix+'recepcao/index.php','content-length':'0'});return res.end();}
   const t=targetPath(req,c.prefix);
   if(!t)return send(res,404,'Endereco nao disponivel.');
   if(!['GET','HEAD','POST'].includes(req.method)||t.asset&&req.method==='POST')return send(res,405,'Metodo nao permitido.');
   if(req.method==='POST'&&req.headers.origin!==c.publicOrigin)return send(res,403,'Origem invalida.');
   if(req.method==='POST'&&!/^(?:application\/x-www-form-urlencoded|multipart\/form-data)(?:;|$)/i.test(req.headers['content-type']||''))return send(res,415,'Formato nao permitido.');
   const length=Number(req.headers['content-length']||0);
   if(!Number.isFinite(length)||length<0||length>maxBody)return send(res,413,'Solicitacao muito grande.');
   const url='https://'+c.host+'/'+t.relative+t.query;
   const headers=new Headers({authorization:c.basic,accept:'*/*','accept-encoding':'identity'});
   const cookie=t.asset?'':allowedCookie(req.headers.cookie,c.names);if(cookie)headers.set('cookie',cookie);
   if(req.method==='POST'){headers.set('content-type',req.headers['content-type']);headers.set('origin','https://'+c.host);}
   if(req.headers.range&&/^bytes=\d{0,12}-\d{0,12}$/.test(req.headers.range))headers.set('range',req.headers.range);
   const body=req.method==='POST'?await limitBody(req,maxBody):undefined;
   if(c.ingress&&req.method==='POST'&&t.relative==='recepcao/index.php'){const ts=Math.floor(Date.now()/1000);headers.set('x-m1m-portal-ip',clientIp);headers.set('x-m1m-portal-ts',String(ts));headers.set('x-m1m-portal-signature',signClientIp(clientIp,ts,body,c.host,c.ingress.ipSecret));}
   const r=await transport(url,{method:req.method,headers,body,redirect:'manual',signal:AbortSignal.timeout(20000),cache:'no-store'});
   if(r.status===401&&r.headers.has('www-authenticate'))return send(res,502,'Servico temporariamente indisponivel.');
   const out={...headerBase};
   if(r.status>=300&&r.status<400){
    const loc=safeLocation(r.headers.get('location'),url,c);if(!loc)return send(res,502,'Redirecionamento invalido.');
    out.location=loc;
   }else{
    const type=r.headers.get('content-type')||'text/plain';
    if(t.asset&&!/^image\//i.test(type))return send(res,r.status===404?404:502,'Imagem indisponivel.');
    if(!SAFE_TYPES.test(type))return send(res,502,'Resposta indisponivel.');
    out['content-type']=type;
    const csp=r.headers.get('content-security-policy');if(csp)out['content-security-policy']=csp;else if(type.startsWith('text/html'))out['content-security-policy']="default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; media-src 'self' data: blob:; form-action 'self'; base-uri 'none'; frame-ancestors 'none'; object-src 'none'";
    const range=r.headers.get('content-range');if(range&&/^bytes \d+-\d+\/\d+$/.test(range))out['content-range']=range;
    if(r.headers.get('accept-ranges')==='bytes')out['accept-ranges']='bytes';
   }
   if(!t.asset){const cookies=(r.headers.getSetCookie?.()||[]).map(x=>rewriteCookie(x,c.names,c.prefix)).filter(Boolean);if(cookies.length)out['set-cookie']=cookies;}
   // Never forward proxy auth, upstream cookies outside scope, CORS, Location to other hosts, cache, or upstream headers.
   let data=req.method==='HEAD'||r.status>=300&&r.status<400?Buffer.alloc(0):await limitResponse(r,MAX_RESPONSE);
   if(out['content-type']?.startsWith('text/html'))data=Buffer.from(rewriteHTML(data.toString('utf8'),c.prefix));
   out['content-length']=String(data.length);
   res.writeHead(r.status,out);res.end(data);
  }catch(e){if(!res.headersSent)send(res,(e instanceof Error&&e.message==='body limit')?413:502,'Servico temporariamente indisponivel.');else res.destroy();}
 });
}
export function invitationLink(origin,slug,token){
 if(!/^[a-f0-9]{64}$/.test(token)||!/^[a-z0-9][a-z0-9-]{2,63}$/.test(slug))throw Error('invalid invitation');
 const u=new URL(origin);if(u.protocol!=='https:'||u.href!==u.origin+'/'||u.username||u.password||u.port)throw Error('invalid origin');
 return u.origin+'/saude/'+slug+'/recepcao/primeiro-acesso.php#token='+token;
}
