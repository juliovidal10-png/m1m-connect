"use client";
import { useEffect, useState } from "react";
import { mascaraTelefoneBR } from "@/lib/m1m-formatacao-br";

type Linha = Record<string, string | number | null | boolean>;
type Dia = { aberto: string; inicio: string; fim: string; inicio2: string; fim2: string };
type Semana = Record<string,Dia>;
const dias=["Segunda-feira","Terça-feira","Quarta-feira","Quinta-feira","Sexta-feira","Sábado","Domingo"];
const emptyDia=():Dia=>({aberto:"0",inicio:"",fim:"",inicio2:"",fim2:""});
const emptySemana=():Semana=>Object.fromEntries(dias.map((_,i)=>[String(i+1),emptyDia()]));
const campo="mt-1 w-full rounded-lg border border-[#D6E7DF] bg-white p-2.5 text-sm text-[#073F37]";
const botao="rounded-lg bg-[#006B4E] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#073F37] disabled:opacity-50";
const soft="rounded-xl border border-[#D6E7DF] bg-[#F4F8F6] p-4";
function lista(v:unknown):Linha[]{try{const r=JSON.parse(String(v));return Array.isArray(r)?r.filter(x=>x&&typeof x==="object"&&!Array.isArray(x)):[]}catch{return []}}
function semana(v:unknown):Semana{try{const x=JSON.parse(String(v));return x&&Object.keys(x).length===7?x:emptySemana()}catch{return emptySemana()}}
const novo=()=>({id:0,nome:"",especialidade:"",modelo_consulta:"ordem_chegada",modelo_retorno:"agendado",modelo_exame:"agendado"});
const modo=(v:unknown)=>v==="ordem_chegada"?"Ordem de chegada":v==="agendado"?"Agendamento":"Não definido";
const ativo=(v:unknown)=>v===1||v==="1"||v===true;
export default function ModulosOperacionais({companyId,grupo,dados,onClinica,convitesDisponivel=false,linkEntrada}:{companyId:string;grupo:string;dados:Record<string,unknown>;onClinica:()=>void;convitesDisponivel?:boolean;linkEntrada?:string}){
  const [atual,setAtual]=useState(dados);
  const [sem,setSem]=useState(()=>semana(dados.semana));
  const [pausas,setPausas]=useState(()=>Object.fromEntries(Object.entries(semana(dados.semana)).map(([k,v])=>[k,Boolean(v.inicio2||v.fim2)])));
  const [cores,setCores]=useState(()=>Object.fromEntries(["cor_principal","cor_secundaria","cor_suave"].map(k=>[k,String(dados[k]||"#006B4E")])));
  const [disp,setDisp]=useState<{id:number;profissional_id:number;dia_semana:number;inicio:string;fim:string;ativo:number}|null>(null);
  const [prof,setProf]=useState<ReturnType<typeof novo>|null>(null);
  const [usuario,setUsuario]=useState<{id:number;nome:string;email:string;perfil:string;pendente:boolean;nome_exibicao:string;cargo:string;telefone:string;ativo:number}|null>(null);
  const [ocupado,setOcupado]=useState(false);
  const [retorno,setRetorno]=useState("");
  const [erro,setErro]=useState("");
  const [convite,setConvite]=useState<{link:string;expira:string}|null>(null);
  const [copiado,setCopiado]=useState(false);
  async function gerarConvite(id:number){
    if(ocupado||!convitesDisponivel||!Number.isSafeInteger(id)||id<1)return;
    if(!window.confirm("Gerar novo convite? O anterior, caso exista, será invalidado. Nenhum e-mail será enviado."))return;
    setConvite(null);setCopiado(false);setOcupado(true);setErro("");setRetorno("");
    try{
      const r=await fetch("/api/admin/saude/gestao",{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"Content-Type":"application/json","X-M1M-Admin-Action":"saude-gestao-edicao-v1"},body:JSON.stringify({companyId,grupo:"convites",alteracoes:{usuario_id:String(id)}})});
      const j=await r.json();
      const link=j?.dados?.link,expira=j?.dados?.expira_em;
      if(!r.ok||j.companyId!==companyId||j.grupo!=="convites"||j.dados.usuario_id!==String(id)||typeof link!=="string"||!/^https:\/\/app\.m1mconnect\.com\.br\/saude\/clinicor\/recepcao\/primeiro-acesso\.php#token=[a-f0-9]{64}$/.test(link)||!/^\d{1,12}$/.test(expira)||Number(expira)<=Date.now()/1000)throw Error("Convite não confirmado. Verifique antes de tentar novamente.");
      setConvite({link,expira});
    }catch{setErro("Convite não confirmado. Verifique antes de tentar novamente.");}finally{setOcupado(false);}
  }
  async function salvar(alteracoes:Record<string,string>){
    if(ocupado)return;setOcupado(true);setRetorno("");setErro("");
    try{
      const resp=await fetch("/api/admin/saude/gestao",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json","X-M1M-Admin-Action":"saude-gestao-edicao-v1"},body:JSON.stringify({companyId,grupo,alteracoes})});
      const r=await resp.json();
      if(!resp.ok||r.companyId!==companyId||r.grupo!==grupo||!r.dados)throw Error("Não foi possível confirmar o salvamento. Atualize e confira os dados.");
      for(const [k,v] of Object.entries(alteracoes))if(r.dados[k]!==v)throw Error("Salvamento não confirmado. Reabra o módulo.");
      setAtual(r.dados);if(grupo==="horarios"){setSem(semana(r.dados.semana));setPausas(Object.fromEntries(Object.entries(semana(r.dados.semana)).map(([k,v])=>[k,Boolean(v.inicio2||v.fim2)])));setDisp(null);}if(grupo==="profissionais")setProf(null);if(grupo==="usuarios")setUsuario(null);setRetorno(grupo==="whatsapp"?(r.dados.estado==="open"?"WhatsApp conectado.":r.dados.qr?"QR Code gerado.":"QR indisponível. Atualize o status."):grupo==="usuarios"&&alteracoes.novo_usuario?"Usuário cadastrado. Primeiro acesso pendente.":"Configurações salvas com sucesso.");
    }catch(e){setErro(e instanceof Error?e.message:"Não foi possível salvar.");}finally{setOcupado(false)}
  }
  async function atualizarWhatsApp(){
    if(ocupado)return;setOcupado(true);setErro("");setRetorno("");
    try{
      const r=await fetch("/api/admin/saude/gestao?companyId="+encodeURIComponent(companyId)+"&grupo=whatsapp",{credentials:"same-origin",cache:"no-store"});
      const d=await r.json();if(!r.ok||d.companyId!==companyId||d.grupo!=="whatsapp"||!d.dados)throw Error("Não foi possível consultar a conexão.");
      setAtual(prev=>({...d.dados,...(d.dados.estado!=="open"&&d.dados.configurado==="sim"&&d.dados.instancia===prev.instancia&&typeof prev.qr==="string"?{qr:prev.qr}:{})}));
    }catch(e){setErro(e instanceof Error?e.message:"Conexão indisponível.");}finally{setOcupado(false)}
  }

  const qrVisivel=grupo==="whatsapp"&&typeof atual.qr==="string"&&atual.qr.startsWith("data:image/png;base64,")&&atual.estado!=="open";
  useEffect(()=>{
    // Same read-only status polling pattern as the reference; generating QR remains an explicit action.
    if(!qrVisivel||ocupado)return;
    let ativo=true,timer:ReturnType<typeof setTimeout>|undefined,controller:AbortController|undefined;
    const fim=Date.now()+180000;
    async function consultar(){
      if(!ativo)return;
      if(Date.now()>=fim){setAtual(a=>({...a,qr:""}));setRetorno("Verificação automática encerrada. Gere um novo QR Code se necessário.");return;}
      if(document.visibilityState==="hidden"){timer=setTimeout(consultar,4000);return;}
      controller=new AbortController();
      const timeout=setTimeout(()=>controller?.abort(),15000);
      try{
        const r=await fetch("/api/admin/saude/gestao?companyId="+encodeURIComponent(companyId)+"&grupo=whatsapp",{credentials:"same-origin",cache:"no-store",signal:controller.signal});
        if(!ativo)return;
        if(r.status===401||r.status===403){setAtual(a=>({...a,qr:""}));setErro("Sessão ou acesso não disponível. Reabra o módulo.");return;}
        const j=await r.json();
        if(!ativo||!r.ok||j.companyId!==companyId||j.grupo!=="whatsapp"||!j.dados)return;
        const d=j.dados;
        setAtual(prev=>({...d,...(d.configurado==="sim"&&["close","connecting"].includes(d.estado)&&d.instancia===prev.instancia&&typeof prev.qr==="string"?{qr:prev.qr}:{qr:""})}));
        if(d.estado==="open"){setRetorno("WhatsApp conectado.");setErro("");return;}
      }catch{}finally{clearTimeout(timeout);if(ativo)timer=setTimeout(consultar,4000);}
    }
    timer=setTimeout(consultar,4000);
    return ()=>{ativo=false;if(timer)clearTimeout(timer);controller?.abort();};
  },[companyId,qrVisivel,ocupado]);
  const registros=lista(atual.registros);
  const alterarDia=(i:string,k:keyof Dia,v:string)=>setSem(s=>({...s,[i]:{...s[i],[k]:v}}));
  return <div className="space-y-5">
    {retorno&&<p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm font-semibold text-[#006B4E]">{retorno}</p>}
    {erro&&<p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">{erro}</p>}
    {grupo==="microsite"&&<>
      <div className={soft}><h3 className="font-semibold">{String(atual.nome||"")}</h3><p className="mt-1 text-sm">{String(atual.slogan||"")}</p><p className="mt-3 text-sm text-slate-600">Os dados de contato, localização e apresentação são compartilhados com Clínica e identidade.</p><button className="mt-3 text-sm font-semibold text-[#006B4E] underline" onClick={onClinica}>Editar dados da clínica</button></div>
      <form onSubmit={e=>{e.preventDefault();void salvar(Object.fromEntries(Object.entries(cores).map(([k,v])=>[k,v.toUpperCase()])));}} className="space-y-4">
      <h3 className="font-semibold">Paleta do microsite</h3><div className="grid gap-4 sm:grid-cols-3">{[["cor_principal","Cor principal"],["cor_secundaria","Cor secundária"],["cor_suave","Cor suave"]].map(([k,label])=><label key={k} className="text-sm font-semibold">{label}<span className="mt-2 flex items-center gap-3"><input type="color" className="h-12 w-16 cursor-pointer rounded-lg border border-[#D6E7DF]" value={cores[k]} onChange={e=>setCores(c=>({...c,[k]:e.target.value}))}/><span>{cores[k].toUpperCase()}</span></span></label>)}</div><button disabled={ocupado} className={botao}>Salvar cores</button></form>
      <div className={soft}><h3 className="text-sm font-semibold">Imagens da identidade</h3><p className="mt-2 text-xs break-all">Logo: {String(atual.logo||"Padrão")}</p><p className="mt-1 text-xs break-all">Foto: {String(atual.foto||"Padrão")}</p><p className="mt-2 text-xs text-slate-600">O catálogo de especialidades é gerado pelos profissionais cadastrados.</p></div>
    </>}
    {grupo==="horarios"&&<>
      <section aria-label="Horário geral da clínica" className="overflow-hidden rounded-xl border border-[#D6E7DF] bg-white">
        <header className="border-b border-[#D6E7DF] px-5 py-5 sm:px-6"><p className="text-xs font-semibold text-[#006B4E]">Horário geral da clínica</p><h3 className="mt-1 text-xl font-bold">Horários de atendimento</h3><p className="mt-2 text-sm text-slate-600">Configure os dias e períodos de funcionamento. As disponibilidades individuais dos profissionais são independentes.</p></header>
        <form onSubmit={e=>{e.preventDefault();void salvar({semana:JSON.stringify(sem)})}} className="space-y-4 p-4 sm:p-6">
          {dias.map((d,i)=>{
            const k=String(i+1),v=sem[k]||emptyDia(),aberto=v.aberto==="1",almoco=Boolean(pausas[k]),integral=aberto&&!almoco&&v.inicio==="00:00"&&v.fim==="23:59";
            const mudar=(dia:Dia)=>setSem(s=>({...s,[k]:dia}));
            const campos=almoco?([["inicio","Abertura"],["fim","Saída para almoço"],["inicio2","Retorno do almoço"],["fim2","Fechamento"]] as const):([["inicio","Abertura"],["fim","Fechamento"]] as const);
            return <fieldset key={d} aria-label={d} className="min-w-0 rounded-xl border border-[#D6E7DF] bg-white p-4 sm:p-5">
              <div className="flex flex-wrap justify-between gap-3">
                <div><h4 className="font-semibold text-sm">{d}</h4><label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" className="accent-[#006B4E]" checked={aberto} onChange={e=>{setPausas(s=>({...s,[k]:false}));mudar(e.target.checked?{...emptyDia(),aberto:"1",inicio:"08:00",fim:"17:00"}:emptyDia())}}/>Clínica aberta neste dia</label></div>
                {aberto&&<label className="flex items-center gap-2 self-start text-sm"><input type="checkbox" className="accent-[#006B4E]" checked={integral} onChange={e=>{setPausas(s=>({...s,[k]:false}));mudar(e.target.checked?{...emptyDia(),aberto:"1",inicio:"00:00",fim:"23:59"}:{...emptyDia(),aberto:"1",inicio:"08:00",fim:"17:00"})}}/>Atendimento 24 horas</label>}
              </div>
              {aberto&&!integral&&<>
                <label className="mt-4 flex items-center gap-2 text-sm"><input type="checkbox" className="accent-[#006B4E]" checked={almoco} onChange={e=>{setPausas(s=>({...s,[k]:e.target.checked}));mudar(e.target.checked?{...v,fim:"",inicio2:"",fim2:v.fim||"17:00"}:{...v,fim:v.fim2||v.fim,inicio2:"",fim2:""})}}/>Fecha para almoço</label>
                <div className="mt-4 grid grid-cols-1 gap-3 min-[450px]:grid-cols-2 lg:grid-cols-4">{campos.map(([f,l])=><label key={f} className="text-xs font-medium text-slate-600">{l}<input type="time" className={campo} value={v[f]} required onChange={e=>alterarDia(k,f,e.target.value)}/></label>)}</div>
              </>}
              {integral&&<p className="mt-3 text-xs text-[#006B4E]">Dia inteiro, das 00:00 às 23:59.</p>}
            </fieldset>;
          })}
          <div className="flex justify-end"><button className={botao} disabled={ocupado}>Salvar horários</button></div>
        </form>
      </section>
      <div className={soft}><div className="flex flex-wrap justify-between gap-3"><h3 className="font-semibold">Disponibilidades individuais</h3><button type="button" className={botao} onClick={()=>setDisp({id:0,profissional_id:0,dia_semana:1,inicio:"08:00",fim:"12:00",ativo:1})}>+ Nova disponibilidade</button></div>{lista(atual.disponibilidades).length===0?<p className="mt-2 text-sm text-slate-600">Nenhuma disponibilidade individual cadastrada. Atendimento por ordem de chegada não exige horário de agendamento.</p>:lista(atual.disponibilidades).map((x,i)=><div key={i} className="mt-2 flex justify-between gap-2 border-b border-[#D6E7DF] pb-2"><p className="text-sm">{String(x.nome)} · {dias[Number(x.dia_semana)-1]||String(x.dia_semana)} · {String(x.inicio).slice(0,5)}–{String(x.fim).slice(0,5)} · {ativo(x.ativo)?"Ativo":"Inativo"}</p><button className="text-sm font-semibold text-[#006B4E]" onClick={()=>setDisp({id:Number(x.id),profissional_id:Number(x.profissional_id),dia_semana:Number(x.dia_semana),inicio:String(x.inicio).slice(0,5),fim:String(x.fim).slice(0,5),ativo:ativo(x.ativo)?1:0})}>Editar</button></div>)}</div>
      {disp&&<form className="space-y-3 rounded-xl border border-[#006B4E] p-4" onSubmit={e=>{e.preventDefault();void salvar({disponibilidade:JSON.stringify(disp)})}}><h3 className="font-semibold">Disponibilidade individual</h3><div className="grid gap-3 sm:grid-cols-2"><label className="text-sm font-semibold">Profissional<select required className={campo} value={disp.profissional_id||""} onChange={e=>setDisp(p=>p?{...p,profissional_id:Number(e.target.value)}:p)}><option value="">Selecione</option>{lista(atual.profissionais).filter(x=>ativo(x.ativo)).map(x=><option key={String(x.id)} value={Number(x.id)}>{String(x.nome)}</option>)}</select></label><label className="text-sm font-semibold">Dia da semana<select className={campo} value={disp.dia_semana} onChange={e=>setDisp(p=>p?{...p,dia_semana:Number(e.target.value)}:p)}>{dias.map((x,i)=><option key={x} value={i+1}>{x}</option>)}</select></label><label className="text-sm font-semibold">Início<input type="time" className={campo} required value={disp.inicio} onChange={e=>setDisp(p=>p?{...p,inicio:e.target.value}:p)}/></label><label className="text-sm font-semibold">Fim<input type="time" className={campo} required value={disp.fim} onChange={e=>setDisp(p=>p?{...p,fim:e.target.value}:p)}/></label></div><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={disp.ativo===1} onChange={e=>setDisp(p=>p?{...p,ativo:e.target.checked?1:0}:p)}/>Disponibilidade ativa</label><div className="flex gap-3"><button disabled={ocupado} className={botao}>Salvar disponibilidade</button><button type="button" className="font-semibold text-sm" onClick={()=>setDisp(null)}>Cancelar</button></div></form>}
    </>}
    {grupo==="profissionais"&&<>
      <div className="flex items-center justify-between"><h3 className="font-semibold">Profissionais cadastrados ({registros.length})</h3><button className={botao} onClick={()=>setProf(novo())}>+ Novo profissional</button></div>
      {!registros.length&&<p className="text-sm text-slate-600">Nenhum profissional cadastrado.</p>}
      {registros.map(x=><div key={String(x.id)} className="rounded-xl border border-[#D6E7DF] p-4"><div className="flex flex-wrap justify-between items-start gap-3"><div><h3 className="font-semibold">{String(x.nome)}</h3><p className="text-sm text-slate-600">{String(x.especialidade)}</p><p className="mt-2 text-xs text-[#006B4E]">{ativo(x.ativo)?"Ativo":"Inativo"}</p></div><button className="text-sm font-semibold text-[#006B4E] hover:underline" onClick={()=>setProf({id:Number(x.id),nome:String(x.nome),especialidade:String(x.especialidade),modelo_consulta:String(x.modelo_consulta),modelo_retorno:String(x.modelo_retorno),modelo_exame:String(x.modelo_exame)})}>Editar</button></div><div className="mt-3 grid gap-2 sm:grid-cols-3 text-xs"><p>Consulta: {modo(x.modelo_consulta)}</p><p>Retorno: {modo(x.modelo_retorno)}</p><p>Exame: {modo(x.modelo_exame)}</p></div></div>)}
      {prof&&<form className="rounded-xl border border-[#006B4E] p-4 space-y-3" onSubmit={e=>{e.preventDefault();void salvar({registro:JSON.stringify({...prof,nome:prof.nome.trim(),especialidade:prof.especialidade.trim()})})}}><h3 className="font-semibold">{prof.id?"Editar profissional":"Novo profissional"}</h3><div className="grid gap-3 sm:grid-cols-2">{([["nome","Nome",150],["especialidade","Especialidade",120]] as const).map(([k,l,max])=><label key={k} className="text-sm font-semibold">{l}<input className={campo} required maxLength={max} value={prof[k]} onChange={e=>setProf(p=>p?{...p,[k]:e.target.value}:p)}/></label>)}</div><div className="grid gap-3 sm:grid-cols-3">{([["modelo_consulta","Consulta"],["modelo_retorno","Retorno"],["modelo_exame","Exame"]] as const).map(([k,l])=><label key={k} className="text-sm font-semibold">{l}<select className={campo} value={prof[k]} onChange={e=>setProf(p=>p?{...p,[k]:e.target.value}:p)}><option value="ordem_chegada">Ordem de chegada</option><option value="agendado">Agendamento</option></select></label>)}</div><div className="flex gap-3"><button className={botao} disabled={ocupado}>Salvar profissional</button><button type="button" className="text-sm font-semibold" onClick={()=>setProf(null)}>Cancelar</button></div></form>}
    </>}
    {grupo==="usuarios"&&<>
      {convitesDisponivel&&linkEntrada&&<div className={soft}><h3 className="font-semibold">Acesso à clínica</h3><p className="mt-1 text-sm text-slate-600">Endereço permanente para entrar no M1M Saúde. O convite individual permite definir a senha no primeiro acesso.</p><label className="mt-3 block text-xs font-semibold">Link de acesso<input readOnly className={campo} value={linkEntrada}/></label><button type="button" className={botao+" mt-3"} onClick={()=>void navigator.clipboard.writeText(linkEntrada).then(()=>setRetorno("Link de acesso copiado.")).catch(()=>setErro("Copie o link manualmente."))}>Copiar link de acesso</button></div>}
      {convite&&<div className={soft}><div className="flex justify-between"><h3 className="font-semibold">Convite individual gerado</h3><button type="button" onClick={()=>{setConvite(null);setCopiado(false)}} className="text-sm">Fechar</button></div><p className="mt-1 text-sm text-slate-600">Uso único, validade de até 72 horas. Envie somente ao colaborador correspondente.</p><label className="block text-xs mt-2">Link de primeiro acesso<input readOnly className={campo} value={convite.link}/></label><button type="button" className={botao+" mt-3"} onClick={()=>void navigator.clipboard.writeText(convite.link).then(()=>setCopiado(true)).catch(()=>setErro("Copie o convite manualmente."))}>{copiado?"Copiado":"Copiar convite"}</button></div>}
      <div className="rounded-xl border border-[#D6E7DF] bg-[#F4F8F6] p-5 flex flex-wrap items-center justify-between gap-4"><div><p className="text-xs font-semibold text-[#006B4E]">Gestão de usuários</p><h3 className="mt-1 text-xl font-bold">Colaboradores da clínica</h3><p className="mt-1 text-sm text-slate-600">Cadastre e gerencie a equipe que terá acesso ao M1M Saúde.</p></div><button type="button" className={botao} onClick={()=>setUsuario({id:0,nome:"",email:"",perfil:"recepcao",pendente:true,nome_exibicao:"",cargo:"",telefone:"",ativo:1})}>+ Novo usuário</button></div>
      {registros.map(x=><div key={String(x.id)} className="rounded-xl border border-[#D6E7DF] bg-white p-4 shadow-sm flex flex-wrap items-center justify-between gap-4"><div className="flex min-w-0 items-center gap-3"><span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFF6F3] font-bold text-[#006B4E]">{String(x.nome).charAt(0).toUpperCase()}</span><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{String(x.nome)}</h3><span className={"rounded-full px-2 py-1 text-xs "+(ativo(x.ativo)?"bg-emerald-50 text-[#006B4E]":"bg-slate-100 text-slate-600")}>{ativo(x.ativo)?"Ativo":"Inativo"}</span><span className="rounded-full bg-[#EFF6F3] px-2 py-1 text-xs">{x.perfil==="admin"?"Administrador":"Recepção"}</span>{x.perfil==="admin"&&<span className="rounded-full bg-[#EFF6F3] px-2 py-1 text-xs text-[#006B4E]">Administrador protegido</span>}</div><p className="mt-1 text-sm break-all text-slate-600">{[x.email,x.cargo,x.telefone].filter(Boolean).map(String).join(" · ")}</p>{x.nome_exibicao&&<p className="mt-1 text-xs text-slate-600">Nome de exibição: {String(x.nome_exibicao)}</p>}<p className="mt-1 text-xs text-slate-600">{ativo(x.primeiro_acesso_pendente)?"Primeiro acesso pendente":"Acesso configurado"}</p></div></div>{convitesDisponivel&&ativo(x.ativo)&&ativo(x.primeiro_acesso_pendente)&&<button disabled={ocupado} type="button" className="rounded-lg border border-[#006B4E]/25 px-3 py-2 text-sm font-semibold text-[#006B4E] hover:bg-[#EFF6F3]" onClick={()=>void gerarConvite(Number(x.id))}>Gerar convite</button>}{x.perfil==="recepcao"&&<div className="flex flex-wrap gap-2"><button type="button" className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium hover:bg-[#EFF6F3]" onClick={()=>setUsuario({id:Number(x.id),nome:String(x.nome),email:String(x.email),perfil:"recepcao",pendente:ativo(x.primeiro_acesso_pendente),nome_exibicao:String(x.nome_exibicao||""),cargo:String(x.cargo||""),telefone:String(x.telefone||""),ativo:ativo(x.ativo)?1:0})}>Editar</button><button disabled={ocupado} type="button" className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium hover:bg-[#EFF6F3]" onClick={()=>{if(!ativo(x.ativo)||window.confirm("Inativar este colaborador? Ele perderá o acesso à clínica até ser reativado."))void salvar({status_usuario:JSON.stringify({id:Number(x.id),ativo:ativo(x.ativo)?0:1})})}}>{ativo(x.ativo)?"Inativar":"Ativar"}</button></div>}</div>)}
      {usuario&&<form className="rounded-xl border border-[#D6E7DF] bg-[#F4F8F6] p-5 space-y-4" onSubmit={e=>{e.preventDefault();const {id,nome,email,perfil,nome_exibicao,cargo,telefone,ativo:usuarioAtivo}=usuario;const dados={nome:nome.trim(),email:email.trim(),nome_exibicao:nome_exibicao.trim(),cargo:cargo.trim(),telefone:telefone.trim()};void salvar(id?{editar_usuario:JSON.stringify({id,...dados})}:{novo_usuario:JSON.stringify({...dados,perfil,ativo:usuarioAtivo})})}}>
      <div className="flex items-center justify-between gap-3"><div><p className="text-xs font-semibold text-[#006B4E]">{usuario.id?"Edição":"Novo usuário"}</p><h3 className="mt-1 font-semibold">{usuario.id?"Editar colaborador":"Cadastre um novo colaborador"}</h3></div><button type="button" className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm" onClick={()=>setUsuario(null)}>Fechar</button></div>
      <div className="grid gap-4 sm:grid-cols-2">
      <label className="block text-sm font-semibold">Nome completo *<input required maxLength={150} className={campo} placeholder="Ex.: Maria da Silva" value={usuario.nome} onChange={e=>setUsuario(p=>p?{...p,nome:e.target.value}:p)}/></label>
      <label className="block text-sm font-semibold">Nome de exibição<input maxLength={120} className={campo} placeholder="Ex.: Maria" value={usuario.nome_exibicao} onChange={e=>setUsuario(p=>p?{...p,nome_exibicao:e.target.value}:p)}/></label>
      <label className="block text-sm font-semibold">E-mail *<input required type="email" maxLength={254} readOnly={Boolean(usuario.id&&!usuario.pendente)} className={campo} placeholder="usuario@clinica.com.br" value={usuario.email} onChange={e=>setUsuario(p=>p?{...p,email:e.target.value}:p)}/></label>
      <label className="block text-sm font-semibold">Cargo<input maxLength={100} className={campo} placeholder="Ex.: Recepcionista" value={usuario.cargo} onChange={e=>setUsuario(p=>p?{...p,cargo:e.target.value}:p)}/></label>
      <label className="block text-sm font-semibold">Telefone<input type="tel" inputMode="tel" maxLength={15} className={campo} placeholder="(65) 90000-0000" value={usuario.telefone} onChange={e=>setUsuario(p=>p?{...p,telefone:mascaraTelefoneBR(e.target.value)}:p)}/></label>
      <label className="block text-sm font-semibold">Perfil de acesso<select disabled={usuario.id>0} className={campo} value={usuario.perfil} onChange={e=>setUsuario(p=>p?{...p,perfil:e.target.value}:p)}><option value="recepcao">Recepção</option><option value="admin">Administrador</option></select></label>
      </div>
      {!usuario.id&&<label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={usuario.ativo===1} onChange={e=>setUsuario(p=>p?{...p,ativo:e.target.checked?1:0}:p)}/>Usuário ativo</label>}
      <div className="rounded-xl border border-[#D6E7DF] bg-white p-4"><p className="text-xs font-semibold text-[#006B4E]">Permissões operacionais</p><h4 className="mt-1 font-semibold">Acesso definido pelo perfil</h4><p className="mt-2 text-sm text-slate-600">{usuario.perfil==="admin"?"Administrador: gerencia a clínica, a equipe e as configurações autorizadas.":"Recepção: opera conversas, solicitações, agenda, agendamentos e cadastro de pacientes."}</p><div className="mt-3 rounded-lg border border-[#D6E7DF] bg-[#EFF6F3] p-3 text-sm text-[#006B4E]"><strong>Inteligência protegida pela M1M</strong><p className="mt-1 text-xs">Recursos avançados de IA não são permissões individuais.</p></div></div>
      <p className="text-xs text-slate-600">{usuario.id?"A edição preserva a senha e o perfil.":"O acesso será configurado por convite individual. Nenhuma senha é criada para uso imediato."}</p>
      <div className="flex justify-end gap-3"><button className={botao} disabled={ocupado}>{usuario.id?"Salvar alterações":"Criar usuário"}</button></div></form>}
      <p className="text-sm text-slate-600">Os administradores são protegidos neste painel. A inativação mantém o histórico do colaborador. {convitesDisponivel?"Convites individuais são de uso único e não são enviados automaticamente.":"O convite individual depende da integração do primeiro acesso."}</p>
    </>}
    {grupo==="whatsapp"&&(()=>{
      const conectado=atual.estado==="open",conectando=atual.estado==="connecting",configurado=atual.configurado==="sim";
      const estado=conectado?"Conectado":conectando?"Conectando":atual.estado==="close"?"Desconectado":atual.estado==="nao_configurado"?"Configuração pendente":"Conexão indisponível";
      const qr=typeof atual.qr==="string"&&atual.qr.startsWith("data:image/png;base64,")&&!conectado?atual.qr:null;
      const podeGerar=configurado&&(atual.estado==="close"||conectando);
      const statusClass=conectado?"bg-emerald-50 text-[#006B4E]":conectando?"bg-amber-50 text-amber-800":"bg-slate-100 text-slate-600";
      const card="overflow-hidden rounded-2xl border border-[#D6E7DF] bg-white shadow-sm";
      const naoIdentificado=conectado?"Não informado pela conexão":atual.estado==="close"||conectando?"Não conectado":"Indisponível";
      return <div className="space-y-4">
        <p className="text-sm leading-6 text-slate-600">Conecte o WhatsApp da clínica ao M1M Saúde escaneando o QR Code pelo aplicativo no celular.</p>
        <div className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
          <section aria-label="QR Code de conexão" className={card}>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5EBE8] px-5 py-4">
              <div><h3 className="text-sm font-bold">QR Code de conexão</h3><p className="mt-1 text-xs text-slate-500">Abra o WhatsApp no celular e leia o código abaixo.</p></div>
              <span role="status" className={"rounded-full px-3 py-1.5 text-xs font-semibold "+statusClass}>{estado}</span>
            </div>
            <div className="flex min-h-[310px] flex-col items-center justify-center px-5 py-8 text-center md:min-h-[370px]">
              {conectado?<><div className="flex h-[72px] w-[72px] items-center justify-center rounded-2xl bg-[#EFF6F3] text-[#006B4E]"><svg className="h-9 w-9" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m5 12 4.5 4.5L19 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg></div><h4 className="mt-5 text-base font-bold">WhatsApp conectado</h4><p className="mt-2 max-w-sm text-sm leading-6 text-slate-600">A conexão foi estabelecida. A ativação do atendimento e da IA é uma etapa separada.</p></>:
                qr?<><img src={qr} alt="QR Code para conectar WhatsApp da clínica" className="w-64 max-w-full rounded-xl border border-[#D6E7DF] bg-white p-3 shadow-sm"/><h4 className="mt-4 text-base font-semibold">Escaneie pelo WhatsApp</h4><p className="mt-2 max-w-sm text-sm leading-6 text-slate-600">Após a leitura, o status será atualizado automaticamente. Se o código expirar, gere outro.</p><button type="button" disabled={ocupado||!podeGerar} className={botao+" mt-4"} onClick={()=>void salvar({acao:"gerar_qr"})}>Gerar novo QR Code</button></>:
                <><div className="flex h-[72px] w-[72px] items-center justify-center rounded-2xl bg-[#EFF6F3] text-[#006B4E]"><svg className="h-8 w-8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><rect x="3.5" y="3.5" width="6" height="6" rx=".6"/><rect x="14.5" y="3.5" width="6" height="6" rx=".6"/><rect x="3.5" y="14.5" width="6" height="6" rx=".6"/><path d="M14.5 14.5h3v3m3-3v6h-6v-3m3 3v-3" strokeLinecap="round" strokeLinejoin="round"/></svg></div><h4 className="mt-5 text-base font-bold">{podeGerar?"Gere o QR Code":configurado?"Conexão indisponível":"Conexão ainda não configurada"}</h4><p className="mt-2 max-w-sm text-sm leading-6 text-slate-600">{podeGerar?"Clique abaixo para preparar a conexão da clínica com o WhatsApp.":configurado?"Atualize o status para verificar a disponibilidade.":"A instância desta clínica precisa ser configurada pela M1M."}</p>{podeGerar&&<button type="button" disabled={ocupado} className={botao+" mt-6 shadow-sm"} onClick={()=>void salvar({acao:"gerar_qr"})}>{ocupado?"Preparando…":"Gerar QR Code"}</button>}</>}
            </div>
          </section>
          <div className="space-y-5">
            <section aria-label="Status da conexão" className={card+" p-5"}><h3 className="text-sm font-bold">Status da conexão</h3><dl className="mt-4 divide-y divide-[#E5EBE8] text-sm"><div className="flex flex-wrap items-center justify-between gap-2 py-3"><dt className="text-xs text-slate-500">Número conectado</dt><dd className="font-semibold text-[#073F37]">{naoIdentificado}</dd></div><div className="flex flex-wrap items-center justify-between gap-2 py-3"><dt className="text-xs text-slate-500">Nome do WhatsApp</dt><dd className="font-semibold text-[#073F37]">{naoIdentificado}</dd></div></dl><div className="mt-2 border-t border-[#E5EBE8] pt-3"><p className="text-xs text-slate-500">Instância individual</p><p className="mt-1 break-all text-xs font-medium">{String(atual.instancia||"Ainda não configurada")}</p></div><button type="button" disabled={ocupado} className="mt-4 rounded-lg border border-[#D6E7DF] bg-white px-3 py-2 text-xs font-semibold text-[#006B4E] hover:bg-[#F4F8F6] disabled:opacity-50" onClick={()=>void atualizarWhatsApp()}>Atualizar status</button></section>
            <section aria-label="Como conectar" className={card+" p-5"}><h3 className="text-sm font-bold">Como conectar</h3><ol className="mt-3 list-decimal space-y-3 pl-5 text-sm leading-5 text-slate-600"><li>Abra o WhatsApp no celular da clínica.</li><li>Acesse Aparelhos conectados.</li><li>Toque em Conectar um aparelho.</li><li>Aponte a câmera para o QR Code.</li></ol></section>
          </div>
        </div>
        <p className="text-xs leading-5 text-slate-600">O pareamento não ativa automaticamente o atendimento por WhatsApp ou a IA.</p>
      </div>;
    })()}

  </div>
}
