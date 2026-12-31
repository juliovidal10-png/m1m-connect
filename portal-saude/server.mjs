import {createPortal} from './portal.mjs';
const enabled=process.env.M1M_SAUDE_PORTAL_ENABLED==='true';
const probe=process.env.M1M_SAUDE_PORTAL_PROBE_ENABLED==='true';
if(enabled===probe){console.error('Portal desabilitado ou modos conflitantes.');process.exit(1);}
const config={microsite:{enabled:enabled&&process.env.M1M_SAUDE_MICROSITE_PORTAL_ENABLED==='true',requestsEnabled:enabled&&process.env.M1M_SAUDE_MICROSITE_REQUESTS_ENABLED==='true'},ingress:{proxyIp:process.env.M1M_PORTAL_TRUSTED_PROXY_IP,ipSecretHex:probe?'0'.repeat(64):process.env.M1M_PORTAL_IP_SECRET_HEX},publicOrigin:'https://app.m1mconnect.com.br',clinic:{slug:'clinicor',hostname:'clinicor-provisorio-96e024cc.saude.m1mconnect.com.br',basicUsername:probe?'probe':process.env.M1M_PORTAL_BASIC_USERNAME,basicPassword:probe?'probe':process.env.M1M_PORTAL_BASIC_PASSWORD}};
const port=Number(process.env.PORT||8080);
if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Porta invalida');
// Probe is physically incapable of sending a request to Clinicor. It runs the real gateway ingress checks with an entirely synthetic transport.
const probeTransport=async(_url,options)=>{const ip=options.headers.get('x-m1m-portal-ip');if(options.method==='POST'){return new Response(ip==='198.51.100.42'||ip==='2001:db8::42'?'SPOOF_ACCEPTED':ip?'INGRESS_OK':'INGRESS_MISSING',{status:ip==='198.51.100.42'||ip==='2001:db8::42'?409:ip?200:403,headers:{'content-type':'text/plain'}});}return new Response('Portal em preparacao.',{status:503,headers:{'content-type':'text/plain'}});};
const server=createPortal(config,probe?{transport:probeTransport}:{});
server.requestTimeout=25000;server.headersTimeout=10000;server.keepAliveTimeout=5000;server.maxHeadersCount=40;
server.listen(port,'0.0.0.0',()=>console.log(probe?'Verificacao de ingresso sem acesso a Clinicor.':'Portal de acesso pronto para ingresso HTTPS autenticado.'));
