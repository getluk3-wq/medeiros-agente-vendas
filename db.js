const Database=require('better-sqlite3');
const fs=require('fs');
const path=require('path');
const dataDir=process.env.DATA_DIR||path.join(__dirname,'data');
fs.mkdirSync(dataDir,{recursive:true});
const db=new Database(path.join(dataDir,'agent.sqlite'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.exec(`
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS services(id INTEGER PRIMARY KEY,name TEXT NOT NULL,description TEXT DEFAULT '',price REAL DEFAULT 0,active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS products(id INTEGER PRIMARY KEY,name TEXT NOT NULL,description TEXT DEFAULT '',price REAL DEFAULT 0,url TEXT DEFAULT '',active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS contacts(id INTEGER PRIMARY KEY,phone TEXT UNIQUE,name TEXT DEFAULT '',opted_out INTEGER NOT NULL DEFAULT 0,created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY,phone TEXT,direction TEXT,body TEXT,created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS leads(
 id INTEGER PRIMARY KEY,
 phone TEXT NOT NULL,
 name TEXT DEFAULT '',
 source_group TEXT DEFAULT '',
 source_group_id TEXT DEFAULT '',
 original_message TEXT NOT NULL,
 service_interest TEXT DEFAULT '',
 status TEXT NOT NULL DEFAULT 'novo',
 consent_to_dm INTEGER NOT NULL DEFAULT 0,
 ai_draft TEXT DEFAULT '',
 created_at TEXT DEFAULT CURRENT_TIMESTAMP,
 updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(phone,source_group_id,original_message)
);
CREATE TABLE IF NOT EXISTS allowed_groups(group_id TEXT PRIMARY KEY,group_name TEXT DEFAULT '',enabled INTEGER NOT NULL DEFAULT 0);
`);
const put=db.prepare('INSERT OR IGNORE INTO settings(key,value) VALUES(?,?)');
for(const [k,v] of Object.entries({
 business_name:'MEDEIROS DIGITAL / AGÊNCIA DIGITAL',
 owner_whatsapp:'',
 greeting:'Olá! Você está falando com a MEDEIROS DIGITAL. Como posso ajudar?',
 discount_limit:'0',
 ai_enabled:'0',
 followup_enabled:'0',
 require_approval_to_close:'1',
 group_prospecting_enabled:'0'
}))put.run(k,v);
const services=[
 ['Cardápio digital','Cardápio online para restaurantes, lanchonetes e delivery. Preço sob consulta.'],
 ['Banners e artes para empresas','Banners promocionais, posts e materiais gráficos para divulgação. Preço sob consulta.'],
 ['Logo e logotipo','Criação de identidade visual e logotipo profissional. Preço sob consulta.'],
 ['Sites e lojas digitais','Criação de sites institucionais, vitrines e lojas digitais. Preço sob consulta.'],
 ['Site de agendamento','Sistema online para clientes consultarem horários e solicitarem agendamentos. Preço sob consulta.'],
 ['Aplicativo de agendamento','Aplicação personalizada para gestão de horários e atendimentos. Preço sob consulta.'],
 ['Sistemas para lanchonetes','Sistemas digitais para organizar cardápio, pedidos e operação. Preço sob consulta.'],
 ['Automações','Automação de tarefas e atendimento para empresas. Preço sob consulta.'],
 ['Gerenciamento de Instagram','Planejamento e gerenciamento de conteúdo para redes sociais. Preço sob consulta.']
];
const addService=db.prepare('INSERT INTO services(name,description,price) SELECT ?,?,0 WHERE NOT EXISTS (SELECT 1 FROM services WHERE name=?)');
for(const [name,description] of services)addService.run(name,description,name);
module.exports=db;
