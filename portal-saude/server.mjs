import {createPortal} from './portal.mjs';
if(process.env.M1M_SAUDE_PORTAL_ENABLED!=='true'){console.error('Portal desabilitado.');process.exit(1);}
const config={microsite:{enabled:process.env.M1M_SAUDE_MICROSITE_PORTAL_ENABLED==="true",requestsEnabled:process.env.M1M_SAUDE_MICROSITE_REQUESTS_ENABLED==="true"},ingress:{proxyIp:process.env.M1M_PORTAL_TRUSTED_PROXY_IP,ipSecretHex:process.env.M1M_PORTAL_IP_SECRET_HEX},publicOrigin:'https://app.m1mconnect.com.br',clinic:{slug:'clinicor',hostname:'clinicor-provisorio-96e024cc.saude.m1mconnect.com.br',basicUsername:process.env.M1M_PORTAL_BASIC_USERNAME,basicPassword:process.env.M1M_PORTAL_BASIC_PASSWORD}};
const port=Number(process.env.PORT||8080);
if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Porta invalida');
const server=createPortal(config);
server.requestTimeout=25000;server.headersTimeout=10000;server.keepAliveTimeout=5000;server.maxHeadersCount=40;
server.listen(port,'0.0.0.0',()=>console.log('Portal de acesso pronto para ingresso HTTPS autenticado.'));
