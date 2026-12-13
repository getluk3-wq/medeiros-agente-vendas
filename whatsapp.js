const {Client,LocalAuth}=require('whatsapp-web.js');
const QRCode=require('qrcode');
const db=require('./db');
const {reply}=require('./assistant');
let client=null,status='desativado',qr=null;
const intentPattern=/(preciso de|procuro|estou procurando|algu[eé]m faz|indica[cç][aã]o de|or[cç]amento para|quero (um|uma|fazer)|quem faz|fazem)\\b.{0,100}(card[aá]pio|site|logo|logotipo|banner|arte|agendamento|aplicativo|sistema|automa[cç][aã]o|loja virtual)/i;
function groupLeadInterest(text){
 const t=String(text||'');
 if(!intentPattern.test(t))return '';
 const match=t.match(/card[aá]pio|site|logo|logotipo|banner|arte|agendamento|aplicativo|sistema|automa[cç][aã]o|loja virtual/i);
 return match?match[0]:'serviço digital';
}
function start(io){
 if(process.env.WHATSAPP_ENABLED!=='true'){status='desativado';return;}
 if(client)return;
 status='iniciando';
 client=new Client({authStrategy:new LocalAuth({clientId:'medeiros-vendas'}),puppeteer:{headless:true,args:['--no-sandbox','--disable-setuid-sandbox']}});
 client.on('qr',async value=>{qr=await QRCode.toDataURL(value);status='aguardando_qr';io.emit('wa',{status,qr});});
 client.on('ready',()=>{status='conectado';qr=null;io.emit('wa',{status,qr:null});});
 client.on('auth_failure',e=>{status='erro_autenticacao';io.emit('wa',{status,error:String(e)});});
 client.on('disconnected',e=>{status='desconectado';client=null;io.emit('wa',{status,error:String(e)});});
 client.on('message',async msg=>{
  if(msg.fromMe||msg.isStatus)return;
  const isGroup=msg.from.endsWith('@g.us');
  if(isGroup){
   const group=db.prepare('SELECT group_name FROM allowed_groups WHERE group_id=? AND enabled=1').get(msg.from);
   if(!group||!db.prepare("SELECT value FROM settings WHERE key='group_prospecting_enabled'").get()?.value||db.prepare("SELECT value FROM settings WHERE key='group_prospecting_enabled'").get().value!=='1')return;
   const body=String(msg.body||'').trim();
   const interest=groupLeadInterest(body);
   if(!interest)return;
   const phone=String(msg.author||'').replace('@c.us','').replace('@s.whatsapp.net','');
   if(!phone)return;
   const contact=await msg.getContact().catch(()=>null);
   db.prepare('INSERT OR IGNORE INTO leads(phone,name,source_group,source_group_id,original_message,service_interest) VALUES(?,?,?,?,?,?)')
    .run(phone,contact?.pushname||'',group.group_name||'Grupo autorizado',msg.from,body,interest);
   io.emit('new-lead',{phone,interest,group:group.group_name||'Grupo autorizado'});
   return; // Não enviar DM automática a quem apenas escreveu no grupo.
  }
  if(!msg.from.endsWith('@c.us'))return;
  const phone=msg.from.replace('@c.us','');
  const body=msg.body||'[mensagem sem texto]';
  const contact=await msg.getContact().catch(()=>null);
  db.prepare('INSERT OR IGNORE INTO contacts(phone,name) VALUES(?,?)').run(phone,contact?.pushname||'');
  const preferences=db.prepare('SELECT opted_out FROM contacts WHERE phone=?').get(phone);
  if(preferences?.opted_out)return;
  db.prepare('INSERT INTO messages(phone,direction,body) VALUES(?,?,?)').run(phone,'in',body);
  const answer=await reply(phone,body);
  const latest=db.prepare('SELECT opted_out FROM contacts WHERE phone=?').get(phone);
  if(latest?.opted_out && !/^Tudo bem\\./i.test(answer))return;
  await client.sendMessage(msg.from,answer);
  db.prepare('INSERT INTO messages(phone,direction,body) VALUES(?,?,?)').run(phone,'out',answer);
  io.emit('new-message',{phone,body,answer});
 });
 client.initialize().catch(e=>{status='erro';client=null;io.emit('wa',{status,error:e.message});});
}
async function listGroups(){\n if(!client||status!=='conectado')return [];\n const chats=await client.getChats();\n return chats.filter(chat=>chat.isGroup).map(chat=>({id:chat.id._serialized,name:chat.name||'Grupo sem nome'}));\n}\nmodule.exports={start,listGroups,getStatus:()=>({status,qr,groupMonitoring:db.prepare('SELECT COUNT(*) AS n FROM allowed_groups WHERE enabled=1').get().n})};
