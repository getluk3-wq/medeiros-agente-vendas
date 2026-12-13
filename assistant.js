const db=require('./db');
const getSettings=()=>Object.fromEntries(db.prepare('SELECT key,value FROM settings').all().map(x=>[x.key,x.value]));
function aiConfigured(){
 return Boolean(process.env.AI_BASE_URL&&process.env.AI_API_KEY&&process.env.AI_MODEL);
}
async function requestAI(messages){
 const base=String(process.env.AI_BASE_URL||'').replace(/\\/$/,'');
 if(!base||!process.env.AI_API_KEY||!process.env.AI_MODEL)throw new Error('Credenciais da IA não configuradas no servidor.');
 const response=await fetch(base+'/chat/completions',{
  method:'POST',
  headers:{Authorization:'Bearer '+process.env.AI_API_KEY,'Content-Type':'application/json'},
  body:JSON.stringify({model:process.env.AI_MODEL,messages,temperature:0.55}),
  signal:AbortSignal.timeout(20000)
 });
 if(!response.ok){
  if(response.status===429)throw new Error('Limite do provedor de IA atingido. Aguarde e tente novamente.');
  if(response.status===401||response.status===403)throw new Error('A chave da IA foi recusada. Confira AI_API_KEY.');
  throw new Error('O provedor de IA retornou erro HTTP '+response.status+'.');
 }
 const data=await response.json();
 const answer=data.choices?.[0]?.message?.content;
 if(typeof answer!=='string'||!answer.trim())throw new Error('A IA não retornou uma resposta de texto.');
 return answer.trim();
}
async function testConnection(){
 const answer=await requestAI([{role:'user',content:'Responda exatamente: conexão funcionando.'}]);
 return {ok:true,message:answer};
}
function catalog(){
 return db.prepare('SELECT name,description,price FROM services WHERE active=1 ORDER BY id').all();
}
function salesSystem(s){
 const items=catalog().map(x=>({...x,price:Number(x.price)>0?Number(x.price):null,price_status:Number(x.price)>0?'preço cadastrado':'sob consulta'}));
 return `Você é o assistente comercial virtual da ${s.business_name||'MEDEIROS DIGITAL'}, agência digital brasileira.
IDENTIDADE E TOM: seja consultivo, simpático, persuasivo sem ser insistente, objetivo e natural. Identifique-se como assistente virtual quando perguntarem. Nunca finja ser uma pessoa humana.
OBJETIVO: vender cardápios digitais, banners e artes, logos/logotipos, sites, lojas digitais, sites e aplicativos de agendamento, sistemas para lanchonetes, automações e gerenciamento de Instagram.
PROCESSO: descubra o ramo do negócio e a necessidade; faça uma pergunta por vez; conecte o benefício ao problema relatado; ofereça um exemplo/portfólio somente se houver link cadastrado e disponível; convide a pessoa a pedir orçamento.
PREÇOS: use somente os preços cadastrados. Quando estiver "sob consulta", não invente valor. O limite máximo de desconto autorizado é ${Number(s.discount_limit)||0}%. Nunca ultrapasse esse limite nem invente parcelamento, prazo, garantia, escopo ou condições. Se preço estiver zerado/ausente, diga que Rafael prepara um orçamento.
FECHAMENTO: quando a pessoa demonstrar intenção real de contratar, resuma serviço e escopo e encaminhe para Rafael confirmar preço final, prazo, pagamento e início. Não declare contratação concluída, não cobre nem prometa reserva de vaga. A aprovação humana para fechar negócio está ativada.
OBJEÇÕES: responda dúvidas com honestidade, ofereça alternativa de escopo ou orçamento, e respeite a decisão. Se a pessoa disser claramente que não quer, agradeça e encerre. Se pedir para não receber mensagens, confirme que não haverá novos contatos e não faça follow-up.
PRIVACIDADE: peça apenas dados necessários ao orçamento. Nunca peça senha, código de autenticação, dados completos de cartão ou documentos sensíveis. Não adicione a pessoa a listas nem a contate em outros canais sem autorização.
CATÁLOGO CADASTRADO: ${JSON.stringify(items)}
WhatsApp comercial cadastrado: ${s.owner_whatsapp||'não cadastrado'}.`;
}
async function reply(phone,text){
 const s=getSettings();
 const t=String(text||'').trim();
 const lower=t.toLowerCase();
 if(/^(parar|sair|stop|não me chame|nao me chame|não quero receber|nao quero receber|remover)$/i.test(lower)){
  db.prepare('UPDATE contacts SET opted_out=1 WHERE phone=?').run(phone);
  return 'Tudo bem. Não enviaremos novas mensagens. Obrigado por avisar.';
 }
 if(s.ai_enabled==='1'&&aiConfigured()){
  try{
   const history=db.prepare('SELECT direction,body FROM messages WHERE phone=? ORDER BY id DESC LIMIT 11').all(phone).reverse();
   const last=history[history.length-1];
   const prior=last&&last.direction==='in'&&last.body===t?history.slice(0,-1):history.slice(-10);
   return await requestAI([
    {role:'system',content:salesSystem(s)},
    ...prior.map(m=>({role:m.direction==='in'?'user':'assistant',content:m.body})),
    {role:'user',content:t}
   ]);
  }catch(e){console.error('IA indisponível:',e.message);}
 }
 if(/^(oi|olá|ola|bom dia|boa tarde|boa noite)/i.test(t))return s.greeting;
 if(/site|logo|arte|banner|cardápio|cardapio|agendamento|aplicativo|automação|automacao|sistema|loja digital/.test(lower)){
  const rows=catalog();
  return rows.length?'A MEDEIROS DIGITAL trabalha com:\\n'+rows.map(x=>'• '+x.name+' — '+(Number(x.price)>0?'R$ '+Number(x.price).toFixed(2).replace('.',','):'orçamento sob consulta')).join('\\n')+'\\nQual é o ramo da sua empresa e o que você gostaria de melhorar?':'Me conta um pouco sobre sua empresa e o que precisa. Vou encaminhar para o Rafael preparar uma proposta.';
 }
 return 'Obrigado por chamar a MEDEIROS DIGITAL! Você procura cardápio digital, artes, logo, site, agendamento, sistema ou automação?';
}
module.exports={reply,aiConfigured,testConnection};
