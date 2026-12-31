import "server-only";
const ORIGEM="https://app.m1mconnect.com.br";
const SLUG="clinicor";
const INSTANCIA="saude-96e024cc7fc74c43b30ccdca300fe89d";
const EMPRESA="625875e1-8fea-498d-b3bb-99bbc71cd5c9";
const HOST="clinicor-provisorio-96e024cc.saude.m1mconnect.com.br";
export function portalSaudeDisponivel(endpoint:string,instancia:string,companyId?:string):boolean{
  if(process.env.M1M_SAUDE_CONVITES_PORTAL_ENABLED!=="true"||instancia!==INSTANCIA||(companyId!==undefined&&companyId!==EMPRESA))return false;
  try{const u=new URL(endpoint);return u.href==="https://"+HOST+"/api/gestao-tecnica.php";}catch{return false;}
}
export function linkEntradaSaude(){return ORIGEM+"/saude/"+SLUG;}
export function linkConviteSaude(token:unknown){if(typeof token!=="string"||!/^[a-f0-9]{64}$/.test(token))throw new Error("CONVITE_INVALIDO");return ORIGEM+"/saude/"+SLUG+"/recepcao/primeiro-acesso.php#token="+token;}
