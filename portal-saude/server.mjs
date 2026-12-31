import {createPortal} from './portal.mjs';
import {openSync,closeSync,fstatSync,readFileSync,constants} from 'node:fs';
import {isAbsolute} from 'node:path';
function getRuntimeSecrets(path){
  if(!path)return {ipSecretHex:process.env.M1M_PORTAL_IP_SECRET_HEX,basicUsername:process.env.M1M_PORTAL_BASIC_USERNAME,basicPassword:process.env.M1M_PORTAL_BASIC_PASSWORD};
  let fd;try{
    if(!isAbsolute(path))throw Error('path');
    fd=openSync(path,constants.O_RDONLY|(constants.O_NOFOLLOW||0));const st=fstatSync(fd);
    if(!st.isFile()||st.size>4096||st.size<2||(process.platform!=='win32'&&(st.mode&0o077)!==0))throw Error('file');
    const v=JSON.parse(readFileSync(fd,'utf8'));
    if(!v||Object.keys(v).sort().join(',')!=='basicPassword,basicUsername,ipSecretHex'||!['basicPassword','basicUsername','ipSecretHex'].every(k=>typeof v[k]==='string'))throw Error('config');
    return v;
  }catch{throw Error('Arquivo privado de configuracao indisponivel ou invalido.');}finally{if(fd!==undefined)closeSync(fd);}
}
const enabled=process.env.M1M_SAUDE_PORTAL_ENABLED==='true';
const probe=process.env.M1M_SAUDE_PORTAL_PROBE_ENABLED==='true';
if(enabled===probe){console.error('Portal desabilitado ou modos conflitantes.');process.exit(1);}
const secrets=probe?{ipSecretHex:'0'.repeat(64),basicUsername:'probe',basicPassword:'probe'}:getRuntimeSecrets(process.env.M1M_PORTAL_SECRET_FILE);
const config={microsite:{enabled:enabled&&process.env.M1M_SAUDE_MICROSITE_PORTAL_ENABLED==='true',requestsEnabled:enabled&&process.env.M1M_SAUDE_MICROSITE_REQUESTS_ENABLED==='true'},ingress:{proxyIp:process.env.M1M_PORTAL_TRUSTED_PROXY_IP,ipSecretHex:secrets.ipSecretHex},publicOrigin:'https://app.m1mconnect.com.br',clinic:{slug:'clinicor',hostname:'clinicor-provisorio-96e024cc.saude.m1mconnect.com.br',basicUsername:secrets.basicUsername,basicPassword:secrets.basicPassword}};
const port=Number(process.env.PORT||8080);
if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Porta invalida');
// Probe is physically incapable of sending a request to Clinicor. It runs the real gateway ingress checks with an entirely synthetic transport.
const probeTransport=async(_url,options)=>{const ip=options.headers.get('x-m1m-portal-ip');if(options.method==='POST'){return new Response(ip==='198.51.100.42'||ip==='2001:db8::42'?'SPOOF_ACCEPTED':ip?'INGRESS_OK':'INGRESS_MISSING',{status:ip==='198.51.100.42'||ip==='2001:db8::42'?409:ip?200:403,headers:{'content-type':'text/plain'}});}return new Response('Portal em preparacao.',{status:503,headers:{'content-type':'text/plain'}});};
const server=createPortal(config,probe?{transport:probeTransport}:{});
server.requestTimeout=25000;server.headersTimeout=10000;server.keepAliveTimeout=5000;server.maxHeadersCount=40;
server.listen(port,'0.0.0.0',()=>console.log(probe?'Verificacao de ingresso sem acesso a Clinicor.':'Portal de acesso pronto para ingresso HTTPS autenticado.'));
