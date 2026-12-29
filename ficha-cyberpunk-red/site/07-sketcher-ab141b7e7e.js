// Firebase sob demanda, a parte que não precisa estar no <head> (a outra é scripts/cabeca/firebase.js).
(function () {
  // Entrar com Google antes de o Firebase chegar: carrega e entra. A janela do Google precisa nascer perto do
  // toque (senão o navegador bloqueia); se a carga demorou, pede um toque de novo. Já tinha login salvo: só recarrega.
  const provisorio = window.__cmLogin = function () {
    const t0 = Date.now();
    return window.__fbCarregar().then((a) => {
      if (!a) return;
      if (window.__cmConta) { location.reload(); return; }
      if (window.__cmLogin === provisorio) return;
      if (Date.now() - t0 < 1000) return window.__cmLogin();
      return window.confirmar('Tudo pronto pra entrar com o Google.', 'Entrar').then((ok) => { if (ok) return window.__cmLogin(); });
    });
  };
  provisorio.provisorio = true; // o fb.js tira ele se o Firebase não vier (sem botões de entrar)

  // quem aperta (ou chega pelo teclado) num botão de entrar já começa a baixar, antes do clique terminar. Passar o
  // mouse não conta: a caixa de entrar aparece debaixo do mouse ao escolher Mestre/Player e baixaria pra todo mundo.
  const ENTRAR = '.ini-google, .ini-conta button, .cm-login-bts button, #cm-conta-painel button, #sk-conta-email';
  ['pointerdown', 'focusin'].forEach((ev) => addEventListener(ev, (e) => {
    if (!window.__fbPedido() && e.target && e.target.closest && e.target.closest(ENTRAR)) window.__fbCarregar();
  }, true));

  // login guardado pelo próprio Firebase neste navegador (IndexedDB dele): quem entrou antes de existir o
  // sk-conta-vista. Só abre o banco se ele já existe (abrir um que não existe criaria um vazio e atrapalharia o Firebase).
  async function loginGuardado() {
    try {
      if (!window.indexedDB || !indexedDB.databases) return false;
      const l = await indexedDB.databases();
      if (!l.some((d) => d.name === 'firebaseLocalStorageDb')) return false;
      return await new Promise((ok) => {
        const r = indexedDB.open('firebaseLocalStorageDb');
        r.onupgradeneeded = () => { try { r.transaction.abort(); } catch { /* ok */ } ok(false); };
        r.onerror = r.onblocked = () => ok(false);
        r.onsuccess = () => {
          const db = r.result;
          try {
            if (!db.objectStoreNames.contains('firebaseLocalStorage')) { db.close(); ok(false); return; }
            const q = db.transaction('firebaseLocalStorage', 'readonly').objectStore('firebaseLocalStorage').getAllKeys();
            q.onsuccess = () => { db.close(); ok(q.result.some((k) => String(k).startsWith('firebase:authUser:'))); };
            q.onerror = () => { db.close(); ok(false); };
          } catch { try { db.close(); } catch { /* ok */ } ok(false); }
        };
      });
    } catch { return false; }
  }
  // a cabeça não decidiu (sem conta lembrada): confere o login guardado; achou, carrega
  if (!window.__fbPedido()) loginGuardado().then((tem) => { if (tem) window.__fbCarregar(); window.__fbDecidir(tem); });
})();
// ---------- atalhos de DOM usados por todo o script principal ----------
const $ = (s, r = document) => r.querySelector(s);
const el = (tag, cls, html) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  return e;
};
// ícone do artista (src/icones/<nome>.svg); decorativo: o texto ou o aria-label do botão diz o que é
const icone = (nome, extra = '') => {
  const i = document.createElement('i');
  i.className = `ic ic-${nome}${extra ? ' ' + extra : ''}`;
  i.setAttribute('aria-hidden', 'true');
  return i;
};
window.icone = icone;

// ---------- HTML que veio de fora (backup, arquivo do Drive): só o que o editor das anotações escreve ----------
// Monta num documento à parte (nada roda nem carrega lá) e devolve só tags e atributos de texto. Tag desconhecida vira
// o texto dela; script, estilo, imagem, iframe, svg e companhia somem inteiros. Usado ao carregar e ao mostrar as anotações.
const HTML_TAGS_OK = new Set(['DIV', 'P', 'BR', 'B', 'I', 'U', 'S', 'STRIKE', 'STRONG', 'EM', 'SPAN', 'FONT', 'UL', 'OL', 'LI',
  'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'BLOCKQUOTE', 'PRE', 'CODE', 'SUB', 'SUP', 'HR', 'SMALL', 'MARK', 'A',
  'TABLE', 'THEAD', 'TBODY', 'TFOOT', 'TR', 'TD', 'TH']);
const HTML_TAGS_FORA = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'FRAME', 'OBJECT', 'EMBED', 'SVG', 'MATH', 'TEMPLATE', 'NOSCRIPT',
  'IMG', 'VIDEO', 'AUDIO', 'SOURCE', 'PICTURE', 'LINK', 'META', 'BASE', 'FORM', 'INPUT', 'BUTTON', 'TEXTAREA', 'SELECT', 'CANVAS']);
const HTML_ATRS_OK = new Set(['style', 'color', 'face', 'size', 'align', 'dir', 'title', 'class', 'colspan', 'rowspan', 'start']);
function limparHtml(html) {
  if (!html || typeof html !== 'string') return '';
  if (!/[<&]/.test(html)) return html;
  const doc = document.implementation.createHTMLDocument('');
  const caixa = doc.createElement('div');
  caixa.innerHTML = html; // documento sem janela: nada executa nem baixa
  (function limpar(no) {
    for (const f of [...no.childNodes]) {
      if (f.nodeType === 3) continue;
      if (f.nodeType !== 1) { f.remove(); continue; }
      if (HTML_TAGS_FORA.has(f.tagName.toUpperCase())) { f.remove(); continue; } // dentro de um svg o nome vem em minúscula
      limpar(f);
      if (!HTML_TAGS_OK.has(f.tagName)) { f.replaceWith(...f.childNodes); continue; }
      for (const a of [...f.attributes]) {
        const n = a.name.toLowerCase(), v = a.value;
        if (n === 'href' && f.tagName === 'A' && /^(https?:|mailto:)/i.test(v.trim())) continue;
        if (!HTML_ATRS_OK.has(n) || (n === 'style' && /url\s*\(|expression|javascript:|@import|behavior/i.test(v))) f.removeAttribute(a.name);
      }
      if (f.tagName === 'A') { f.setAttribute('target', '_blank'); f.setAttribute('rel', 'noopener noreferrer'); }
    }
  })(caixa);
  return caixa.innerHTML;
}
window.limparHtml = limparHtml;
// imagem guardada (retrato, anotações, quadro): só as que já vêm dentro do arquivo (data:), nunca um endereço de fora
const imagemDentro = (s) => typeof s === 'string' && /^data:image\/(png|jpe?g|webp|gif|avif|bmp);base64,[a-z0-9+/=\s]+$/i.test(s);
/* ================= sistemas de RPG =================
   O Sketcher roda um sistema por vez, escolhido antes de a página carregar (ver cabeca/sistema.js) e
   anotado em <html data-sistema="…">. Trocar de sistema recarrega a página: cada um começa limpo.
   Cada sistema diz o nome, uma prévia bem curta, os nomes das páginas da
   ficha (até 3: são as abas 1–3; Anotações, História e Livros vêm depois, iguais pra todos) e quais
   ferramentas da Comunidade valem pra ele. O conteúdo próprio (páginas, campos, regras) mora em
   src/sistemas/<id>/, e a ficha se registra com registrarFicha (ver nucleo/ficha.js). O card dele na tela inicial
   (ícone, nome e o subtítulo) fica em CARDS_INICIO, em nucleo/escolha-rpg.js, com o mesmo id. */
const SISTEMAS = {
  cpr: {
    id: 'cpr',
    nome: 'Cyberpunk RED',
    previa: 'Night City, 2045: edgerunners cheios de cromo sobrevivendo entre gangues e corporações.',
    paginas: ['Personagem', 'Equipamento', 'Cyberware'], // desenho do PDF oficial
    // onde começa cada coluna de cada página (px do desenho): no celular em pé a ficha para numa delas (nucleo/nitidez.js)
    colunas: [[0, 530, 992, 1370], [0, 485, 960, 1370], [0, 540, 845, 1370]],
    // livros que a ficha já conhece (o PDF é reconhecido pelo número de páginas e as marcações continuam valendo)
    livros: {
      regras: { nome: 'CEMK — Livro de Regras', paginas: 71, dim: [992, 1404] },
      jacket: { nome: 'CEMK — The Jacket', paginas: 62, dim: [992, 1404] },
      red: { nome: 'Cyberpunk RED — Livro Básico', paginas: 458, dim: [1005, 1305] },
    },
    // ferramentas da Comunidade que dependem das regras do CPR: ataque com PV/armadura, fichas de
    // demonstração e a cidade de exemplo (Night City)
    recursos: { ataque: true, demonstracao: true, exemplo: true },
  },
};
const SISTEMA = SISTEMAS[document.documentElement.getAttribute('data-sistema')] || SISTEMAS.cpr;

// chave no navegador dos dados de um sistema: o Cyberpunk RED mantém as chaves de antes do Sketcher
// (nada é migrado, nada se perde); os outros sistemas ganham as suas.
const CHAVES_CPR = { ficha: 'cpr-ficha-v1', notas: 'cpr-notas-v2', quadro: 'cpr-quadro-v2', livros: 'cpr-livros-v1', 'net-arquiteturas': 'cpr-net-arquiteturas-v1' };
// as Arquiteturas NET do CPR ficavam numa chave sem nome ("undefined"): passam pra delas, uma vez
try {
  const v = localStorage.getItem('undefined'), k = CHAVES_CPR['net-arquiteturas'];
  if (v && !localStorage.getItem(k) && Array.isArray(JSON.parse(v))) {
    localStorage.removeItem('undefined'); // antes, pra caber
    try { localStorage.setItem(k, v); } catch { localStorage.setItem('undefined', v); }
  }
} catch { /* sem armazenamento, ou não era delas */ }
function chaveDe(sistema, nome) { return sistema === 'cpr' ? CHAVES_CPR[nome] : `sk-${sistema}-${nome}`; }
function chaveLocal(nome) { return chaveDe(SISTEMA.id, nome); }

// a ficha de cada sistema (src/sistemas/<id>/ficha.js) se registra aqui:
//   montar(dados)   põe os campos nas páginas (dados = a ficha salva, pra quem monta a partir dela)
//   remontar(dados) refaz os campos quando chegam dados de outra ficha (backup, ficha do player) — opcional
//   recalcular()    refaz os valores calculados — opcional; gatilhoCalculo: campos que pedem recálculo
function registrarFicha(id, ficha) { if (SISTEMAS[id]) SISTEMAS[id].ficha = ficha; }
// o que a Criação rápida (scripts/criacao/) precisa saber de um sistema: depois(o, mexeu, ficha) refaz os campos
// calculados que a ficha não faz sozinha, quando as etapas do mestre mexem nos campos de que eles dependem
function registrarCriacao(id, criacao) { if (SISTEMAS[id]) SISTEMAS[id].criacao = criacao; }
// a conta do responsável pelo site (e-mail do login): é mestre sempre e tem a criação do sistema pronta
const DONOS_DO_SITE = ['matheus95533@gmail.com'];
function ehDonoDoSite() { return DONOS_DO_SITE.includes(((window.__cmConta || {}).email || '').toLowerCase()); }

// troca o sistema e recarrega (o endereço perde só o rpg=… do #, pra não voltar pro anterior)
function trocarSistema(id) {
  if (!SISTEMAS[id]) return;
  try { localStorage.setItem('sk-sistema', id); } catch { /* sem armazenamento */ }
  try { sessionStorage.setItem('sk-pular-rpg', '1'); } catch { /* idem */ } // acabou de escolher: não pergunta de novo
  const resto = location.hash.slice(1).split('&').filter((p) => p && !p.startsWith('rpg='));
  history.replaceState(null, '', location.pathname + location.search + (resto.length ? '#' + resto.join('&') : ''));
  location.reload();
}
window.SK = { SISTEMAS, SISTEMA, chaveDe, chaveLocal, trocarSistema, registrarFicha, registrarCriacao, ehDonoDoSite };
/* ================= Cyberpunk RED: a ficha é o desenho do PDF oficial =================
   Três páginas (ficha/paginas.html: o desenho de cada uma + uma camada pros campos) e os campos postos
   nas posições exatas do PDF a partir do FIELDMAP (ficha/campos.json): por página, cada campo
   preenchível — k = chave salva (data-f), t = tipo (t texto, n número, a texto longo, c caixa,
   atr/base calculados, img retrato), r = [x, y, largura, altura] em px. */
const FIELDMAP = {"0":[{"k":"NOME","t":"t","r":[35.0,315.0,365.0,30.0],"c":0,"f":18,"lab":"NOME"},{"k":"PAPEL","t":"t","r":[35.0,365.0,365.0,30.0],"c":0,"f":18,"lab":"PAPEL"},{"k":"HABILIDADE DO PAPEL","t":"t","r":[35.0,415.0,280.0,30.0],"c":0,"f":18,"lab":"HABILIDADE DO PAPEL"},{"k":"NIVEL","t":"n","r":[320.0,415.0,80.0,30.0],"c":1,"f":18,"lab":"Nível"},{"k":"NOTAS","t":"a","r":[35.0,465.0,365.0,260.0],"c":0,"f":17,"lab":"NOTAS"},{"k":"HUMANIDADE","t":"n","r":[35.0,760.0,180.0,70.0],"c":1,"f":36,"lab":"HUMANIDADE"},{"k":"HUMANIDADE TOTAL","t":"n","r":[220.0,760.0,180.0,70.0],"c":1,"f":36,"lab":"Humanidade (de)"},{"k":"PONTOS DE VIDA","t":"n","r":[35.0,865.0,120.0,35.0],"c":1,"f":22,"lab":"PONTOS DE VIDA"},{"k":"PONTOS DE VIDA 1","t":"n","r":[160.0,865.0,115.0,35.0],"c":1,"f":22,"lab":"Pontos de Vida (de)"},{"k":"GRAVEMENTE FERIDO","t":"n","r":[35.0,920.0,240.0,35.0],"c":1,"f":22,"lab":"GRAVEMENTE FERIDO"},{"k":"RESISTÊNCIA A MORTE","t":"n","r":[35.0,1010.0,240.0,35.0],"c":1,"f":22,"lab":"RESISTÊNCIA A MORTE"},{"k":"LESÕES CRÍTICAS","t":"a","r":[280.0,865.0,240.0,85.0],"c":1,"f":15,"lab":"LESÕES CRÍTICAS"},{"k":"VÍCIOS","t":"a","r":[280.0,970.0,240.0,75.0],"c":1,"f":15,"lab":"VÍCIOS"},{"k":"INT","t":"n","r":[420.0,55.0,100.0,55.0],"c":1,"stat":1,"f":36,"lab":"INT"},{"k":"REF","t":"n","r":[420.0,135.0,100.0,55.0],"c":1,"stat":1,"f":36,"lab":"REF"},{"k":"DES","t":"n","r":[420.0,215.0,100.0,55.0],"c":1,"stat":1,"f":36,"lab":"DES"},{"k":"TEC","t":"n","r":[420.0,295.0,100.0,55.0],"c":1,"stat":1,"f":36,"lab":"TEC"},{"k":"COOL","t":"n","r":[420.0,375.0,100.0,55.0],"c":1,"stat":1,"f":36,"lab":"CAR"},{"k":"FVO","t":"n","r":[420.0,455.0,100.0,55.0],"c":1,"stat":1,"f":36,"lab":"VON"},{"k":"SOR","t":"n","r":[420.0,535.0,55.0,55.0],"c":1,"stat":1,"f":36,"lab":"SOR"},{"k":"SOR TOTAL","t":"n","r":[480.0,550.0,40.0,40.0],"c":1,"f":26,"lab":"SOR (de)"},{"k":"MOV","t":"n","r":[420.0,615.0,100.0,55.0],"c":1,"stat":1,"f":36,"lab":"MOV"},{"k":"TCO","t":"n","r":[420.0,695.0,100.0,55.0],"c":1,"stat":1,"f":36,"lab":"BODY"},{"k":"EMP TOTAL","t":"n","r":[420.0,775.0,55.0,55.0],"c":1,"f":36,"lab":"EMP"},{"k":"EMP","t":"n","r":[480.0,790.0,40.0,40.0],"c":1,"stat":1,"f":26,"lab":"EMP (de)"},{"k":"ARMADURA 1","t":"t","r":[540.0,900.0,270.0,25.0],"c":0,"f":16,"lab":"ARMADURA 1"},{"k":"ARMADURA 2","t":"t","r":[540.0,930.0,270.0,25.0],"c":0,"f":16,"lab":"ARMADURA 2"},{"k":"ARMADURA 3","t":"t","r":[540.0,960.0,270.0,25.0],"c":0,"f":16,"lab":"ARMADURA 3"},{"k":"PB 1","t":"t","r":[815.0,900.0,80.0,25.0],"c":1,"f":16,"lab":"PB 1"},{"k":"PB 2","t":"t","r":[815.0,930.0,80.0,25.0],"c":1,"f":16,"lab":"PB 2"},{"k":"PB 3","t":"t","r":[815.0,960.0,80.0,25.0],"c":1,"f":16,"lab":"PB 3"},{"k":"PENALIDADE 1","t":"t","r":[900.0,900.0,95.0,25.0],"c":1,"f":16,"lab":"PENALIDADE 1"},{"k":"PENALIDADE 2","t":"t","r":[900.0,930.0,95.0,25.0],"c":1,"f":16,"lab":"PENALIDADE 2"},{"k":"PENALIDADE 3","t":"t","r":[900.0,960.0,95.0,25.0],"c":1,"f":16,"lab":"PENALIDADE 3"},{"k":"ARMA 1","t":"t","r":[1000.0,870.0,255.0,25.0],"c":0,"f":16,"lab":"ARMA 1"},{"k":"ARMA 2","t":"t","r":[1000.0,900.0,255.0,25.0],"c":0,"f":16,"lab":"ARMA 2"},{"k":"ARMA 3","t":"t","r":[1000.0,930.0,255.0,25.0],"c":0,"f":16,"lab":"ARMA 3"},{"k":"ARMA 4","t":"t","r":[1000.0,960.0,255.0,25.0],"c":0,"f":16,"lab":"ARMA 4"},{"k":"ARMA 5","t":"t","r":[1000.0,990.0,255.0,25.0],"c":0,"f":16,"lab":"ARMA 5"},{"k":"DANO 1","t":"t","r":[1260.0,870.0,85.0,25.0],"c":1,"f":16,"lab":"DANO 1"},{"k":"DANO 2","t":"t","r":[1260.0,900.0,85.0,25.0],"c":1,"f":16,"lab":"DANO 2"},{"k":"DANO 3","t":"t","r":[1260.0,930.0,85.0,25.0],"c":1,"f":16,"lab":"DANO 3"},{"k":"DANO 4","t":"t","r":[1260.0,960.0,85.0,25.0],"c":1,"f":16,"lab":"DANO 4"},{"k":"DANO 5","t":"t","r":[1260.0,990.0,85.0,25.0],"c":1,"f":16,"lab":"DANO 5"},{"k":"MUNIÇÃO 1","t":"t","r":[1350.0,870.0,100.0,25.0],"c":1,"f":16,"lab":"MUNIÇÃO 1"},{"k":"MUNIÇÃO 2","t":"t","r":[1350.0,900.0,100.0,25.0],"c":1,"f":16,"lab":"MUNIÇÃO 2"},{"k":"MUNIÇÃO 3","t":"t","r":[1350.0,930.0,100.0,25.0],"c":1,"f":16,"lab":"MUNIÇÃO 3"},{"k":"MUNIÇÃO 4","t":"t","r":[1350.0,960.0,100.0,25.0],"c":1,"f":16,"lab":"MUNIÇÃO 4"},{"k":"MUNIÇÃO 5","t":"t","r":[1350.0,990.0,100.0,25.0],"c":1,"f":16,"lab":"MUNIÇÃO 5"},{"k":"CDT 1","t":"t","r":[1455.0,870.0,75.0,25.0],"c":1,"f":16,"lab":"CDT 1"},{"k":"CDT 2","t":"t","r":[1455.0,900.0,75.0,25.0],"c":1,"f":16,"lab":"CDT 2"},{"k":"CDT 3","t":"t","r":[1455.0,930.0,75.0,25.0],"c":1,"f":16,"lab":"CDT 3"},{"k":"CDT 4","t":"t","r":[1455.0,960.0,75.0,25.0],"c":1,"f":16,"lab":"CDT 4"},{"k":"CDT 5","t":"t","r":[1455.0,990.0,75.0,25.0],"c":1,"f":16,"lab":"CDT 5"},{"k":"NOTAS 1","t":"t","r":[1535.0,870.0,350.0,25.0],"c":0,"f":16,"lab":"NOTAS 1"},{"k":"NOTAS 2","t":"t","r":[1535.0,900.0,350.0,25.0],"c":0,"f":16,"lab":"NOTAS 2"},{"k":"NOTAS 3","t":"t","r":[1535.0,930.0,350.0,25.0],"c":0,"f":16,"lab":"NOTAS 3"},{"k":"NOTAS 4","t":"t","r":[1535.0,960.0,350.0,25.0],"c":0,"f":16,"lab":"NOTAS 4"},{"k":"NOTAS 5","t":"t","r":[1535.0,990.0,350.0,25.0],"c":0,"f":16,"lab":"NOTAS 5"},{"k":"NVL 1 ATENÇÃO","t":"n","nvl":1,"s":"FVO","pdf":"NVL 1","r":[800.5,62.3,54.8,22.2],"c":1,"f":15,"lab":"NVL 1 ATENÇÃO"},{"k":"","t":"atr","s":"FVO","r":[860.3,62.3,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 1 ATENÇÃO","r":[920.2,62.3,54.8,22.2],"f":15},{"k":"NVL 2 ATENÇÃO","t":"n","nvl":1,"s":"INT","pdf":"NVL 2","r":[800.5,89.6,54.8,22.1],"c":1,"f":15,"lab":"NVL 2 ATENÇÃO"},{"k":"","t":"atr","s":"INT","r":[860.3,89.6,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 2 ATENÇÃO","r":[920.2,89.6,54.8,22.1],"f":15},{"k":"NVL 3 ATENÇÃO","t":"n","nvl":1,"s":"INT","pdf":"NVL 3","r":[800.5,116.8,54.8,22.1],"c":1,"f":15,"lab":"NVL 3 ATENÇÃO"},{"k":"","t":"atr","s":"INT","r":[860.3,116.8,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 3 ATENÇÃO","r":[920.2,116.8,54.8,22.1],"f":15},{"k":"NVL 4 ATENÇÃO","t":"n","nvl":1,"s":"INT","pdf":"NVL 4","r":[800.5,144.0,54.8,22.2],"c":1,"f":15,"lab":"NVL 4 ATENÇÃO"},{"k":"","t":"atr","s":"INT","r":[860.3,144.0,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 4 ATENÇÃO","r":[920.2,144.0,54.8,22.2],"f":15},{"k":"NVL 5 ATENÇÃO","t":"n","nvl":1,"s":"INT","pdf":"NVL 5","r":[800.5,171.3,54.8,22.1],"c":1,"f":15,"lab":"NVL 5 ATENÇÃO"},{"k":"","t":"atr","s":"INT","r":[860.3,171.3,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 5 ATENÇÃO","r":[920.2,171.3,54.8,22.1],"f":15},{"k":"NVL 6 CORPORAIS","t":"n","nvl":1,"s":"DES","pdf":"NVL 6","r":[800.5,225.7,54.8,22.2],"c":1,"f":15,"lab":"NVL 6 CORPORAIS"},{"k":"","t":"atr","s":"DES","r":[860.3,225.7,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 6 CORPORAIS","r":[920.2,225.7,54.8,22.2],"f":15},{"k":"NVL 7 CORPORAIS","t":"n","nvl":1,"s":"DES","pdf":"NVL 7","r":[800.5,253.0,54.8,22.1],"c":1,"f":15,"lab":"NVL 7 CORPORAIS"},{"k":"","t":"atr","s":"DES","r":[860.3,253.0,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 7 CORPORAIS","r":[920.2,253.0,54.8,22.1],"f":15},{"k":"NVL 8 CORPORAIS","t":"n","nvl":1,"s":"DES","pdf":"NVL 8","r":[800.5,280.2,54.8,22.1],"c":1,"f":15,"lab":"NVL 8 CORPORAIS"},{"k":"","t":"atr","s":"DES","r":[860.3,280.2,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 8 CORPORAIS","r":[920.2,280.2,54.8,22.1],"f":15},{"k":"NVL 9 CORPORAIS","t":"n","nvl":1,"s":"FVO","pdf":"NVL 9","r":[800.5,307.4,54.8,22.2],"c":1,"f":15,"lab":"NVL 9 CORPORAIS"},{"k":"","t":"atr","s":"FVO","r":[860.3,307.4,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 9 CORPORAIS","r":[920.2,307.4,54.8,22.2],"f":15},{"k":"NVL 10 CORPORAIS","t":"n","nvl":1,"s":"FVO","pdf":"NVL 10","r":[800.5,334.7,54.8,22.1],"c":1,"f":15,"lab":"NVL 10 CORPORAIS"},{"k":"","t":"atr","s":"FVO","r":[860.3,334.7,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 10 CORPORAIS","r":[920.2,334.7,54.8,22.1],"f":15},{"k":"NVL 11 CORPORAIS","t":"n","nvl":1,"s":"DES","pdf":"NVL 11","r":[800.5,361.9,54.8,22.1],"c":1,"f":15,"lab":"NVL 11 CORPORAIS"},{"k":"","t":"atr","s":"DES","r":[860.3,361.9,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 11 CORPORAIS","r":[920.2,361.9,54.8,22.1],"f":15},{"k":"NVL 12 CONDUÇÃO","t":"n","nvl":1,"s":"REF","pdf":"NVL 12","r":[800.5,416.4,54.8,22.1],"c":1,"f":15,"lab":"NVL 12 CONDUÇÃO"},{"k":"","t":"atr","s":"REF","r":[860.3,416.4,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 12 CONDUÇÃO","r":[920.2,416.4,54.8,22.1],"f":15},{"k":"NVL 13 CONDUÇÃO","t":"n","nvl":1,"s":"REF","pdf":"NVL 13","r":[800.5,443.6,54.8,22.1],"c":1,"f":15,"lab":"NVL 13 CONDUÇÃO"},{"k":"","t":"atr","s":"REF","r":[860.3,443.6,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 13 CONDUÇÃO","r":[920.2,443.6,54.8,22.1],"f":15},{"k":"NVL 14 CONDUÇÃO","t":"n","nvl":1,"s":"REF","pdf":"NVL 14","r":[800.5,470.8,54.8,22.2],"c":1,"f":15,"lab":"NVL 14 CONDUÇÃO"},{"k":"","t":"atr","s":"REF","r":[860.3,470.8,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 14 CONDUÇÃO","r":[920.2,470.8,54.8,22.2],"f":15},{"k":"NVL 15 CONDUÇÃO","t":"n","nvl":1,"s":"REF","pdf":"NVL 15","r":[800.5,498.1,54.8,22.1],"c":1,"f":15,"lab":"NVL 15 CONDUÇÃO"},{"k":"","t":"atr","s":"REF","r":[860.3,498.1,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 15 CONDUÇÃO","r":[920.2,498.1,54.8,22.1],"f":15},{"k":"NVL 16 EDUCAÇÃO A","t":"n","nvl":1,"s":"INT","pdf":"NVL 16","r":[800.5,552.5,54.8,22.2],"c":1,"f":15,"lab":"NVL 16 EDUCAÇÃO A"},{"k":"","t":"atr","s":"INT","r":[860.3,552.5,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 16 EDUCAÇÃO A","r":[920.2,552.5,54.8,22.2],"f":15},{"k":"NVL 17 EDUCAÇÃO A","t":"n","nvl":1,"s":"INT","pdf":"NVL 17","r":[800.5,579.8,54.8,22.1],"c":1,"f":15,"lab":"NVL 17 EDUCAÇÃO A"},{"k":"","t":"atr","s":"INT","r":[860.3,579.8,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 17 EDUCAÇÃO A","r":[920.2,579.8,54.8,22.1],"f":15},{"k":"NVL 18 EDUCAÇÃO A","t":"n","nvl":1,"s":"INT","pdf":"NVL 18","r":[800.5,607.0,54.8,22.1],"c":1,"f":15,"lab":"NVL 18 EDUCAÇÃO A"},{"k":"","t":"atr","s":"INT","r":[860.3,607.0,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 18 EDUCAÇÃO A","r":[920.2,607.0,54.8,22.1],"f":15},{"k":"NVL 19 EDUCAÇÃO A","t":"n","nvl":1,"s":"INT","pdf":"NVL 19","r":[800.5,634.2,54.8,22.2],"c":1,"f":15,"lab":"NVL 19 EDUCAÇÃO A"},{"k":"","t":"atr","s":"INT","r":[860.3,634.2,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 19 EDUCAÇÃO A","r":[920.2,634.2,54.8,22.2],"f":15},{"k":"NVL 20 EDUCAÇÃO A","t":"n","nvl":1,"s":"INT","pdf":"NVL 20","r":[800.5,661.5,54.8,22.1],"c":1,"f":15,"lab":"NVL 20 EDUCAÇÃO A"},{"k":"","t":"atr","s":"INT","r":[860.3,661.5,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 20 EDUCAÇÃO A","r":[920.2,661.5,54.8,22.1],"f":15},{"k":"NVL 21 EDUCAÇÃO A","t":"n","nvl":1,"s":"INT","pdf":"NVL 21","r":[800.5,688.7,54.8,22.1],"c":1,"f":15,"lab":"NVL 21 EDUCAÇÃO A"},{"k":"","t":"atr","s":"INT","r":[860.3,688.7,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 21 EDUCAÇÃO A","r":[920.2,688.7,54.8,22.1],"f":15},{"k":"NVL 22 EDUCAÇÃO A","t":"n","nvl":1,"s":"INT","pdf":"NVL 22","r":[800.5,715.9,54.8,22.2],"c":1,"f":15,"lab":"NVL 22 EDUCAÇÃO A"},{"k":"","t":"atr","s":"INT","r":[860.3,715.9,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 22 EDUCAÇÃO A","r":[920.2,715.9,54.8,22.2],"f":15},{"k":"NVL 23 EDUCAÇÃO A","t":"n","nvl":1,"s":"INT","pdf":"NVL 23","r":[800.5,743.2,54.8,22.1],"c":1,"f":15,"lab":"NVL 23 EDUCAÇÃO A"},{"k":"","t":"atr","s":"INT","r":[860.3,743.2,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 23 EDUCAÇÃO A","r":[920.2,743.2,54.8,22.1],"f":15},{"k":"NVL 24 EDUCAÇÃO A","t":"n","nvl":1,"s":"INT","pdf":"NVL 24","r":[800.5,770.6,54.8,22.2],"c":1,"f":15,"lab":"NVL 24 EDUCAÇÃO A"},{"k":"","t":"atr","s":"INT","r":[860.3,770.6,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 24 EDUCAÇÃO A","r":[920.2,770.6,54.8,22.2],"f":15},{"k":"NVL 25 EDUCAÇÃO A","t":"n","nvl":1,"s":"INT","pdf":"NVL 25","r":[800.5,797.8,54.8,22.2],"c":1,"f":15,"lab":"NVL 25 EDUCAÇÃO A"},{"k":"","t":"atr","s":"INT","r":[860.3,797.8,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 25 EDUCAÇÃO A","r":[920.2,797.8,54.8,22.2],"f":15},{"k":"__img","t":"img","r":[35.0,30.9,365.0,265.1],"f":36,"lab":"__img"},{"k":"NVL SUB IDIOMA DAS RUAS","t":"n","nvl":1,"s":"INT","pdf":"NVL 26","r":[1255.5,89.6,54.8,22.1],"c":1,"f":15,"lab":"NVL SUB IDIOMA DAS RUAS"},{"k":"","t":"atr","s":"INT","r":[1315.3,89.6,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL SUB IDIOMA DAS RUAS","r":[1375.2,89.6,54.8,22.1],"f":15},{"k":"NVL SUB IDIOMA 1","t":"n","nvl":1,"s":"INT","pdf":"NVL 27","r":[1255.5,116.8,54.8,22.1],"c":1,"f":15,"lab":"NVL SUB IDIOMA 1"},{"k":"","t":"atr","s":"INT","r":[1315.3,116.8,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL SUB IDIOMA 1","r":[1375.2,116.8,54.8,22.1],"f":15},{"k":"NVL SUB IDIOMA 2","t":"n","nvl":1,"s":"INT","pdf":"NVL 28","r":[1255.5,144.0,54.8,22.2],"c":1,"f":15,"lab":"NVL SUB IDIOMA 2"},{"k":"","t":"atr","s":"INT","r":[1315.3,144.0,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL SUB IDIOMA 2","r":[1375.2,144.0,54.8,22.2],"f":15},{"k":"NVL 29 EDUCAÇÃO B","t":"n","nvl":1,"s":"INT","pdf":"NVL 29","r":[1255.5,171.3,54.8,22.1],"c":1,"f":15,"lab":"NVL 29 EDUCAÇÃO B"},{"k":"","t":"atr","s":"INT","r":[1315.3,171.3,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 29 EDUCAÇÃO B","r":[1375.2,171.3,54.8,22.1],"f":15},{"k":"NVL SUB SUA CASA","t":"n","nvl":1,"s":"INT","pdf":"NVL 30","r":[1255.5,225.7,54.8,22.2],"c":1,"f":15,"lab":"NVL SUB SUA CASA"},{"k":"","t":"atr","s":"INT","r":[1315.3,225.7,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL SUB SUA CASA","r":[1375.2,225.7,54.8,22.2],"f":15},{"k":"NVL SUB ESPECIALISTA LOCAL 1","t":"n","nvl":1,"s":"INT","pdf":"NVL 31","r":[1255.5,253.0,54.8,22.1],"c":1,"f":15,"lab":"NVL SUB ESPECIALISTA LOCAL 1"},{"k":"","t":"atr","s":"INT","r":[1315.3,253.0,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL SUB ESPECIALISTA LOCAL 1","r":[1375.2,253.0,54.8,22.1],"f":15},{"k":"NVL SUB ESPECIALISTA LOCAL 2","t":"n","nvl":1,"s":"INT","pdf":"NVL 32","r":[1255.5,280.2,54.8,22.1],"c":1,"f":15,"lab":"NVL SUB ESPECIALISTA LOCAL 2"},{"k":"","t":"atr","s":"INT","r":[1315.3,280.2,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL SUB ESPECIALISTA LOCAL 2","r":[1375.2,280.2,54.8,22.1],"f":15},{"k":"NVL SUB CIÊNCIA 1","t":"n","nvl":1,"s":"INT","pdf":"NVL 33","r":[1255.5,334.7,54.8,22.1],"c":1,"f":15,"lab":"NVL SUB CIÊNCIA 1"},{"k":"","t":"atr","s":"INT","r":[1315.3,334.7,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL SUB CIÊNCIA 1","r":[1375.2,334.7,54.8,22.1],"f":15},{"k":"NVL SUB CIÊNCIA 2","t":"n","nvl":1,"s":"INT","pdf":"NVL 34","r":[1255.5,361.9,54.8,22.1],"c":1,"f":15,"lab":"NVL SUB CIÊNCIA 2"},{"k":"","t":"atr","s":"INT","r":[1315.3,361.9,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL SUB CIÊNCIA 2","r":[1375.2,361.9,54.8,22.1],"f":15},{"k":"NVL 35 EDUCAÇÃO B","t":"n","nvl":1,"s":"INT","pdf":"NVL 35","r":[1255.5,389.1,54.8,22.2],"c":1,"f":15,"lab":"NVL 35 EDUCAÇÃO B"},{"k":"","t":"atr","s":"INT","r":[1315.3,389.1,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 35 EDUCAÇÃO B","r":[1375.2,389.1,54.8,22.2],"f":15},{"k":"NVL 36 EDUCAÇÃO B","t":"n","nvl":1,"s":"INT","pdf":"NVL 36","r":[1255.5,416.4,54.8,22.1],"c":1,"f":15,"lab":"NVL 36 EDUCAÇÃO B"},{"k":"","t":"atr","s":"INT","r":[1315.3,416.4,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 36 EDUCAÇÃO B","r":[1375.2,416.4,54.8,22.1],"f":15},{"k":"NVL 37 LUTA","t":"n","nvl":1,"s":"DES","pdf":"NVL 37","r":[1255.5,470.8,54.8,22.2],"c":1,"f":15,"lab":"NVL 37 LUTA"},{"k":"","t":"atr","s":"DES","r":[1315.3,470.8,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 37 LUTA","r":[1375.2,470.8,54.8,22.2],"f":15},{"k":"NVL 38 LUTA","t":"n","nvl":1,"s":"DES","pdf":"NVL 38","r":[1255.5,498.1,54.8,22.1],"c":1,"f":15,"lab":"NVL 38 LUTA"},{"k":"","t":"atr","s":"DES","r":[1315.3,498.1,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 38 LUTA","r":[1375.2,498.1,54.8,22.1],"f":15},{"k":"NVL 39 LUTA","t":"n","nvl":1,"s":"DES","pdf":"NVL 39","r":[1255.5,525.3,54.8,22.1],"c":1,"f":15,"lab":"NVL 39 LUTA"},{"k":"","t":"atr","s":"DES","r":[1315.3,525.3,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 39 LUTA","r":[1375.2,525.3,54.8,22.1],"f":15},{"k":"NVL 40 LUTA","t":"n","nvl":1,"s":"DES","pdf":"NVL 40","r":[1255.5,552.5,54.8,22.2],"c":1,"f":15,"lab":"NVL 40 LUTA"},{"k":"","t":"atr","s":"DES","r":[1315.3,552.5,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 40 LUTA","r":[1375.2,552.5,54.8,22.2],"f":15},{"k":"NVL 41 PERFORMANCE","t":"n","nvl":1,"s":"COOL","pdf":"NVL 41","r":[1255.5,607.0,54.8,22.1],"c":1,"f":15,"lab":"NVL 41 PERFORMANCE"},{"k":"","t":"atr","s":"COOL","r":[1315.3,607.0,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 41 PERFORMANCE","r":[1375.2,607.0,54.8,22.1],"f":15},{"k":"NVL SUB INSTRUMENTO 1","t":"n","nvl":1,"s":"TEC","pdf":"NVL 42","r":[1255.5,661.5,54.8,22.1],"c":1,"f":15,"lab":"NVL SUB INSTRUMENTO 1"},{"k":"","t":"atr","s":"TEC","r":[1315.3,661.5,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL SUB INSTRUMENTO 1","r":[1375.2,661.5,54.8,22.1],"f":15},{"k":"NVL SUB INSTRUMENTO 2","t":"n","nvl":1,"s":"TEC","pdf":"NVL 43","r":[1255.5,688.7,54.8,22.1],"c":1,"f":15,"lab":"NVL SUB INSTRUMENTO 2"},{"k":"","t":"atr","s":"TEC","r":[1315.3,688.7,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL SUB INSTRUMENTO 2","r":[1375.2,688.7,54.8,22.1],"f":15},{"k":"NVL 44 ARMAS A","t":"n","nvl":1,"s":"REF","pdf":"NVL 44","r":[1255.5,743.2,54.8,22.1],"c":1,"f":15,"lab":"NVL 44 ARMAS A"},{"k":"","t":"atr","s":"REF","r":[1315.3,743.2,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 44 ARMAS A","r":[1375.2,743.2,54.8,22.1],"f":15},{"k":"NVL 45 ARMAS A","t":"n","nvl":1,"s":"REF","pdf":"NVL 45","r":[1255.5,770.6,54.8,22.2],"c":1,"f":15,"lab":"NVL 45 ARMAS A"},{"k":"","t":"atr","s":"REF","r":[1315.3,770.6,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 45 ARMAS A","r":[1375.2,770.6,54.8,22.2],"f":15},{"k":"NVL 46 ARMAS A","t":"n","nvl":1,"s":"REF","pdf":"NVL 46","r":[1255.5,797.8,54.8,22.2],"c":1,"f":15,"lab":"NVL 46 ARMAS A"},{"k":"","t":"atr","s":"REF","r":[1315.3,797.8,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 46 ARMAS A","r":[1375.2,797.8,54.8,22.2],"f":15},{"k":"NVL 47 ARMAS B","t":"n","nvl":1,"s":"REF","pdf":"NVL 47","r":[1710.5,62.3,54.8,22.2],"c":1,"f":15,"lab":"NVL 47 ARMAS B"},{"k":"","t":"atr","s":"REF","r":[1770.3,62.3,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 47 ARMAS B","r":[1830.2,62.3,54.8,22.2],"f":15},{"k":"NVL 48 ARMAS B","t":"n","nvl":1,"s":"REF","pdf":"NVL 48","r":[1710.5,89.6,54.8,22.1],"c":1,"f":15,"lab":"NVL 48 ARMAS B"},{"k":"","t":"atr","s":"REF","r":[1770.3,89.6,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 48 ARMAS B","r":[1830.2,89.6,54.8,22.1],"f":15},{"k":"NVL 49 SOCIAIS","t":"n","nvl":1,"s":"COOL","pdf":"NVL 49","r":[1710.5,144.0,54.8,22.2],"c":1,"f":15,"lab":"NVL 49 SOCIAIS"},{"k":"","t":"atr","s":"COOL","r":[1770.3,144.0,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 49 SOCIAIS","r":[1830.2,144.0,54.8,22.2],"f":15},{"k":"NVL 50 SOCIAIS","t":"n","nvl":1,"s":"EMP","pdf":"NVL 50","r":[1710.5,171.3,54.8,22.1],"c":1,"f":15,"lab":"NVL 50 SOCIAIS"},{"k":"","t":"atr","s":"EMP","r":[1770.3,171.3,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 50 SOCIAIS","r":[1830.2,171.3,54.8,22.1],"f":15},{"k":"NVL 51 SOCIAIS","t":"n","nvl":1,"s":"EMP","pdf":"NVL 51","r":[1710.5,198.5,54.8,22.1],"c":1,"f":15,"lab":"NVL 51 SOCIAIS"},{"k":"","t":"atr","s":"EMP","r":[1770.3,198.5,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 51 SOCIAIS","r":[1830.2,198.5,54.8,22.1],"f":15},{"k":"NVL 52 SOCIAIS","t":"n","nvl":1,"s":"COOL","pdf":"NVL 52","r":[1710.5,225.7,54.8,22.2],"c":1,"f":15,"lab":"NVL 52 SOCIAIS"},{"k":"","t":"atr","s":"COOL","r":[1770.3,225.7,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 52 SOCIAIS","r":[1830.2,225.7,54.8,22.2],"f":15},{"k":"NVL 53 SOCIAIS","t":"n","nvl":1,"s":"COOL","pdf":"NVL 53","r":[1710.5,253.0,54.8,22.1],"c":1,"f":15,"lab":"NVL 53 SOCIAIS"},{"k":"","t":"atr","s":"COOL","r":[1770.3,253.0,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 53 SOCIAIS","r":[1830.2,253.0,54.8,22.1],"f":15},{"k":"NVL 54 SOCIAIS","t":"n","nvl":1,"s":"COOL","pdf":"NVL 54","r":[1710.5,280.2,54.8,22.1],"c":1,"f":15,"lab":"NVL 54 SOCIAIS"},{"k":"","t":"atr","s":"COOL","r":[1770.3,280.2,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 54 SOCIAIS","r":[1830.2,280.2,54.8,22.1],"f":15},{"k":"NVL 55 SOCIAIS","t":"n","nvl":1,"s":"COOL","pdf":"NVL 55","r":[1710.5,307.4,54.8,22.2],"c":1,"f":15,"lab":"NVL 55 SOCIAIS"},{"k":"","t":"atr","s":"COOL","r":[1770.3,307.4,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 55 SOCIAIS","r":[1830.2,307.4,54.8,22.2],"f":15},{"k":"NVL 56 SOCIAIS","t":"n","nvl":1,"s":"COOL","pdf":"NVL 56","r":[1710.5,334.7,54.8,22.1],"c":1,"f":15,"lab":"NVL 56 SOCIAIS"},{"k":"","t":"atr","s":"COOL","r":[1770.3,334.7,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 56 SOCIAIS","r":[1830.2,334.7,54.8,22.1],"f":15},{"k":"NVL 57 SOCIAIS","t":"n","nvl":1,"s":"COOL","pdf":"NVL 57","r":[1710.5,361.9,54.8,22.1],"c":1,"f":15,"lab":"NVL 57 SOCIAIS"},{"k":"","t":"atr","s":"COOL","r":[1770.3,361.9,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 57 SOCIAIS","r":[1830.2,361.9,54.8,22.1],"f":15},{"k":"NVL 58 TÉCNICAS","t":"n","nvl":1,"s":"TEC","pdf":"NVL 58","r":[1710.5,416.4,54.8,22.1],"c":1,"f":15,"lab":"NVL 58 TÉCNICAS"},{"k":"","t":"atr","s":"TEC","r":[1770.3,416.4,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 58 TÉCNICAS","r":[1830.2,416.4,54.8,22.1],"f":15},{"k":"NVL 59 TÉCNICAS","t":"n","nvl":1,"s":"TEC","pdf":"NVL 59","r":[1710.5,443.6,54.8,22.1],"c":1,"f":15,"lab":"NVL 59 TÉCNICAS"},{"k":"","t":"atr","s":"TEC","r":[1770.3,443.6,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 59 TÉCNICAS","r":[1830.2,443.6,54.8,22.1],"f":15},{"k":"NVL 60 TÉCNICAS","t":"n","nvl":1,"s":"TEC","pdf":"NVL 60","r":[1710.5,470.8,54.8,22.2],"c":1,"f":15,"lab":"NVL 60 TÉCNICAS"},{"k":"","t":"atr","s":"TEC","r":[1770.3,470.8,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 60 TÉCNICAS","r":[1830.2,470.8,54.8,22.2],"f":15},{"k":"NVL 61 TÉCNICAS","t":"n","nvl":1,"s":"TEC","pdf":"NVL 61","r":[1710.5,498.1,54.8,22.1],"c":1,"f":15,"lab":"NVL 61 TÉCNICAS"},{"k":"","t":"atr","s":"TEC","r":[1770.3,498.1,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 61 TÉCNICAS","r":[1830.2,498.1,54.8,22.1],"f":15},{"k":"NVL 62 TÉCNICAS","t":"n","nvl":1,"s":"TEC","pdf":"NVL 62","r":[1710.5,525.3,54.8,22.1],"c":1,"f":15,"lab":"NVL 62 TÉCNICAS"},{"k":"","t":"atr","s":"TEC","r":[1770.3,525.3,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 62 TÉCNICAS","r":[1830.2,525.3,54.8,22.1],"f":15},{"k":"NVL 63 TÉCNICAS","t":"n","nvl":1,"s":"TEC","pdf":"NVL 63","r":[1710.5,552.5,54.8,22.2],"c":1,"f":15,"lab":"NVL 63 TÉCNICAS"},{"k":"","t":"atr","s":"TEC","r":[1770.3,552.5,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 63 TÉCNICAS","r":[1830.2,552.5,54.8,22.2],"f":15},{"k":"NVL 64 TÉCNICAS","t":"n","nvl":1,"s":"TEC","pdf":"NVL 64","r":[1710.5,579.8,54.8,22.1],"c":1,"f":15,"lab":"NVL 64 TÉCNICAS"},{"k":"","t":"atr","s":"TEC","r":[1770.3,579.8,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 64 TÉCNICAS","r":[1830.2,579.8,54.8,22.1],"f":15},{"k":"NVL 65 TÉCNICAS","t":"n","nvl":1,"s":"TEC","pdf":"NVL 65","r":[1710.5,607.0,54.8,22.1],"c":1,"f":15,"lab":"NVL 65 TÉCNICAS"},{"k":"","t":"atr","s":"TEC","r":[1770.3,607.0,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 65 TÉCNICAS","r":[1830.2,607.0,54.8,22.1],"f":15},{"k":"NVL 66 TÉCNICAS","t":"n","nvl":1,"s":"TEC","pdf":"NVL 66","r":[1710.5,634.2,54.8,22.2],"c":1,"f":15,"lab":"NVL 66 TÉCNICAS"},{"k":"","t":"atr","s":"TEC","r":[1770.3,634.2,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 66 TÉCNICAS","r":[1830.2,634.2,54.8,22.2],"f":15},{"k":"NVL 67 TÉCNICAS","t":"n","nvl":1,"s":"TEC","pdf":"NVL 67","r":[1710.5,661.5,54.8,22.1],"c":1,"f":15,"lab":"NVL 67 TÉCNICAS"},{"k":"","t":"atr","s":"TEC","r":[1770.3,661.5,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 67 TÉCNICAS","r":[1830.2,661.5,54.8,22.1],"f":15},{"k":"NVL 68 TÉCNICAS","t":"n","nvl":1,"s":"TEC","pdf":"NVL 68","r":[1710.5,688.7,54.8,22.1],"c":1,"f":15,"lab":"NVL 68 TÉCNICAS"},{"k":"","t":"atr","s":"TEC","r":[1770.3,688.7,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 68 TÉCNICAS","r":[1830.2,688.7,54.8,22.1],"f":15},{"k":"NVL 69 TÉCNICAS","t":"n","nvl":1,"s":"TEC","pdf":"NVL 69","r":[1710.5,715.9,54.8,22.2],"c":1,"f":15,"lab":"NVL 69 TÉCNICAS"},{"k":"","t":"atr","s":"TEC","r":[1770.3,715.9,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 69 TÉCNICAS","r":[1830.2,715.9,54.8,22.2],"f":15},{"k":"NVL 70 TÉCNICAS","t":"n","nvl":1,"s":"TEC","pdf":"NVL 70","r":[1710.5,743.2,54.8,22.1],"c":1,"f":15,"lab":"NVL 70 TÉCNICAS"},{"k":"","t":"atr","s":"TEC","r":[1770.3,743.2,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 70 TÉCNICAS","r":[1830.2,743.2,54.8,22.1],"f":15},{"k":"NVL 71 TÉCNICAS","t":"n","nvl":1,"s":"TEC","pdf":"NVL 71","r":[1710.5,770.6,54.8,22.2],"c":1,"f":15,"lab":"NVL 71 TÉCNICAS"},{"k":"","t":"atr","s":"TEC","r":[1770.3,770.6,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 71 TÉCNICAS","r":[1830.2,770.6,54.8,22.2],"f":15},{"k":"NVL 72 TÉCNICAS","t":"n","nvl":1,"s":"TEC","pdf":"NVL 72","r":[1710.5,797.8,54.8,22.2],"c":1,"f":15,"lab":"NVL 72 TÉCNICAS"},{"k":"","t":"atr","s":"TEC","r":[1770.3,797.8,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 72 TÉCNICAS","r":[1830.2,797.8,54.8,22.2],"f":15},{"k":"IDIOMA 1","t":"t","r":[1030.0,116.8,220.5,22.1],"c":0,"f":15,"lab":"IDIOMA 1"},{"k":"IDIOMA 2","t":"t","r":[1030.0,144.0,220.5,22.2],"c":0,"f":15,"lab":"IDIOMA 2"},{"k":"ESPECIALISTA LOCAL 1","t":"t","r":[1030.0,253.0,220.5,22.1],"c":0,"f":15,"lab":"ESPECIALISTA LOCAL 1"},{"k":"ESPECIALISTA LOCAL 2","t":"t","r":[1030.0,280.2,220.5,22.1],"c":0,"f":15,"lab":"ESPECIALISTA LOCAL 2"},{"k":"CIÊNCIA 1","t":"t","r":[1030.0,334.7,220.5,22.1],"c":0,"f":15,"lab":"CIÊNCIA 1"},{"k":"CIÊNCIA 2","t":"t","r":[1030.0,361.9,220.5,22.1],"c":0,"f":15,"lab":"CIÊNCIA 2"},{"k":"INSTRUMENTO 1","t":"t","r":[1030.0,661.5,220.5,22.1],"c":0,"f":15,"lab":"INSTRUMENTO 1"},{"k":"INSTRUMENTO 2","t":"t","r":[1030.0,688.7,220.5,22.1],"c":0,"f":15,"lab":"INSTRUMENTO 2"},{"k":"ARMA 6","t":"t","r":[1000.0,1020.0,255.0,25.0],"c":0,"f":16,"lab":"ARMA 6"},{"k":"DANO 6","t":"t","r":[1260.0,1020.0,85.0,25.0],"c":1,"f":16,"lab":"DANO 6"},{"k":"MUNIÇÃO 6","t":"t","r":[1350.0,1020.0,100.0,25.0],"c":1,"f":16,"lab":"MUNIÇÃO 6"},{"k":"CDT 6","t":"t","r":[1455.0,1020.0,75.0,25.0],"c":1,"f":16,"lab":"CDT 6"},{"k":"NOTAS 6","t":"t","r":[1535.0,1020.0,350.0,25.0],"c":0,"f":16,"lab":"NOTAS 6"},{"k":"ARMADURA 4","t":"t","r":[540.0,990.0,270.0,25.0],"c":0,"f":16,"lab":"ARMADURA 4"},{"k":"PB 4","t":"t","r":[815.0,990.0,80.0,25.0],"c":1,"f":16,"lab":"PB 4"},{"k":"PENALIDADE 4","t":"t","r":[900.0,990.0,95.0,25.0],"c":1,"f":16,"lab":"PENALIDADE 4"}],"1":[{"k":"ALIADOS","t":"t","r":[35.0,50.0,915.0,25.0],"c":0,"f":16,"lab":"ALIADOS"},{"k":"PONTOS DE EXPERIÊNCIA","t":"n","r":[35.0,95.0,200.0,25.0],"c":1,"f":16,"lab":"PONTOS DE EXPERIÊNCIA"},{"k":"PONTOS DE EXPERIÊNCIA TOTAIS","t":"n","r":[240.0,95.0,200.0,25.0],"c":1,"f":16,"lab":"Pontos de Experiência (de)"},{"k":"REPUTAÇÃO","t":"t","r":[35.0,140.0,405.0,25.0],"c":1,"f":16,"lab":"REPUTAÇÃO"},{"k":"EVENTOS DE REPUTAÇÃO","t":"a","r":[445.0,95.0,505.0,70.0],"c":0,"f":15,"lab":"EVENTOS DE REPUTAÇÃO"},{"k":"ORIGENS CULTURAIS","t":"a","r":[35.0,235.0,455.0,45.0],"c":0,"f":15,"lab":"ORIGENS CULTURAIS"},{"k":"PERSONALIDADE","t":"a","r":[495.0,235.0,455.0,45.0],"c":0,"f":15,"lab":"PERSONALIDADE"},{"k":"ESTILO DAS ROUPAS","t":"a","r":[35.0,300.0,455.0,45.0],"c":0,"f":15,"lab":"ESTILO DAS ROUPAS"},{"k":"ESTILO DO CABELO","t":"a","r":[495.0,300.0,455.0,45.0],"c":0,"f":15,"lab":"ESTILO DO CABELO"},{"k":"O QUE VOCÊ MAIS VALORIZA?","t":"a","r":[35.0,365.0,455.0,45.0],"c":0,"f":15,"lab":"O QUE VOCÊ MAIS VALORIZA?"},{"k":"QUAL A SUA OPINIÃO EM RELAÇÃO A MAIORIA DAS PESSOAS?","t":"a","r":[495.0,365.0,455.0,45.0],"c":0,"f":15,"lab":"QUAL A SUA OPINIÃO EM RELAÇÃO A MAIORIA DAS PESSOAS?"},{"k":"PESSOA QUE MAIS VALORIZA","t":"a","r":[35.0,430.0,455.0,45.0],"c":0,"f":15,"lab":"PESSOA QUE MAIS VALORIZA"},{"k":"OBJETO QUE MAIS VALORIZA","t":"a","r":[495.0,430.0,455.0,45.0],"c":0,"f":15,"lab":"OBJETO QUE MAIS VALORIZA"},{"k":"ANTECEDENTE FAMILIAR","t":"a","r":[35.0,495.0,455.0,45.0],"c":0,"f":15,"lab":"ANTECEDENTE FAMILIAR"},{"k":"AMBIENTE DA SUA INFÂNCIA","t":"a","r":[495.0,495.0,455.0,45.0],"c":0,"f":15,"lab":"AMBIENTE DA SUA INFÂNCIA"},{"k":"TRAGÉDIA FAMILIAR","t":"a","r":[35.0,560.0,455.0,45.0],"c":0,"f":15,"lab":"TRAGÉDIA FAMILIAR"},{"k":"OBJETIVO DE VIDA","t":"a","r":[495.0,560.0,455.0,45.0],"c":0,"f":15,"lab":"OBJETIVO DE VIDA"},{"k":"AMIGOS 1","t":"a","r":[80.0,635.0,410.0,60.0],"c":0,"f":15,"lab":"AMIGOS 1"},{"k":"AMIGOS 2","t":"a","r":[80.0,700.0,410.0,60.0],"c":0,"f":15,"lab":"AMIGOS 2"},{"k":"AMIGOS 3","t":"a","r":[80.0,765.0,410.0,60.0],"c":0,"f":15,"lab":"AMIGOS 3"},{"k":"AMORES TRÁGICOS 1","t":"a","r":[540.0,635.0,410.0,60.0],"c":0,"f":15,"lab":"AMORES TRÁGICOS 1"},{"k":"AMORES TRÁGICOS 2","t":"a","r":[540.0,700.0,410.0,60.0],"c":0,"f":15,"lab":"AMORES TRÁGICOS 2"},{"k":"QUEM 1","t":"a","r":[130.0,855.0,175.0,60.0],"c":0,"f":15,"lab":"QUEM 1"},{"k":"QUEM 2","t":"a","r":[130.0,920.0,175.0,60.0],"c":0,"f":15,"lab":"QUEM 2"},{"k":"QUEM 3","t":"a","r":[130.0,985.0,175.0,60.0],"c":0,"f":15,"lab":"QUEM 3"},{"k":"O QUE CAUSOU ISSO 1","t":"a","r":[310.0,855.0,180.0,60.0],"c":0,"f":15,"lab":"O QUE CAUSOU ISSO 1"},{"k":"O QUE CAUSOU ISSO 2","t":"a","r":[310.0,920.0,180.0,60.0],"c":0,"f":15,"lab":"O QUE CAUSOU ISSO 2"},{"k":"O QUE CAUSOU ISSO 3","t":"a","r":[310.0,985.0,180.0,60.0],"c":0,"f":15,"lab":"O QUE CAUSOU ISSO 3"},{"k":"COMO ELE(A) PODE TE CONFRONTAR 1","t":"a","r":[495.0,855.0,270.0,60.0],"c":0,"f":15,"lab":"COMO ELE(A) PODE TE CONFRONTAR 1"},{"k":"COMO ELE(A) PODE TE CONFRONTAR 2","t":"a","r":[495.0,920.0,270.0,60.0],"c":0,"f":15,"lab":"COMO ELE(A) PODE TE CONFRONTAR 2"},{"k":"COMO ELE(A) PODE TE CONFRONTAR 3","t":"a","r":[495.0,985.0,270.0,60.0],"c":0,"f":15,"lab":"COMO ELE(A) PODE TE CONFRONTAR 3"},{"k":"O QUE VAI ACONTECER 1","t":"a","r":[770.0,855.0,180.0,60.0],"c":0,"f":15,"lab":"O QUE VAI ACONTECER 1"},{"k":"O QUE VAI ACONTECER 2","t":"a","r":[770.0,920.0,180.0,60.0],"c":0,"f":15,"lab":"O QUE VAI ACONTECER 2"},{"k":"O QUE VAI ACONTECER 3","t":"a","r":[770.0,985.0,180.0,60.0],"c":0,"f":15,"lab":"O QUE VAI ACONTECER 3"},{"k":"EQUIPAMENTO 1","t":"t","r":[970.0,65.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 1"},{"k":"EQUIPAMENTO 2","t":"t","r":[970.0,95.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 2"},{"k":"EQUIPAMENTO 3","t":"t","r":[970.0,125.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 3"},{"k":"EQUIPAMENTO 4","t":"t","r":[970.0,155.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 4"},{"k":"EQUIPAMENTO 5","t":"t","r":[970.0,185.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 5"},{"k":"EQUIPAMENTO 6","t":"t","r":[970.0,215.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 6"},{"k":"EQUIPAMENTO 7","t":"t","r":[970.0,245.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 7"},{"k":"EQUIPAMENTO 8","t":"t","r":[970.0,275.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 8"},{"k":"EQUIPAMENTO 9","t":"t","r":[970.0,305.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 9"},{"k":"EQUIPAMENTO 10","t":"t","r":[970.0,335.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 10"},{"k":"EQUIPAMENTO 11","t":"t","r":[970.0,365.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 11"},{"k":"EQUIPAMENTO 12","t":"t","r":[970.0,395.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 12"},{"k":"EQUIPAMENTO 13","t":"t","r":[970.0,425.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 13"},{"k":"EQUIPAMENTO 14","t":"t","r":[970.0,455.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 14"},{"k":"EQUIPAMENTO 15","t":"t","r":[970.0,485.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 15"},{"k":"EQUIPAMENTO 16","t":"t","r":[970.0,515.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 16"},{"k":"NOTAS EQUIPAMENTO 1","t":"t","r":[1225.0,65.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 1"},{"k":"NOTAS EQUIPAMENTO 2","t":"t","r":[1225.0,95.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 2"},{"k":"NOTAS EQUIPAMENTO 3","t":"t","r":[1225.0,125.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 3"},{"k":"NOTAS EQUIPAMENTO 4","t":"t","r":[1225.0,155.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 4"},{"k":"NOTAS EQUIPAMENTO 5","t":"t","r":[1225.0,185.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 5"},{"k":"NOTAS EQUIPAMENTO 6","t":"t","r":[1225.0,215.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 6"},{"k":"NOTAS EQUIPAMENTO 7","t":"t","r":[1225.0,245.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 7"},{"k":"NOTAS EQUIPAMENTO 8","t":"t","r":[1225.0,275.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 8"},{"k":"NOTAS EQUIPAMENTO 9","t":"t","r":[1225.0,305.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 9"},{"k":"NOTAS EQUIPAMENTO 10","t":"t","r":[1225.0,335.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 10"},{"k":"NOTAS EQUIPAMENTO 11","t":"t","r":[1225.0,365.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 11"},{"k":"NOTAS EQUIPAMENTO 12","t":"t","r":[1225.0,395.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 12"},{"k":"NOTAS EQUIPAMENTO 13","t":"t","r":[1225.0,425.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 13"},{"k":"NOTAS EQUIPAMENTO 14","t":"t","r":[1225.0,455.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 14"},{"k":"NOTAS EQUIPAMENTO 15","t":"t","r":[1225.0,485.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 15"},{"k":"NOTAS EQUIPAMENTO 16","t":"t","r":[1225.0,515.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 16"},{"k":"MUNIÇÃO","t":"t","r":[1225.0,635.0,660.0,25.0],"c":0,"f":16,"lab":"MUNIÇÃO"},{"k":"DINHEIRO","t":"t","r":[1225.0,665.0,660.0,25.0],"c":0,"f":16,"lab":"DINHEIRO"},{"k":"MODA/ESTILO","t":"a","r":[970.0,725.0,915.0,70.0],"c":0,"f":15,"lab":"MODA/ESTILO"},{"k":"HABITAÇÃO","t":"t","r":[970.0,830.0,405.0,25.0],"c":0,"f":16,"lab":"HABITAÇÃO"},{"k":"ALUGUEL","t":"t","r":[1380.0,830.0,195.0,25.0],"c":0,"f":16,"lab":"ALUGUEL"},{"k":"ESTILO DE VIDA","t":"t","r":[1580.0,830.0,305.0,25.0],"c":0,"f":16,"lab":"ESTILO DE VIDA"},{"k":"FLUXO DE VIDA","t":"a","r":[970.0,890.0,915.0,155.0],"c":0,"f":17,"lab":"FLUXO DE VIDA"},{"k":"AMORES TRÁGICOS 3","t":"a","r":[540.0,765.0,410.0,60.0],"c":0,"f":15,"lab":"AMORES TRÁGICOS 3"},{"k":"EQUIPAMENTO 17","t":"t","r":[970.0,545.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 17"},{"k":"NOTAS EQUIPAMENTO 17","t":"t","r":[1225.0,545.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 17"},{"k":"EQUIPAMENTO 18","t":"t","r":[970.0,575.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 18"},{"k":"NOTAS EQUIPAMENTO 18","t":"t","r":[1225.0,575.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 18"},{"k":"EQUIPAMENTO 19","t":"t","r":[970.0,605.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 19"},{"k":"NOTAS EQUIPAMENTO 19","t":"t","r":[1225.0,605.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 19"}],"2":[{"k":"CAIXA DE SELEÇÃO CIBERÁUDIO","t":"c","r":[200.0,270.0,40.0,30.0],"lab":"Ciberáudio","f":18},{"k":"CAIXA DE SELEÇÃO CIBERÓPTICO ESQUERDO","t":"c","r":[200.0,425.0,40.0,30.0],"lab":"Ciberóptico Esquerdo","f":18},{"k":"CAIXA DE SELEÇÃO CIBERBRAÇO ESQUERDO","t":"c","r":[200.0,580.0,40.0,30.0],"lab":"Ciberbraço Esquerdo","f":18},{"k":"CAIXA DE SELEÇÃO CIBERPERNA ESQUERDA","t":"c","r":[200.0,770.0,40.0,30.0],"lab":"Ciberperna Esquerda","f":18},{"k":"CAIXA DE SELEÇÃO CIBERPERNA DIREITA","t":"c","r":[1020.0,770.0,40.0,30.0],"lab":"Ciberperna Direita","f":18},{"k":"CAIXA DE SELEÇÃO CIBERBRAÇO DIREITO","t":"c","r":[1020.0,580.0,40.0,30.0],"lab":"Ciberbraço Direito","f":18},{"k":"CAIXA DE SELEÇÃO CIBERÓPTICO DIREITO","t":"c","r":[1020.0,425.0,40.0,30.0],"lab":"Ciberóptico Direito","f":18},{"k":"CAIXA DE SELEÇÃO EQUIPAMENTO NEURAL","t":"c","r":[1020.0,200.0,40.0,30.0],"lab":"Equipamento Neural","f":18},{"k":"CIBERÁUDIO 1","t":"t","r":[35.0,305.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERÁUDIO 1"},{"k":"DADOS CIBERÁUDIO 1","t":"t","r":[245.0,305.0,295.0,30.0],"c":0,"pdf":"DADOS 1","f":18,"lab":"DADOS CIBERÁUDIO 1"},{"k":"CIBERÁUDIO 2","t":"t","r":[35.0,340.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERÁUDIO 2"},{"k":"DADOS CIBERÁUDIO 2","t":"t","r":[245.0,340.0,295.0,30.0],"c":0,"pdf":"DADOS 2","f":18,"lab":"DADOS CIBERÁUDIO 2"},{"k":"CIBERÁUDIO 3","t":"t","r":[35.0,375.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERÁUDIO 3"},{"k":"DADOS CIBERÁUDIO 3","t":"t","r":[245.0,375.0,295.0,30.0],"c":0,"pdf":"DADOS 3","f":18,"lab":"DADOS CIBERÁUDIO 3"},{"k":"CIBERÓPTICO ESQUERDO 1","t":"t","r":[35.0,460.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERÓPTICO ESQUERDO 1"},{"k":"DADOS CIBERÓPTICO ESQUERDO 1","t":"t","r":[245.0,460.0,295.0,30.0],"c":0,"pdf":"DADOS 4","f":18,"lab":"DADOS CIBERÓPTICO ESQUERDO 1"},{"k":"CIBERÓPTICO ESQUERDO 2","t":"t","r":[35.0,495.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERÓPTICO ESQUERDO 2"},{"k":"DADOS CIBERÓPTICO ESQUERDO 2","t":"t","r":[245.0,495.0,295.0,30.0],"c":0,"pdf":"DADOS 5","f":18,"lab":"DADOS CIBERÓPTICO ESQUERDO 2"},{"k":"CIBERÓPTICO ESQUERDO 3","t":"t","r":[35.0,530.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERÓPTICO ESQUERDO 3"},{"k":"DADOS CIBERÓPTICO ESQUERDO 3","t":"t","r":[245.0,530.0,295.0,30.0],"c":0,"pdf":"DADOS 6","f":18,"lab":"DADOS CIBERÓPTICO ESQUERDO 3"},{"k":"CIBERBRAÇO ESQUERDO 1","t":"t","r":[35.0,615.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERBRAÇO ESQUERDO 1"},{"k":"DADOS CIBERBRAÇO ESQUERDO 1","t":"t","r":[245.0,615.0,295.0,30.0],"c":0,"pdf":"DADOS 7","f":18,"lab":"DADOS CIBERBRAÇO ESQUERDO 1"},{"k":"CIBERBRAÇO ESQUERDO 2","t":"t","r":[35.0,650.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERBRAÇO ESQUERDO 2"},{"k":"DADOS CIBERBRAÇO ESQUERDO 2","t":"t","r":[245.0,650.0,295.0,30.0],"c":0,"pdf":"DADOS 8","f":18,"lab":"DADOS CIBERBRAÇO ESQUERDO 2"},{"k":"CIBERBRAÇO ESQUERDO 3","t":"t","r":[35.0,685.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERBRAÇO ESQUERDO 3"},{"k":"DADOS CIBERBRAÇO ESQUERDO 3","t":"t","r":[245.0,685.0,295.0,30.0],"c":0,"pdf":"DADOS 9","f":18,"lab":"DADOS CIBERBRAÇO ESQUERDO 3"},{"k":"CIBERBRAÇO ESQUERDO 4","t":"t","r":[35.0,720.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERBRAÇO ESQUERDO 4"},{"k":"DADOS CIBERBRAÇO ESQUERDO 4","t":"t","r":[245.0,720.0,295.0,30.0],"c":0,"pdf":"DADOS 10","f":18,"lab":"DADOS CIBERBRAÇO ESQUERDO 4"},{"k":"CIBERPERNA ESQUERDA 1","t":"t","r":[35.0,805.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERPERNA ESQUERDA 1"},{"k":"DADOS CIBERPERNA ESQUERDA 1","t":"t","r":[245.0,805.0,295.0,30.0],"c":0,"pdf":"DADOS 11","f":18,"lab":"DADOS CIBERPERNA ESQUERDA 1"},{"k":"CIBERPERNA ESQUERDA 2","t":"t","r":[35.0,840.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERPERNA ESQUERDA 2"},{"k":"DADOS CIBERPERNA ESQUERDA 2","t":"t","r":[245.0,840.0,295.0,30.0],"c":0,"pdf":"DADOS 12","f":18,"lab":"DADOS CIBERPERNA ESQUERDA 2"},{"k":"CIBERPERNA ESQUERDA 3","t":"t","r":[35.0,875.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERPERNA ESQUERDA 3"},{"k":"DADOS CIBERPERNA ESQUERDA 3","t":"t","r":[245.0,875.0,295.0,30.0],"c":0,"pdf":"DADOS 13","f":18,"lab":"DADOS CIBERPERNA ESQUERDA 3"},{"k":"EQUIPAMENTO NEURAL 1","t":"t","r":[855.0,235.0,205.0,30.0],"c":0,"f":18,"lab":"EQUIPAMENTO NEURAL 1"},{"k":"DADOS EQUIPAMENTO NEURAL 1","t":"t","r":[1065.0,235.0,295.0,30.0],"c":0,"pdf":"DADOS 14","f":18,"lab":"DADOS EQUIPAMENTO NEURAL 1"},{"k":"EQUIPAMENTO NEURAL 2","t":"t","r":[855.0,270.0,205.0,30.0],"c":0,"f":18,"lab":"EQUIPAMENTO NEURAL 2"},{"k":"DADOS EQUIPAMENTO NEURAL 2","t":"t","r":[1065.0,270.0,295.0,30.0],"c":0,"pdf":"DADOS 15","f":18,"lab":"DADOS EQUIPAMENTO NEURAL 2"},{"k":"EQUIPAMENTO NEURAL 3","t":"t","r":[855.0,305.0,205.0,30.0],"c":0,"f":18,"lab":"EQUIPAMENTO NEURAL 3"},{"k":"DADOS EQUIPAMENTO NEURAL 3","t":"t","r":[1065.0,305.0,295.0,30.0],"c":0,"pdf":"DADOS 16","f":18,"lab":"DADOS EQUIPAMENTO NEURAL 3"},{"k":"EQUIPAMENTO NEURAL 4","t":"t","r":[855.0,340.0,205.0,30.0],"c":0,"f":18,"lab":"EQUIPAMENTO NEURAL 4"},{"k":"DADOS EQUIPAMENTO NEURAL 4","t":"t","r":[1065.0,340.0,295.0,30.0],"c":0,"pdf":"DADOS 17","f":18,"lab":"DADOS EQUIPAMENTO NEURAL 4"},{"k":"EQUIPAMENTO NEURAL 5","t":"t","r":[855.0,375.0,205.0,30.0],"c":0,"f":18,"lab":"EQUIPAMENTO NEURAL 5"},{"k":"DADOS EQUIPAMENTO NEURAL 5","t":"t","r":[1065.0,375.0,295.0,30.0],"c":0,"pdf":"DADOS 18","f":18,"lab":"DADOS EQUIPAMENTO NEURAL 5"},{"k":"CIBERÓPTICO DIREITO 1","t":"t","r":[855.0,460.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERÓPTICO DIREITO 1"},{"k":"DADOS CIBERÓPTICO DIREITO 1","t":"t","r":[1065.0,460.0,295.0,30.0],"c":0,"pdf":"DADOS 19","f":18,"lab":"DADOS CIBERÓPTICO DIREITO 1"},{"k":"CIBERÓPTICO DIREITO 2","t":"t","r":[855.0,495.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERÓPTICO DIREITO 2"},{"k":"DADOS CIBERÓPTICO DIREITO 2","t":"t","r":[1065.0,495.0,295.0,30.0],"c":0,"pdf":"DADOS 20","f":18,"lab":"DADOS CIBERÓPTICO DIREITO 2"},{"k":"CIBERÓPTICO DIREITO 3","t":"t","r":[855.0,530.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERÓPTICO DIREITO 3"},{"k":"DADOS CIBERÓPTICO DIREITO 3","t":"t","r":[1065.0,530.0,295.0,30.0],"c":0,"pdf":"DADOS 21","f":18,"lab":"DADOS CIBERÓPTICO DIREITO 3"},{"k":"CIBERBRAÇO DIREITO 1","t":"t","r":[855.0,615.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERBRAÇO DIREITO 1"},{"k":"DADOS CIBERBRAÇO DIREITO 1","t":"t","r":[1065.0,615.0,295.0,30.0],"c":0,"pdf":"DADOS 22","f":18,"lab":"DADOS CIBERBRAÇO DIREITO 1"},{"k":"CIBERBRAÇO DIREITO 2","t":"t","r":[855.0,650.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERBRAÇO DIREITO 2"},{"k":"DADOS CIBERBRAÇO DIREITO 2","t":"t","r":[1065.0,650.0,295.0,30.0],"c":0,"pdf":"DADOS 23","f":18,"lab":"DADOS CIBERBRAÇO DIREITO 2"},{"k":"CIBERBRAÇO DIREITO 3","t":"t","r":[855.0,685.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERBRAÇO DIREITO 3"},{"k":"DADOS CIBERBRAÇO DIREITO 3","t":"t","r":[1065.0,685.0,295.0,30.0],"c":0,"pdf":"DADOS 24","f":18,"lab":"DADOS CIBERBRAÇO DIREITO 3"},{"k":"CIBERBRAÇO DIREITO 4","t":"t","r":[855.0,720.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERBRAÇO DIREITO 4"},{"k":"DADOS CIBERBRAÇO DIREITO 4","t":"t","r":[1065.0,720.0,295.0,30.0],"c":0,"pdf":"DADOS 25","f":18,"lab":"DADOS CIBERBRAÇO DIREITO 4"},{"k":"CIBERPERNA DIREITA 1","t":"t","r":[855.0,805.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERPERNA DIREITA 1"},{"k":"DADOS CIBERPERNA DIREITA 1","t":"t","r":[1065.0,805.0,295.0,30.0],"c":0,"pdf":"DADOS 26","f":18,"lab":"DADOS CIBERPERNA DIREITA 1"},{"k":"CIBERPERNA DIREITA 2","t":"t","r":[855.0,840.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERPERNA DIREITA 2"},{"k":"DADOS CIBERPERNA DIREITA 2","t":"t","r":[1065.0,840.0,295.0,30.0],"c":0,"pdf":"DADOS 27","f":18,"lab":"DADOS CIBERPERNA DIREITA 2"},{"k":"CIBERPERNA DIREITA 3","t":"t","r":[855.0,875.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERPERNA DIREITA 3"},{"k":"DADOS CIBERPERNA DIREITA 3","t":"t","r":[1065.0,875.0,295.0,30.0],"c":0,"pdf":"DADOS 28","f":18,"lab":"DADOS CIBERPERNA DIREITA 3"},{"k":"CYBERWARE INTERNO 1","t":"t","r":[1380.0,70.0,205.0,25.0],"c":0,"f":16,"lab":"CYBERWARE INTERNO 1"},{"k":"DADOS CYBERWARE INTERNO 1","t":"t","r":[1590.0,70.0,295.0,25.0],"c":0,"pdf":"DADOS 29","f":16,"lab":"DADOS CYBERWARE INTERNO 1"},{"k":"CYBERWARE INTERNO 2","t":"t","r":[1380.0,100.0,205.0,25.0],"c":0,"f":16,"lab":"CYBERWARE INTERNO 2"},{"k":"DADOS CYBERWARE INTERNO 2","t":"t","r":[1590.0,100.0,295.0,25.0],"c":0,"pdf":"DADOS 30","f":16,"lab":"DADOS CYBERWARE INTERNO 2"},{"k":"CYBERWARE INTERNO 3","t":"t","r":[1380.0,130.0,205.0,25.0],"c":0,"f":16,"lab":"CYBERWARE INTERNO 3"},{"k":"DADOS CYBERWARE INTERNO 3","t":"t","r":[1590.0,130.0,295.0,25.0],"c":0,"pdf":"DADOS 31","f":16,"lab":"DADOS CYBERWARE INTERNO 3"},{"k":"CYBERWARE INTERNO 4","t":"t","r":[1380.0,160.0,205.0,25.0],"c":0,"f":16,"lab":"CYBERWARE INTERNO 4"},{"k":"DADOS CYBERWARE INTERNO 4","t":"t","r":[1590.0,160.0,295.0,25.0],"c":0,"pdf":"DADOS 32","f":16,"lab":"DADOS CYBERWARE INTERNO 4"},{"k":"CYBERWARE INTERNO 5","t":"t","r":[1380.0,190.0,205.0,25.0],"c":0,"f":16,"lab":"CYBERWARE INTERNO 5"},{"k":"DADOS CYBERWARE INTERNO 5","t":"t","r":[1590.0,190.0,295.0,25.0],"c":0,"pdf":"DADOS 33","f":16,"lab":"DADOS CYBERWARE INTERNO 5"},{"k":"CYBERWARE INTERNO 6","t":"t","r":[1380.0,220.0,205.0,25.0],"c":0,"f":16,"lab":"CYBERWARE INTERNO 6"},{"k":"DADOS CYBERWARE INTERNO 6","t":"t","r":[1590.0,220.0,295.0,25.0],"c":0,"pdf":"DADOS 34","f":16,"lab":"DADOS CYBERWARE INTERNO 6"},{"k":"CYBERWARE INTERNO 7","t":"t","r":[1380.0,250.0,205.0,25.0],"c":0,"f":16,"lab":"CYBERWARE INTERNO 7"},{"k":"DADOS CYBERWARE INTERNO 7","t":"t","r":[1590.0,250.0,295.0,25.0],"c":0,"pdf":"DADOS 35","f":16,"lab":"DADOS CYBERWARE INTERNO 7"},{"k":"CYBERWARE EXTERNO 1","t":"t","r":[1380.0,325.0,205.0,25.0],"c":0,"f":16,"lab":"CYBERWARE EXTERNO 1"},{"k":"DADOS CYBERWARE EXTERNO 1","t":"t","r":[1590.0,325.0,295.0,25.0],"c":0,"pdf":"DADOS 36","f":16,"lab":"DADOS CYBERWARE EXTERNO 1"},{"k":"CYBERWARE EXTERNO 2","t":"t","r":[1380.0,355.0,205.0,25.0],"c":0,"f":16,"lab":"CYBERWARE EXTERNO 2"},{"k":"DADOS CYBERWARE EXTERNO 2","t":"t","r":[1590.0,355.0,295.0,25.0],"c":0,"pdf":"DADOS 37","f":16,"lab":"DADOS CYBERWARE EXTERNO 2"},{"k":"CYBERWARE EXTERNO 3","t":"t","r":[1380.0,385.0,205.0,25.0],"c":0,"f":16,"lab":"CYBERWARE EXTERNO 3"},{"k":"DADOS CYBERWARE EXTERNO 3","t":"t","r":[1590.0,385.0,295.0,25.0],"c":0,"pdf":"DADOS 38","f":16,"lab":"DADOS CYBERWARE EXTERNO 3"},{"k":"CYBERWARE EXTERNO 4","t":"t","r":[1380.0,415.0,205.0,25.0],"c":0,"f":16,"lab":"CYBERWARE EXTERNO 4"},{"k":"DADOS CYBERWARE EXTERNO 4","t":"t","r":[1590.0,415.0,295.0,25.0],"c":0,"pdf":"DADOS 39","f":16,"lab":"DADOS CYBERWARE EXTERNO 4"},{"k":"CYBERWARE EXTERNO 5","t":"t","r":[1380.0,445.0,205.0,25.0],"c":0,"f":16,"lab":"CYBERWARE EXTERNO 5"},{"k":"DADOS CYBERWARE EXTERNO 5","t":"t","r":[1590.0,445.0,295.0,25.0],"c":0,"pdf":"DADOS 40","f":16,"lab":"DADOS CYBERWARE EXTERNO 5"},{"k":"CYBERWARE EXTERNO 6","t":"t","r":[1380.0,475.0,205.0,25.0],"c":0,"f":16,"lab":"CYBERWARE EXTERNO 6"},{"k":"DADOS CYBERWARE EXTERNO 6","t":"t","r":[1590.0,475.0,295.0,25.0],"c":0,"pdf":"DADOS 41","f":16,"lab":"DADOS CYBERWARE EXTERNO 6"},{"k":"CYBERWARE EXTERNO 7","t":"t","r":[1380.0,505.0,205.0,25.0],"c":0,"f":16,"lab":"CYBERWARE EXTERNO 7"},{"k":"DADOS CYBERWARE EXTERNO 7","t":"t","r":[1590.0,505.0,295.0,25.0],"c":0,"pdf":"DADOS 42","f":16,"lab":"DADOS CYBERWARE EXTERNO 7"},{"k":"CIBERMODA 1","t":"t","r":[1380.0,580.0,205.0,25.0],"c":0,"f":16,"lab":"CIBERMODA 1"},{"k":"DADOS CIBERMODA 1","t":"t","r":[1590.0,580.0,295.0,25.0],"c":0,"pdf":"DADOS 43","f":16,"lab":"DADOS CIBERMODA 1"},{"k":"CIBERMODA 2","t":"t","r":[1380.0,610.0,205.0,25.0],"c":0,"f":16,"lab":"CIBERMODA 2"},{"k":"DADOS CIBERMODA 2","t":"t","r":[1590.0,610.0,295.0,25.0],"c":0,"pdf":"DADOS 44","f":16,"lab":"DADOS CIBERMODA 2"},{"k":"CIBERMODA 3","t":"t","r":[1380.0,640.0,205.0,25.0],"c":0,"f":16,"lab":"CIBERMODA 3"},{"k":"DADOS CIBERMODA 3","t":"t","r":[1590.0,640.0,295.0,25.0],"c":0,"pdf":"DADOS 45","f":16,"lab":"DADOS CIBERMODA 3"},{"k":"CIBERMODA 4","t":"t","r":[1380.0,670.0,205.0,25.0],"c":0,"f":16,"lab":"CIBERMODA 4"},{"k":"DADOS CIBERMODA 4","t":"t","r":[1590.0,670.0,295.0,25.0],"c":0,"pdf":"DADOS 46","f":16,"lab":"DADOS CIBERMODA 4"},{"k":"CIBERMODA 5","t":"t","r":[1380.0,700.0,205.0,25.0],"c":0,"f":16,"lab":"CIBERMODA 5"},{"k":"DADOS CIBERMODA 5","t":"t","r":[1590.0,700.0,295.0,25.0],"c":0,"pdf":"DADOS 47","f":16,"lab":"DADOS CIBERMODA 5"},{"k":"CIBERMODA 6","t":"t","r":[1380.0,730.0,205.0,25.0],"c":0,"f":16,"lab":"CIBERMODA 6"},{"k":"DADOS CIBERMODA 6","t":"t","r":[1590.0,730.0,295.0,25.0],"c":0,"pdf":"DADOS 48","f":16,"lab":"DADOS CIBERMODA 6"},{"k":"CIBERMODA 7","t":"t","r":[1380.0,760.0,205.0,25.0],"c":0,"f":16,"lab":"CIBERMODA 7"},{"k":"DADOS CIBERMODA 7","t":"t","r":[1590.0,760.0,295.0,25.0],"c":0,"pdf":"DADOS 49","f":16,"lab":"DADOS CIBERMODA 7"},{"k":"BORGWARE 1","t":"t","r":[1380.0,835.0,205.0,25.0],"c":0,"f":16,"lab":"BORGWARE 1"},{"k":"DADOS BORGWARE 1","t":"t","r":[1590.0,835.0,295.0,25.0],"c":0,"pdf":"DADOS 50","f":16,"lab":"DADOS BORGWARE 1"},{"k":"BORGWARE 2","t":"t","r":[1380.0,865.0,205.0,25.0],"c":0,"f":16,"lab":"BORGWARE 2"},{"k":"DADOS BORGWARE 2","t":"t","r":[1590.0,865.0,295.0,25.0],"c":0,"pdf":"DADOS 51","f":16,"lab":"DADOS BORGWARE 2"},{"k":"BORGWARE 3","t":"t","r":[1380.0,895.0,205.0,25.0],"c":0,"f":16,"lab":"BORGWARE 3"},{"k":"DADOS BORGWARE 3","t":"t","r":[1590.0,895.0,295.0,25.0],"c":0,"pdf":"DADOS 52","f":16,"lab":"DADOS BORGWARE 3"},{"k":"BORGWARE 4","t":"t","r":[1380.0,925.0,205.0,25.0],"c":0,"f":16,"lab":"BORGWARE 4"},{"k":"DADOS BORGWARE 4","t":"t","r":[1590.0,925.0,295.0,25.0],"c":0,"pdf":"DADOS 53","f":16,"lab":"DADOS BORGWARE 4"},{"k":"BORGWARE 5","t":"t","r":[1380.0,955.0,205.0,25.0],"c":0,"f":16,"lab":"BORGWARE 5"},{"k":"DADOS BORGWARE 5","t":"t","r":[1590.0,955.0,295.0,25.0],"c":0,"pdf":"DADOS 54","f":16,"lab":"DADOS BORGWARE 5"},{"k":"BORGWARE 6","t":"t","r":[1380.0,985.0,205.0,25.0],"c":0,"f":16,"lab":"BORGWARE 6"},{"k":"DADOS BORGWARE 6","t":"t","r":[1590.0,985.0,295.0,25.0],"c":0,"pdf":"DADOS 55","f":16,"lab":"DADOS BORGWARE 6"},{"k":"BORGWARE 7","t":"t","r":[1380.0,1015.0,205.0,25.0],"c":0,"f":16,"lab":"BORGWARE 7"},{"k":"DADOS BORGWARE 7","t":"t","r":[1590.0,1015.0,295.0,25.0],"c":0,"pdf":"DADOS 56","f":16,"lab":"DADOS BORGWARE 7"}]};

/* Armadura de cabeça ou de corpo: vale a marca da pessoa ("LOCAL ARMADURA n": 'cabeca' ou 'corpo', o crânio ao
   lado do PB); sem marca, o palpite pelo nome. Todo lugar que precisa saber (Dano, ficha rápida, Combate) pergunta aqui. */
const NOME_DE_CABECA = /cabe|capacete|elmo|head|helm/i;
function localDaArmadura(dados, n) {
  const d = dados || {}, marca = d[`LOCAL ARMADURA ${n}`], marcada = marca === 'cabeca' || marca === 'corpo';
  return { marcada, cabeca: marcada ? marca === 'cabeca' : NOME_DE_CABECA.test(String(d[`ARMADURA ${n}`] || '')) };
}
// o crânio que o artista fez pras reações do chat (src/icones/reacao-caveira.svg), com os traços mais grossos e sem as
// linhas de falha, que embolavam neste tamanho. As cores e o aceso/apagado são do ficha.css
const ICONE_CABECA = `<svg viewBox="172 14 652 962" aria-hidden="true"><path class="osso" d="M335 705 C330 692 319 662 311 646 C308 638 302 624 298 618 C294 610 286 599 280 593 C275 588 262 577 256 573 C249 568 229 556 227 554 C220 550 210 539 206 533 C204 531 201 525 200 522 C199 518 198 512 198 508 C197 502 199 487 200 479 C202 462 204 428 205 413 C205 396 206 359 207 346 C207 338 209 323 210 315 C211 307 214 291 216 282 C218 274 223 259 226 252 C232 238 246 208 252 197 C260 184 279 157 288 145 C293 139 303 127 308 122 C311 119 326 106 332 100 C338 95 351 86 358 81 C364 77 378 69 385 65 C392 62 406 56 414 53 C421 51 436 46 444 44 C453 42 467 40 475 39 C483 38 498 38 506 38 C514 38 529 40 537 41 C545 42 560 46 568 48 C575 50 590 55 597 58 C604 61 618 68 625 72 C631 76 645 84 651 89 C660 95 669 103 675 109 C681 114 692 125 697 131 C708 144 729 169 736 181 C740 187 748 199 752 205 C757 215 763 225 766 232 C769 240 774 256 776 265 C777 270 780 288 781 295 C782 310 784 338 784 362 C785 379 786 409 787 423 C788 433 791 452 792 460 C793 470 797 484 797 490 C797 493 797 500 796 503 C796 507 794 513 792 517 C790 522 782 535 777 541 C772 547 761 556 751 564 C745 570 732 581 726 586 C721 591 708 604 703 610 C697 617 690 628 686 635 C682 641 675 658 673 663 C671 670 664 695 664 697"/><path class="osso" d="M773 548 C766 557 764 560 763 565 C762 571 763 588 764 596 C765 604 769 623 770 629 C771 638 770 653 769 660 C768 664 765 672 764 675 C760 682 756 688 745 700 C740 706 731 718 726 725 C721 733 713 746 710 754 C709 756 693 792 684 809 C680 817 673 827 668 832 C665 836 654 846 647 852 C641 857 630 868 623 876 C618 883 610 894 605 902 C603 905 591 924 586 929 C584 932 579 937 576 939 C573 942 566 945 563 947 C560 948 553 951 549 951 C543 952 501 953 486 953 C478 953 458 952 454 951 C450 951 443 949 439 948 C436 947 429 944 427 942 C424 940 418 935 416 932 C414 930 409 924 407 920 C406 918 396 899 392 892 C389 888 378 873 372 867 C367 862 353 850 349 845 C344 841 335 830 331 823 C329 818 325 804 322 795 C319 789 313 776 310 769 C304 757 298 746 293 739 C288 732 277 721 271 716 C266 711 253 701 246 697 C243 695 237 689 235 686 C233 684 229 677 227 674 C225 670 223 663 222 659 C221 652 220 636 221 627 C221 622 225 600 226 592 C227 583 227 569 227 565 C226 563 224 559 222 557 C222 557 216 552 215 551"/><path stroke-width="20" d="M414 332 C415 326 416 309 418 303 C419 295 425 280 428 274 C430 271 434 265 436 263 C440 260 446 255 450 254 C454 252 461 251 464 251 C466 252 474 256 476 256 C477 256 479 254 479 253 C481 250 488 207 491 192 C492 186 495 177 496 173 C497 170 499 166 500 165 C501 165 503 170 503 175 C512 236 515 250 516 252 C517 253 518 255 519 255 C520 255 523 255 524 254 C529 251 535 249 539 249 C542 249 550 251 553 254 C557 256 562 261 564 263 C568 269 576 282 578 290 C581 298 585 321 585 322 M585 345 C585 351 583 367 582 374 C580 382 575 397 571 403 C569 406 565 412 563 413 C561 415 558 418 556 418 C553 420 545 421 541 421 C537 420 528 417 526 417 C525 417 523 418 522 419 C521 421 519 425 518 429 C515 441 502 541 501 544 C500 544 500 544 499 544 C498 541 494 522 493 513 C489 481 483 439 482 430 C481 425 480 421 479 419 C478 419 477 418 475 418 C474 418 466 424 462 425 C459 426 452 426 449 425 C446 423 441 419 438 416 C434 411 425 398 423 390 C419 381 415 357 414 355 M730 365 C728 365 724 361 720 356 C718 353 711 348 708 346 C704 345 697 343 692 343 C683 342 670 345 668 345 C667 345 664 345 662 344 C661 344 659 342 658 341 C656 337 652 317 651 312 C651 308 652 300 653 296 C653 292 656 285 658 282 C659 278 664 272 666 269 C668 266 674 261 677 259 C680 257 687 254 690 253 C693 252 700 250 704 250 C708 250 715 251 718 252 C722 253 728 255 731 257 C735 259 740 264 743 267 C745 269 750 276 752 279 C754 282 757 289 758 293 C759 297 760 305 760 309 C760 312 759 320 758 324 C758 328 755 335 753 339 C752 341 737 362 735 364 C734 365 731 366 730 365 Z M727 363 C732 372 737 381 738 388 C739 392 739 400 739 404 C739 408 738 416 737 420 C736 424 733 430 731 434 C729 437 724 444 722 446 C720 448 713 453 710 455 C707 457 701 459 697 460 C693 461 686 462 683 462 C680 462 672 460 669 459 C665 458 659 455 656 453 C653 450 647 445 645 443 C643 440 639 433 637 430 C635 426 633 419 632 415 C631 411 630 403 631 399 C631 396 632 388 633 384 C634 380 637 374 639 370 C641 366 646 360 648 358 C650 355 657 350 660 349 C663 347 669 344 673 343 C676 342 684 342 687 342 C690 342 698 343 701 344 C704 345 711 349 714 352 C722 358 725 361 727 363 M551 165 C549 166 546 168 544 168 C543 169 533 168 529 167 C525 167 518 165 515 163 C512 162 506 157 503 154 C500 151 495 145 494 141 C492 137 490 131 489 127 C488 124 487 117 488 114 C488 111 489 104 490 101 C491 97 493 91 496 87 C498 84 503 78 505 75 C508 73 515 68 518 67 C521 66 529 64 533 64 C536 64 544 65 547 66 C551 67 557 70 561 73 C564 75 569 80 572 84 C574 87 578 94 579 98 C581 104 582 116 582 118 C581 120 580 122 579 124 C575 126 568 131 567 132 C565 135 560 142 559 146 C558 149 555 159 553 162 C552 163 552 164 551 165 Z M658 193 C657 196 656 202 654 206 C653 208 649 216 646 219 C644 222 638 227 635 229 C631 231 625 234 621 235 C617 236 610 236 606 235 C602 235 595 233 592 231 C589 230 582 225 580 222 C577 219 573 213 570 208 C566 200 566 194 565 193 M553 181 C553 175 552 171 553 167 C553 163 555 157 556 153 C557 150 560 143 563 139 C565 136 570 131 573 129 C576 126 583 123 587 122 C590 121 598 120 601 120 C605 120 612 122 616 123 C619 124 626 128 629 131 C632 134 636 139 639 143 C641 146 644 153 645 157 C645 161 646 167 647 171 C647 175 646 180 646 181 M349 361 C349 369 351 389 350 391 C350 393 349 395 347 396 C345 398 339 399 333 400 C329 400 321 403 317 404 C314 406 309 411 305 414 C300 419 290 432 286 439 C284 442 280 447 278 448 C277 449 274 450 272 450 C270 450 263 447 259 445 C255 443 249 439 246 437 C244 434 239 429 238 426 C236 423 233 416 232 413 C231 410 229 402 229 399 C228 395 228 387 229 383 C230 379 233 367 233 366 M249 349 C250 345 250 344 253 339 C256 333 260 328 262 324 C265 321 270 315 273 313 C276 310 282 306 285 304 C288 303 295 300 299 299 C302 298 309 297 313 297 C317 297 324 298 328 299 C332 300 339 303 342 305 C345 307 350 313 353 316 C355 319 358 325 360 328 C364 337 364 343 364 345 M390 486 C388 493 378 507 373 512 C370 515 365 520 362 522 C358 524 353 527 349 529 C345 530 339 532 335 533 C332 533 324 533 320 533 C316 532 309 530 305 529 C302 527 296 522 293 520 C290 517 286 512 284 509 C282 506 279 499 278 496 C277 494 276 486 275 482 C275 478 275 471 275 467 C276 459 281 444 284 437 C286 434 291 427 293 424 C297 419 310 408 316 405 C319 403 326 400 329 399 C333 398 340 397 343 397 C347 397 355 398 359 399 C363 400 369 404 373 406 C376 408 381 413 383 416 C386 419 389 424 391 427 C392 431 394 437 395 441 C396 444 396 452 396 456 C396 463 393 479 390 486 Z M392 212 C391 215 392 222 392 227 C393 231 392 238 392 241 C391 245 389 251 387 256 C384 260 373 274 368 278 C365 280 359 284 355 285 C351 286 344 288 339 288 C336 289 327 289 323 288 C319 288 312 287 308 285 C304 284 298 280 295 278 C292 276 288 271 285 268 C283 265 280 258 279 254 C278 250 277 243 277 239 C277 232 280 216 282 210 C284 207 287 200 290 197 C292 194 297 189 299 187 C302 185 309 181 312 179 C316 178 323 176 327 176 C333 175 338 174 340 172 C341 171 343 168 343 166 C343 165 342 156 342 150 C342 144 342 139 343 135 C343 131 346 125 348 122 C349 118 354 113 356 110 C359 107 365 104 368 102 C372 101 379 98 383 97 C387 96 395 96 398 96 C402 96 409 98 413 99 C416 100 423 104 426 106 C429 108 435 114 437 117 C440 120 444 126 445 130 C448 136 452 153 453 160 C453 164 452 171 451 175 C449 178 445 184 442 187 C439 190 434 195 430 197 C425 201 409 207 403 208 C401 208 397 209 396 209 C395 210 393 211 392 212 Z"/><path stroke-width="14" d="M602 530 Q661 525 704 612 M748 554 Q714 478 635 467 M398 530 Q338 524 296 612 M686 581 Q498 531 313 585 M635 467 Q595 507 602 531 M397 528 Q394 512 383 506 M602 517 Q661 511 704 599 M395 524 Q331 518 289 605"/><path stroke-width="42" d="M755 591 Q706 628 673 721 M232 599 Q280 628 323 714 M239 580 Q286 615 324 702"/><path class="cheio" d="M500 578 C501 578 503 579 504 580 C507 583 526 618 526 619 C527 621 528 627 528 631 C528 632 526 652 525 658 C525 663 523 669 522 670 C521 670 519 670 518 669 C513 666 506 652 505 650 C504 649 501 648 500 648 C498 648 493 651 489 655 C480 665 475 670 474 670 C472 669 470 651 469 644 C469 642 467 633 467 631 C466 629 466 627 467 625 C470 618 487 591 491 585 C493 583 498 578 500 578 Z"/><path stroke-width="15" d="M661 719 Q665 750 650 774 M338 723 Q339 753 344 762 M660 717 Q647 694 626 729 M625 725 Q608 721 596 736 M591 738 Q577 732 564 748 M562 743 Q548 738 532 755 M530 753 Q511 744 500 759 M627 729 Q634 758 625 781 M592 735 Q604 759 596 789 M563 742 Q574 767 564 801 M531 753 Q542 775 535 812 M498 759 Q500 798 500 818 M627 779 Q610 793 596 790 M657 770 Q629 798 626 781 M596 790 Q577 814 565 801 M565 800 Q535 828 535 811 M535 812 Q519 823 500 819 M338 719 Q334 750 349 774 M339 717 Q353 693 373 729 M375 726 Q390 720 402 736 M407 738 Q421 732 433 748 M435 743 Q451 736 465 755 M466 753 Q485 744 496 759 M371 729 Q365 758 374 781 M405 735 Q394 759 402 789 M434 742 Q423 767 433 801 M466 753 Q455 775 462 812 M498 759 Q496 798 496 818 M372 779 Q388 792 402 790 M342 770 Q374 805 372 781 M402 790 Q420 815 433 801 M432 800 Q464 830 462 811 M461 812 Q479 822 496 819"/></svg>`;
const armadurasNaTela = []; // por linha: { n, nome, pb, marca (o campo escondido que guarda), bt }
function montarMarcasDeCabeca(layer) {
  for (let n = 1; n <= 4; n++) {
    const campo = (k) => layer.querySelector(`input[data-f="${k} ${n}"]`), nome = campo('ARMADURA'), pb = campo('PB');
    const marca = el('input'); marca.type = 'hidden'; marca.dataset.f = `LOCAL ARMADURA ${n}`;
    const bt = el('button', 'arm-cab', ICONE_CABECA); bt.type = 'button';
    bt.setAttribute('aria-label', `Armadura ${n} é de cabeça`);
    const cx = pb.closest('.fx').style;
    bt.style.cssText = `left:${cx.left};top:${parseFloat(cx.top) - 2.5}px`;
    const linha = { n, nome, pb, marca, bt };
    const marcar = (v) => { marca.value = v; marca.dispatchEvent(new Event('input', { bubbles: true })); }; // salva como um campo digitado
    bt.addEventListener('click', () => { marcar(armaduraDaTela(linha).cabeca ? 'corpo' : 'cabeca'); pintarMarcasDeCabeca(); });
    nome.addEventListener('input', () => { if (!nome.value.trim() && marca.value) marcar(''); }); // apagou o nome: a próxima começa do palpite
    layer.append(marca, bt);
    armadurasNaTela.push(linha);
  }
}
const armaduraDaTela = ({ n, nome, marca }) => localDaArmadura({ [`ARMADURA ${n}`]: nome.value, [`LOCAL ARMADURA ${n}`]: marca.value }, n);
function pintarMarcasDeCabeca() {
  for (const a of armadurasNaTela) {
    const { cabeca } = armaduraDaTela(a);
    a.bt.hidden = !a.nome.value.trim() && !a.pb.value.trim();
    a.bt.setAttribute('aria-pressed', String(cabeca));
    a.bt.title = cabeca ? 'De cabeça. Toque pra marcar como de corpo' : 'De corpo. Toque pra marcar como de cabeça';
    a.pb.closest('.fx').classList.toggle('com-cab', !a.bt.hidden);
  }
}

function buildPdfPages() {
  for (const [pi, list] of Object.entries(FIELDMAP)) {
    const layer = $(`#layer-${pi}`);
    for (const d of list) {
      const [x, y, w, h] = d.r;
      const pos = `left:${x}px;top:${y}px;width:${w}px;height:${h}px`;
      if (d.t === 'img') {
        const box = el('div', 'portrait');
        box.id = 'portrait'; box.style.cssText = pos;
        box.setAttribute('role', 'button'); box.tabIndex = 0;
        box.setAttribute('aria-label', 'Enviar imagem do personagem');
        box.append(el('span', 'ph', 'Clique para enviar a imagem do personagem'));
        const img = el('img'); img.id = 'portrait-img'; img.alt = 'Imagem do personagem';
        box.append(img); layer.append(box);
        continue;
      }
      if (d.t === 'atr' || d.t === 'base') {
        const s = el('span', `calc ${d.t}`);
        s.style.cssText = `${pos};font-size:${d.f}px`;
        if (d.t === 'atr') s.dataset.stat = d.s; else s.dataset.nvlf = d.nk;
        layer.append(s);
        continue;
      }
      const box = el('div', 'fx' + (d.c ? ' c' : '') + (d.t === 'c' ? ' chk' : ''));
      box.style.cssText = pos;
      box.dataset.label = d.lab || d.k;
      let inp;
      if (d.t === 'a') inp = el('textarea');
      else { inp = el('input'); inp.type = d.t === 'n' ? 'number' : d.t === 'c' ? 'checkbox' : 'text'; }
      inp.dataset.f = d.k;
      inp.setAttribute('aria-label', d.lab || d.k);
      if (d.pdf) inp.dataset.pdf = d.pdf;
      if (d.t !== 'c') inp.style.fontSize = `${d.f}px`;
      if (d.stat) { inp.dataset.stat = d.k; inp.min = 0; }
      if (d.nvl) { inp.dataset.nvl = ''; inp.dataset.atr = d.s; inp.min = 0; }
      box.append(inp);
      layer.append(box);
    }
  }
  montarMarcasDeCabeca(document.querySelector('[data-f="PB 1"]').closest('.pdflayer'));
}

/* ATR/BASE: o atributo de cada perícia e o total (nível + atributo) */
let baseCells = null;
function recalcCpr() {
  pintarMarcasDeCabeca();
  const stats = {};
  for (const s of document.querySelectorAll('input[data-stat]')) stats[s.dataset.stat] = parseInt(s.value, 10) || 0;
  // EMP: as perícias usam só o valor atual (o número grande), que cai com a Humanidade. As chaves salvas são
  // as de antes: "EMP TOTAL" guarda o atual (grande) e "EMP" guarda o máximo (o quadrado pequeno, "DE")
  const empAtual = document.querySelector('input[data-f="EMP TOTAL"]');
  if (empAtual) stats.EMP = parseInt(empAtual.value, 10) || 0;
  for (const c of document.querySelectorAll('.calc.atr')) c.textContent = stats[c.dataset.stat] || '';
  if (!baseCells) baseCells = Array.from(document.querySelectorAll('.calc.base'))
    .map(c => [c, document.querySelector(`input[data-f="${CSS.escape(c.dataset.nvlf)}"]`)]);
  for (const [c, n] of baseCells) {
    if (!n) continue;
    const total = (parseInt(n.value, 10) || 0) + (stats[n.dataset.atr] || 0);
    c.textContent = total || '';
  }
}

registrarFicha('cpr', {
  montar: buildPdfPages,
  recalcular: recalcCpr,
  gatilhoCalculo: 'input[data-stat], input[data-nvl], input[data-f="EMP TOTAL"], input[data-f^="ARMADURA "], input[data-f^="PB "]', // campos que mudam os valores calculados (e a marca de cabeça)
});
/* Criação rápida (scripts/criacao/): o que é do Cyberpunk RED. A ficha não faz sozinha as contas que dependem dos
   atributos; quando uma etapa do mestre mexe num deles, a criação refaz essas contas (a não ser que a própria etapa
   ponha o valor). Os campos COOL, FVO e TCO aparecem na ficha como CAR, VON e BODY.
   modelo: a criação do jeito do livro (os 3 jeitos, Papéis, Lifepath, atributos, perícias, modelo do Papel, compras,
   estilo de vida, com as páginas), a de todo mundo até cada um mudar (e a que vai pra mesa de quem é mestre). As
   roletas e as tabelas por Papel vêm vazias: nada do texto do livro vai no site. Cada uma diz onde está a tabela no
   livro (livro: { pag, tab, col }) e o guia lê do PDF da pessoa na hora; o mestre também pode preencher com "Ler a
   tabela". versao: subir quando o modelo mudar (quem está com o de antes, sem etapas próprias, passa pro novo:
   dados.js).
   porOpcao: como as tabelas "por Papel" do livro (perícias, armas, equipamento, cyberware) caem na ficha. */
(function () {
  const norm = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\(x\d\)/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
  const PERICIAS = () => {
    const m = SISTEMA.criacao && SISTEMA.criacao.modelo, e = m && m.etapas.find((x) => x.id === 'per-pc'), b = e && e.blocos.find((x) => x.tipo === 'pontos');
    return b ? b.itens : [];
  };
  // o livro chama algumas perícias de outro jeito que a ficha (a tradução da ficha é a oficial)
  const OUTRO_NOME = [
    [/^conversa/, 'NVL 50 SOCIAIS'], [/^(linguagem|idioma).*rua/, 'NVL SUB IDIOMA DAS RUAS'], [/^especialista local.*casa/, 'NVL SUB SUA CASA'],
    [/^armas? de uma mao/, 'NVL 46 ARMAS A'], [/^tocar instrumento/, 'NVL SUB INSTRUMENTO 1'], [/guarda roupa|roupa e estilo/, 'NVL 57 SOCIAIS'],
    [/^disparo automatico|^automatica/, 'NVL 45 ARMAS A'], [/^resist\w* (a )?tortura/, 'NVL 10 CORPORAIS'], [/^armas? de ombro/, 'NVL 48 ARMAS B'],
    [/^ta(c)?ticas?$/, 'NVL 35 EDUCAÇÃO B'], [/^(esconder|ocultar).*revelar/, 'NVL 2 ATENÇÃO'], [/^c[iy]bertecnologia/, 'NVL 60 TÉCNICAS'],
    [/^tecnologia ele(c)?tronica|^eletronica/, 'NVL 62 TÉCNICAS'], [/^pesquisa (em )?bibliotec/, 'NVL 29 EDUCAÇÃO B'],
    [/^tecnologia de veiculos? terrestres?/, 'NVL 65 TÉCNICAS'], [/^ciencias?/, 'NVL SUB CIÊNCIA 1'], [/^tecnologia de armas/, 'NVL 72 TÉCNICAS'],
    [/^paramedic/, 'NVL 67 TÉCNICAS'], [/^subornar|^suborno/, 'NVL 49 SOCIAIS'], [/^fotografia/, 'NVL 68 TÉCNICAS'],
    [/com animais/, 'NVL 17 EDUCAÇÃO A'], [/^dirigir veiculos? terrestres?/, 'NVL 12 CONDUÇÃO'], [/^deduc?cao/, 'NVL 23 EDUCAÇÃO A'],
  ];
  function pericia(nome) {
    const n = norm(nome);
    const s = OUTRO_NOME.find(([re]) => re.test(n));
    if (s) return s[1];
    const it = PERICIAS().find((i) => norm(i.nome.replace(/\(.*\)/, '')) === n.replace(/\s+/g, ' '));
    return it ? it.campo : null;
  }
  const custo = (campo) => { const it = PERICIAS().find((i) => i.campo === campo); return (it && it.custo) || 1; };

  // o livro quebra linhas de um jeito que só sabendo do que se trata: "Armadura Corporal" / "Blindagem Leve (SP11)",
  // "Munição Básica de Pistola" / "Muito Pesada x50"
  const NOVO = /^(Armadura|Arma\b|Pistola|Rifle|Espingarda|Gr[ae]nada|Escudo|Muni[cç][aã]o)/i;
  const seguir = (item, linha) => !NOVO.test(linha) && ((/^Muni[cç][aã]o/i.test(item.split(/\sou\s/).pop()) && !/x\d+\s*$/i.test(item))
    || (/^Armadura/i.test(item) && !/SP\s*\d+/i.test(item))
    || /^(Muito|Pesad[ao]|Leve|M[eé]di[ao]|B[aá]sic[ao]|Incendi[aá]ri[ao]|Blindagem|Espelhados|Superior|Inferior|Speedware)\b/.test(linha));

  // onde cada cyberware cai na ficha
  const CYBER = [
    [/link neural|plugs? de interface|sandevistan|kerenzikov|chipware|soquete|processador|braindance/i, 'EQUIPAMENTO NEURAL', 5],
    [/cyber ?audio|ciberaudio|audi[cç][aã]o|gravador de [aá]udio|analisador de estresse|detector de r[aá]dio|scrambler|rastreador/i, 'CIBERÁUDIO', 3],
    [/cyber ?olho|ciberolho|vis[aã]o|lente de aumento|tele[oó]ptic|anti.?ofusc|c[aâ]mera/i, 'CIBERÓPTICO ESQUERDO', 3],
    [/biomonitor|chemskin|tech ?cabelo|tatuagem|lentes de contato|rel[oó]gio subd|cabelo|unhas/i, 'CIBERMODA', 7],
    [/wolvers|ferramenta embutida|bra[cç]o|m[aã]o/i, 'CIBERBRAÇO DIREITO', 4],
    [/coldre|bolso subd|pele|armadura subd/i, 'CYBERWARE EXTERNO', 7],
  ];
  // os itens escolhidos (com o "ou" já resolvido) → campos da ficha
  function itens(destino, lista, perda) {
    const out = [], conta = {};
    const por = (base, max, v, nome) => { const n = (conta[base] = (conta[base] || 0) + 1); if (n <= max) out.push({ campo: `${base} ${n}`, nome, v }); return n; };
    if (destino === 'armas') {
      const armas = [], municoes = [];
      for (const t of lista) {
        if (/^armadura|escudo/i.test(t)) {
          const sp = /\(?\s*SP\s*(\d+)\s*\)?/i.exec(t), nome = t.replace(/\(?\s*SP\s*\d+\s*\)?/i, '').trim();
          const n = por('ARMADURA', 4, nome, 'Armadura');
          if (sp && n <= 4) out.push({ campo: `PB ${n}`, nome: 'PB', v: sp[1] });
        } else if (/^muni[cç][aã]o/i.test(t)) municoes.push(t);
        else if (armas.length < 6) { armas.push(t); por('ARMA', 6, t, 'Arma'); }
      }
      // a munição vai na linha da arma que ela serve (o nome da arma está no nome da munição)
      const usada = new Set(), sobra = [];
      for (const m of municoes) {
        const nm = norm(m), i = armas.findIndex((a, k) => !usada.has(k) && nm.includes(norm(a)));
        const j = i >= 0 ? i : armas.findIndex((a, k) => !usada.has(k) && norm(a).split(' ').some((w) => w.length > 4 && nm.includes(w)));
        if (j >= 0) { usada.add(j); out.push({ campo: `MUNIÇÃO ${j + 1}`, nome: 'Munição', v: m }); } else sobra.push(m);
      }
      if (sobra.length) out.push({ campo: 'MUNIÇÃO', nome: 'Munição', v: sobra.join(' · ') });
    } else if (destino === 'equipamento') {
      for (const t of lista) por('EQUIPAMENTO', 19, t, 'Equipamento');
    } else if (destino === 'cyberware') {
      for (const t of lista) {
        const c = CYBER.find(([re]) => re.test(t)) || [null, 'CYBERWARE INTERNO', 7];
        por(c[1], c[2], t, 'Cyberware');
      }
    } else if (destino === 'pericias') {
      for (const t of lista) { const c = pericia(t); if (c) out.push({ campo: c, nome: t, v: '' }); }
    }
    if (perda && perda.hum) out.push({ campo: '__PERDA_HUM', nome: 'Humanidade perdida', v: String(perda.hum) });
    if (perda && perda.emp) out.push({ campo: '__PERDA_EMP', nome: 'EMP perdida', v: String(perda.emp) });
    return out;
  }

  // v4: o remendo que põe a criação no caminho do livro mexendo só no que mudou: tira as explicações do Lifepath e dos
  // Atributos (as que vieram do modelo), põe os fluxogramas nos Lifepaths dos Papéis (guardando as linhas lidas do PDF),
  // troca as Perícias do Edgerunners, junta "Modelo do Papel" e "Equipamento" no modelo novo e põe o Estilo de Vida.
  // Etapa que o mestre apagou não volta; as próprias dele ficam (no fim).
  const ETAPAS_V3 = ['papel', 'lifepath', 'lp-rockerboy', 'lp-solo', 'lp-netrunner', 'lp-tech', 'lp-medtech', 'lp-mídia', 'lp-exec', 'lp-lawman', 'lp-fixer', 'lp-nômade',
    'atr-pc', 'atr-rockerboy', 'atr-solo', 'atr-netrunner', 'atr-tech', 'atr-medtech', 'atr-mídia', 'atr-exec', 'atr-lawman', 'atr-fixer', 'atr-nômade', 'per-pc', 'per-er', 'modelo-rr', 'equip', 'compras'];
  const TEXTOS_V3 = /^(A história do personagem:|A parte do Lifepath que é só d|Divida os pontos entre os 10 atributos|Gire ou marque uma linha da tabela de atributos)/;
  function remendo4(c) {
    const novo = window.__criacaoDados.limpar(SISTEMA.criacao.modelo);
    const tem = (chave) => { const [eid, bid] = chave.split(':'), e = c.etapas.find((x) => x.id === eid); return !!(e && e.blocos.some((b) => b.id === bid)); };
    const fora = new Set(['modelo-rr', 'equip']);
    const out = [];
    for (const n of novo.etapas) {
      const velha = c.etapas.find((x) => x.id === n.id);
      if (velha) {
        if (TEXTOS_V3.test(velha.texto || '')) velha.texto = '';
        // Lifepath de Papel e Perícias do Edgerunners: os blocos novos (as roletas guardam as linhas que o mestre leu)
        if (/^lp-/.test(n.id) || n.id === 'per-er') {
          velha.blocos = n.blocos.map((b) => { const vb = velha.blocos.find((x) => x.id === b.id && x.tipo === b.tipo); return b.tipo === 'roleta' && vb && vb.linhas.length ? { ...b, linhas: vb.linhas } : b; });
          if (n.id === 'per-er') velha.texto = n.texto;
        }
        out.push(velha);
      } else if (!ETAPAS_V3.includes(n.id) && [...n.conds, ...n.blocos.flatMap((b) => (b.escolha ? [{ bloco: b.escolha }] : []))].every((x) => tem(x.bloco))) out.push(n);
    }
    const proprias = c.etapas.filter((x) => !fora.has(x.id) && !novo.etapas.some((y) => y.id === x.id));
    c.etapas.splice(0, c.etapas.length, ...out, ...proprias);
  }

  registrarCriacao('cpr', {
    // versao 2 trocou a criação inteira (tabelas do livro); as outras são remendos: só o que mudou, sem perder o que o
    // mestre mexeu
    versao: 5,
    troca: 2,
    // de que versão é uma criação guardada (a da mesa não tem marca): com "Equipamento" ou "Modelo do Papel" do jeito
    // antigo e sem o "Modelo do Papel" novo (as listas do Papel, com as escolhas de kit), é da 3; senão, 0 (em dia)
    antiga(c) {
      const ids = new Set(c.etapas.map((e) => e.id));
      return !ids.has('modelo') && (ids.has('equip') || ids.has('modelo-rr')) ? 3 : 0;
    },
    remendos: {
      3: (c) => { // o nome do personagem: "Opcional" no lugar de "Dá pra deixar pra depois"
        const e = c.etapas.find((x) => x.id === 'papel'), b = e && e.blocos.find((x) => x.id === 'nome');
        if (b && b.dica === 'Dá pra deixar pra depois') b.dica = 'Opcional';
      },
      4: remendo4, // o caminho do livro (fluxogramas do Lifepath, perícias e modelo do Papel lidos do PDF, estilo de vida)
      5: (c) => { // a Região cultural antes da Língua de origem (a língua sai das da região), como no livro
        const e = c.etapas.find((x) => x.id === 'lifepath');
        if (!e) return;
        const io = e.blocos.findIndex((b) => b.id === 'origem' && b.tipo === 'roleta'), il = e.blocos.findIndex((b) => b.id === 'lingua' && b.tipo === 'livre');
        if (io > il && il >= 0) e.blocos.splice(il, 0, e.blocos.splice(io, 1)[0]);
        const l = e.blocos.find((b) => b.id === 'lingua' && b.tipo === 'livre');
        if (l && l.nome === 'Língua de origem (da sua região)') l.nome = 'Língua de origem';
      },
    },
    modelo: {"v":2,"etapas":[{"id":"papel","nome":"Papel","texto":"O Papel é a profissão do personagem em Night City. A habilidade do Papel começa no nível 4.","blocos":[{"tipo":"livre","id":"nome","nome":"Nome do personagem","campo":"NOME","dica":"Opcional"},{"tipo":"escolha","id":"jeito","nome":"Jeito de criar","campo":"","opcoes":["Ratos de Rua | SOBRE = Utilize personagens pré-montados, com atributos, perícias e equipamentos definidos. É a maneira mais rápida e simples de começar a jogar.","Edgerunners | SOBRE = Permite escolher entre diferentes opções de atributos, perícias e equipamentos, oferecendo mais liberdade sem precisar criar tudo do zero.","Pacote Completo | SOBRE = Permite criar seu personagem do zero, escolhendo livremente seus atributos, perícias, equipamentos e outros detalhes. É a opção com maior liberdade de personalização."]},{"tipo":"escolha","id":"papel","nome":"Papel","campo":"PAPEL","opcoes":["Rockerboy | HABILIDADE DO PAPEL = Impacto Carismático | NIVEL = 4 | SOBRE = Artistas, músicos e celebridades que usam sua influência para inspirar pessoas, desafiar o sistema e provocar mudanças na sociedade.","Solo | HABILIDADE DO PAPEL = Consciência de Combate | NIVEL = 4 | SOBRE = Mercenários e combatentes profissionais, especializados em armas, combate e trabalhos perigosos.","Netrunner | HABILIDADE DO PAPEL = Interface | NIVEL = 4 | SOBRE = Especialistas em tecnologia capazes de invadir sistemas, roubar informações e manipular redes digitais.","Tech | HABILIDADE DO PAPEL = Artífice | NIVEL = 4 | SOBRE = Inventores, mecânicos e especialistas em tecnologia que constroem, consertam e modificam equipamentos.","Medtech | HABILIDADE DO PAPEL = Medicina | NIVEL = 4 | SOBRE = Profissionais da medicina que tratam ferimentos, realizam cirurgias e mantêm as pessoas vivas em uma cidade onde a saúde é um luxo.","Mídia | HABILIDADE DO PAPEL = Credibilidade | NIVEL = 4 | SOBRE = Jornalistas e investigadores que buscam a verdade, revelam segredos e expõem a corrupção das grandes corporações.","Exec | HABILIDADE DO PAPEL = Trabalho em Equipe | NIVEL = 4 | SOBRE = Executivos corporativos que usam o dinheiro e o poder da empresa, e uma equipe de confiança, para subir na carreira a qualquer custo.","Lawman | HABILIDADE DO PAPEL = Reforços | NIVEL = 4 | SOBRE = Policiais, xerifes e agentes da lei que tentam manter alguma ordem numa cidade sem lei, chamando reforços quando a coisa aperta.","Fixer | HABILIDADE DO PAPEL = Operador | NIVEL = 4 | SOBRE = Negociadores e atravessadores que conectam pessoas, conseguem o que ninguém mais consegue e vivem dos seus contatos no mercado negro.","Nômade | HABILIDADE DO PAPEL = Moto | NIVEL = 4 | SOBRE = Membros de famílias que vivem na estrada, mestres em veículos e leais ao seu clã acima de tudo."]},{"tipo":"pagina","id":"p1","nome":"Os 3 jeitos de criar","pag":40},{"tipo":"pagina","id":"p2","nome":"Os Papéis","pag":29}]},{"id":"lifepath","nome":"Lifepath","texto":"","blocos":[{"tipo":"roleta","id":"origem","nome":"Região cultural","dado":10,"campo":"ORIGENS CULTURAIS","linhas":[],"livro":{"pag":45,"tab":0,"col":0}},{"tipo":"livre","id":"lingua","nome":"Língua de origem","campo":"IDIOMA 1","dica":"A língua da sua região cultural","livro":{"pag":45,"tab":0,"col":1,"segue":"origem"}},{"tipo":"valor","id":"lingua4","campo":"NVL SUB IDIOMA 1","valor":"4","modo":"definir"},{"tipo":"roleta","id":"personalidade","nome":"Personalidade","dado":10,"campo":"PERSONALIDADE","linhas":[],"livro":{"pag":46,"tab":0,"col":0}},{"tipo":"roleta","id":"roupa","nome":"Estilo de roupa","dado":10,"campo":"ESTILO DAS ROUPAS","linhas":[],"livro":{"pag":47,"tab":0,"col":0}},{"tipo":"roleta","id":"cabelo","nome":"Penteado","dado":10,"campo":"ESTILO DO CABELO","linhas":[],"livro":{"pag":47,"tab":0,"col":1}},{"tipo":"roleta","id":"adorno","nome":"Adorno que nunca tira","dado":10,"campo":"ESTILO DAS ROUPAS+","linhas":[],"livro":{"pag":47,"tab":1,"col":0}},{"tipo":"roleta","id":"valoriza","nome":"O que mais valoriza","dado":10,"campo":"O QUE VOCÊ MAIS VALORIZA?","linhas":[],"livro":{"pag":48,"tab":0,"col":0}},{"tipo":"roleta","id":"pessoas","nome":"O que acha das pessoas","dado":10,"campo":"QUAL A SUA OPINIÃO EM RELAÇÃO A MAIORIA DAS PESSOAS?","linhas":[],"livro":{"pag":48,"tab":0,"col":1}},{"tipo":"roleta","id":"pessoa","nome":"Pessoa mais importante","dado":10,"campo":"PESSOA QUE MAIS VALORIZA","linhas":[],"livro":{"pag":48,"tab":1,"col":0}},{"tipo":"roleta","id":"posse","nome":"Posse mais valiosa","dado":10,"campo":"OBJETO QUE MAIS VALORIZA","linhas":[],"livro":{"pag":48,"tab":2,"col":0}},{"tipo":"roleta","id":"familia","nome":"Background familiar","dado":10,"campo":"ANTECEDENTE FAMILIAR","linhas":[{"de":1,"ate":1,"txt":"Executivos Corporativos | SOBRE = Famílias extremamente ricas e poderosas, com acesso a luxo, segurança particular e educação de elite."},{"de":2,"ate":2,"txt":"Gerentes Corporativos | SOBRE = Famílias de classe alta, com casas confortáveis, carros e acesso à educação particular ou corporativa."},{"de":3,"ate":3,"txt":"Técnicos Corporativos | SOBRE = Famílias de classe média, com moradia confortável e pais que trabalham para grandes corporações."},{"de":4,"ate":4,"txt":"Clã Nômade | SOBRE = Famílias que vivem nas estradas, viajando em comboios e veículos. Possuem fortes laços familiares e uma vida comunitária."},{"de":5,"ate":5,"txt":"Família de Gangue | SOBRE = Famílias ligadas a gangues, vivendo em ambientes violentos e perigosos, onde a sobrevivência depende da força."},{"de":6,"ate":6,"txt":"Habitantes da Zona de Combate | SOBRE = Famílias que vivem em regiões dominadas pela violência e por gangues, enfrentando dificuldades para conseguir comida e segurança."},{"de":7,"ate":7,"txt":"Sem-teto Urbanos | SOBRE = Famílias que vivem nas ruas, em carros abandonados ou construções improvisadas, lutando diariamente pela sobrevivência."},{"de":8,"ate":8,"txt":"Ratos de Megaprisão | SOBRE = Famílias que vivem em enormes edifícios residenciais superlotados, com pouco espaço e condições de vida limitadas."},{"de":9,"ate":9,"txt":"Reconstrutores | SOBRE = Famílias que abandonaram a vida nas estradas para reconstruir cidades e vilarejos abandonados, vivendo como pioneiros."},{"de":10,"ate":10,"txt":"Edgerunners | SOBRE = Famílias que vivem de trabalhos perigosos e instáveis, mudando constantemente de moradia e enfrentando condições de vida imprevisíveis."}],"livro":{"pag":49,"tab":0,"col":-1}},{"tipo":"roleta","id":"ambiente","nome":"Ambiente da infância","dado":10,"campo":"AMBIENTE DA SUA INFÂNCIA","linhas":[],"livro":{"pag":50,"tab":0,"col":0}},{"tipo":"roleta","id":"crise","nome":"Crise familiar","dado":10,"campo":"TRAGÉDIA FAMILIAR","linhas":[],"livro":{"pag":50,"tab":1,"col":0}},{"tipo":"roleta","id":"amigo","nome":"Amigo","dado":10,"campo":"AMIGOS 1","linhas":[],"livro":{"pag":51,"tab":0,"col":0}},{"tipo":"roleta","id":"inimigo","nome":"Inimigo","dado":10,"campo":"QUEM 1","linhas":[],"livro":{"pag":51,"tab":1,"col":0}},{"tipo":"roleta","id":"causa","nome":"O que causou isso","dado":10,"campo":"O QUE CAUSOU ISSO 1","linhas":[],"livro":{"pag":51,"tab":1,"col":1}},{"tipo":"roleta","id":"recurso","nome":"O que podem usar contra você","dado":10,"campo":"COMO ELE(A) PODE TE CONFRONTAR 1","linhas":[],"livro":{"pag":51,"tab":1,"col":2}},{"tipo":"roleta","id":"vinganca","nome":"O que vai acontecer","dado":10,"campo":"O QUE VAI ACONTECER 1","linhas":[],"livro":{"pag":52,"tab":0,"col":0}},{"tipo":"roleta","id":"amor","nome":"Como terminou (amor trágico)","dado":10,"campo":"AMORES TRÁGICOS 1","linhas":[],"livro":{"pag":52,"tab":1,"col":0}},{"tipo":"roleta","id":"metas","nome":"Meta de vida","dado":10,"campo":"OBJETIVO DE VIDA","linhas":[],"livro":{"pag":53,"tab":0,"col":0}},{"tipo":"pagina","id":"lp","nome":"Lifepath","pag":43},{"tipo":"pagina","id":"lp45","nome":"Região e idiomas","pag":45},{"tipo":"pagina","id":"lp46","nome":"Personalidade","pag":46},{"tipo":"pagina","id":"lp47","nome":"Roupa, cabelo e adorno","pag":47},{"tipo":"pagina","id":"lp48","nome":"O que valoriza","pag":48},{"tipo":"pagina","id":"lp49","nome":"Família","pag":49},{"tipo":"pagina","id":"lp50","nome":"Infância e crise","pag":50},{"tipo":"pagina","id":"lp51","nome":"Amigos e inimigos","pag":51},{"tipo":"pagina","id":"lp52","nome":"Vingança e amores","pag":52},{"tipo":"pagina","id":"lp53","nome":"Meta de vida","pag":53}]},{"id":"lp-rockerboy","nome":"Lifepath do Rockerboy","conds":[{"bloco":"papel:papel","valores":["Rockerboy"]}],"texto":"","blocos":[{"tipo":"roleta","id":"t","nome":"Que tipo de Rockerboy","dado":10,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":54,"tab":0,"col":0}},{"tipo":"escolha","id":"grupo","nome":"Em grupo ou carreira solo?","campo":"FLUXO DE VIDA","opcoes":["Em grupo","Carreira solo"]},{"tipo":"escolha","id":"esteve","nome":"Já esteve em um grupo?","campo":"FLUXO DE VIDA","opcoes":["Sim","Não, sempre fui solo"],"conds":[{"bloco":"lp-rockerboy:grupo","valores":["Carreira solo"]}]},{"tipo":"roleta","id":"saiu","nome":"Por que saiu do grupo","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":54,"tab":3,"col":0},"conds":[{"bloco":"lp-rockerboy:esteve","valores":["Sim"]}]},{"tipo":"roleta","id":"atras","nome":"Quem está atrás de você ou do seu grupo","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":54,"tab":1,"col":0}},{"tipo":"roleta","id":"onde","nome":"Onde você toca","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":54,"tab":2,"col":0}},{"tipo":"pagina","id":"pg","nome":"Lifepath do Rockerboy","pag":54}]},{"id":"lp-solo","nome":"Lifepath do Solo","conds":[{"bloco":"papel:papel","valores":["Solo"]}],"texto":"","blocos":[{"tipo":"roleta","id":"t","nome":"Que tipo de Solo","dado":10,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":55,"tab":0,"col":0}},{"tipo":"roleta","id":"bussola","nome":"Bússola moral","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":55,"tab":1,"col":0}},{"tipo":"roleta","id":"atras","nome":"Quem está atrás de você","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":55,"tab":2,"col":0}},{"tipo":"roleta","id":"territorio","nome":"Território de operação","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":55,"tab":3,"col":0}},{"tipo":"pagina","id":"pg","nome":"Lifepath do Solo","pag":55}]},{"id":"lp-netrunner","nome":"Lifepath do Netrunner","conds":[{"bloco":"papel:papel","valores":["Netrunner"]}],"texto":"","blocos":[{"tipo":"roleta","id":"t","nome":"Que tipo de Netrunner","dado":10,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":56,"tab":0,"col":0}},{"tipo":"escolha","id":"parc","nome":"Tem um parceiro ou trabalha sozinho?","campo":"FLUXO DE VIDA","opcoes":["Trabalha sozinho","Tem um parceiro"]},{"tipo":"roleta","id":"local","nome":"Local de trabalho","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":56,"tab":1,"col":0},"conds":[{"bloco":"lp-netrunner:parc","valores":["Trabalha sozinho"]}]},{"tipo":"roleta","id":"parceiro","nome":"Quem é o parceiro","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":56,"tab":2,"col":0},"conds":[{"bloco":"lp-netrunner:parc","valores":["Tem um parceiro"]}]},{"tipo":"roleta","id":"clientes","nome":"Outros clientes","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":57,"tab":0,"col":0}},{"tipo":"roleta","id":"programas","nome":"Onde consegue programas","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":57,"tab":1,"col":0}},{"tipo":"roleta","id":"atras","nome":"Quem está atrás de você","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":57,"tab":2,"col":0}},{"tipo":"pagina","id":"pg","nome":"Lifepath do Netrunner","pag":56},{"tipo":"pagina","id":"pg2","nome":"Lifepath do Netrunner (continua)","pag":57}]},{"id":"lp-tech","nome":"Lifepath do Tech","conds":[{"bloco":"papel:papel","valores":["Tech"]}],"texto":"","blocos":[{"tipo":"roleta","id":"t","nome":"Que tipo de Tech","dado":10,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":58,"tab":0,"col":0}},{"tipo":"roleta","id":"local","nome":"Local de trabalho","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":58,"tab":1,"col":0}},{"tipo":"escolha","id":"parc","nome":"Tem um parceiro ou trabalha sozinho?","campo":"FLUXO DE VIDA","opcoes":["Trabalha sozinho","Tem um parceiro"]},{"tipo":"roleta","id":"parceiro","nome":"Quem é o parceiro","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":58,"tab":2,"col":0},"conds":[{"bloco":"lp-tech:parc","valores":["Tem um parceiro"]}]},{"tipo":"roleta","id":"clientes","nome":"Principais clientes","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":59,"tab":0,"col":0}},{"tipo":"roleta","id":"suprimentos","nome":"Onde consegue suprimentos","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":59,"tab":1,"col":0}},{"tipo":"roleta","id":"atras","nome":"Quem está atrás de você","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":59,"tab":2,"col":0}},{"tipo":"pagina","id":"pg","nome":"Lifepath do Tech","pag":58},{"tipo":"pagina","id":"pg2","nome":"Lifepath do Tech (continua)","pag":59}]},{"id":"lp-medtech","nome":"Lifepath do Medtech","conds":[{"bloco":"papel:papel","valores":["Medtech"]}],"texto":"","blocos":[{"tipo":"roleta","id":"t","nome":"Que tipo de Medtech","dado":10,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":60,"tab":0,"col":0}},{"tipo":"escolha","id":"parc","nome":"Tem um parceiro ou trabalha sozinho?","campo":"FLUXO DE VIDA","opcoes":["Trabalha sozinho","Tem um parceiro"]},{"tipo":"roleta","id":"parceiro","nome":"Quem é o parceiro","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":60,"tab":1,"col":0},"conds":[{"bloco":"lp-medtech:parc","valores":["Tem um parceiro"]}]},{"tipo":"roleta","id":"local","nome":"Local de trabalho","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":60,"tab":2,"col":0},"conds":[{"bloco":"lp-medtech:parc","valores":["Trabalha sozinho"]}]},{"tipo":"roleta","id":"clientes","nome":"Principais clientes","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":61,"tab":0,"col":0}},{"tipo":"roleta","id":"suprimentos","nome":"Onde consegue suprimentos","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":61,"tab":1,"col":0}},{"tipo":"pagina","id":"pg","nome":"Lifepath do Medtech","pag":60},{"tipo":"pagina","id":"pg2","nome":"Lifepath do Medtech (continua)","pag":61}]},{"id":"lp-mídia","nome":"Lifepath do Mídia","conds":[{"bloco":"papel:papel","valores":["Mídia"]}],"texto":"","blocos":[{"tipo":"roleta","id":"t","nome":"Que tipo de Mídia","dado":10,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":62,"tab":0,"col":0}},{"tipo":"roleta","id":"publico","nome":"Como seu trabalho chega ao público","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":62,"tab":1,"col":0}},{"tipo":"roleta","id":"etica","nome":"Quão ético você é","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":62,"tab":2,"col":0}},{"tipo":"roleta","id":"historias","nome":"Que histórias quer contar","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":62,"tab":3,"col":0}},{"tipo":"pagina","id":"pg","nome":"Lifepath do Mídia","pag":62}]},{"id":"lp-exec","nome":"Lifepath do Exec","conds":[{"bloco":"papel:papel","valores":["Exec"]}],"texto":"","blocos":[{"tipo":"roleta","id":"t","nome":"Tipo de corporação","dado":10,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":63,"tab":0,"col":0}},{"tipo":"roleta","id":"divisao","nome":"Divisão onde trabalha","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":63,"tab":1,"col":0}},{"tipo":"roleta","id":"boa","nome":"Quão boa ou ruim é a corporação","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":63,"tab":2,"col":0}},{"tipo":"roleta","id":"base","nome":"Onde fica a base","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":64,"tab":0,"col":0}},{"tipo":"roleta","id":"atras","nome":"Quem está atrás do seu grupo","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":64,"tab":1,"col":0}},{"tipo":"roleta","id":"chefe","nome":"Como está com o chefe","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":64,"tab":2,"col":0}},{"tipo":"pagina","id":"pg","nome":"Lifepath do Exec","pag":63},{"tipo":"pagina","id":"pg2","nome":"Lifepath do Exec (continua)","pag":64}]},{"id":"lp-lawman","nome":"Lifepath do Lawman","conds":[{"bloco":"papel:papel","valores":["Lawman"]}],"texto":"","blocos":[{"tipo":"roleta","id":"t","nome":"Posição no grupo","dado":10,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":65,"tab":0,"col":0}},{"tipo":"roleta","id":"jurisdicao","nome":"Jurisdição do grupo","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":65,"tab":1,"col":0}},{"tipo":"roleta","id":"corrupcao","nome":"Quão corrupto é o grupo","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":65,"tab":2,"col":0}},{"tipo":"roleta","id":"atras","nome":"Quem está atrás do grupo","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":65,"tab":3,"col":0}},{"tipo":"roleta","id":"alvo","nome":"Alvo principal do grupo","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":65,"tab":4,"col":0}},{"tipo":"pagina","id":"pg","nome":"Lifepath do Lawman","pag":65}]},{"id":"lp-fixer","nome":"Lifepath do Fixer","conds":[{"bloco":"papel:papel","valores":["Fixer"]}],"texto":"","blocos":[{"tipo":"roleta","id":"t","nome":"Que tipo de Fixer","dado":10,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":66,"tab":0,"col":0}},{"tipo":"escolha","id":"parc","nome":"Tem um parceiro ou trabalha sozinho?","campo":"FLUXO DE VIDA","opcoes":["Trabalha sozinho","Tem um parceiro"]},{"tipo":"roleta","id":"parceiro","nome":"Quem é o parceiro","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":66,"tab":1,"col":0},"conds":[{"bloco":"lp-fixer:parc","valores":["Tem um parceiro"]}]},{"tipo":"roleta","id":"escritorio","nome":"Como é o escritório","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":66,"tab":2,"col":0},"conds":[{"bloco":"lp-fixer:parc","valores":["Trabalha sozinho"]}]},{"tipo":"roleta","id":"clientes","nome":"Seus clientes","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":67,"tab":0,"col":0}},{"tipo":"roleta","id":"atras","nome":"Quem está atrás de você","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":67,"tab":1,"col":0}},{"tipo":"pagina","id":"pg","nome":"Lifepath do Fixer","pag":66},{"tipo":"pagina","id":"pg2","nome":"Lifepath do Fixer (continua)","pag":67}]},{"id":"lp-nômade","nome":"Lifepath do Nômade","conds":[{"bloco":"papel:papel","valores":["Nômade"]}],"texto":"","blocos":[{"tipo":"roleta","id":"t","nome":"Tamanho do bando","dado":10,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":68,"tab":0,"col":0}},{"tipo":"escolha","id":"base","nome":"O bando é de terra, do ar ou do mar?","campo":"FLUXO DE VIDA","opcoes":["Terra","Ar","Mar"]},{"tipo":"roleta","id":"terra","nome":"Bando de terra: o que fazem","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":68,"tab":1,"col":0},"conds":[{"bloco":"lp-nômade:base","valores":["Terra"]}]},{"tipo":"roleta","id":"ar","nome":"Bando do ar: o que fazem","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":68,"tab":2,"col":0},"conds":[{"bloco":"lp-nômade:base","valores":["Ar"]}]},{"tipo":"roleta","id":"mar","nome":"Bando do mar: o que fazem","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":68,"tab":3,"col":0},"conds":[{"bloco":"lp-nômade:base","valores":["Mar"]}]},{"tipo":"roleta","id":"papel","nome":"O que você faz pelo bando","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":69,"tab":0,"col":0}},{"tipo":"roleta","id":"filosofia","nome":"Filosofia do bando","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":69,"tab":1,"col":0}},{"tipo":"roleta","id":"atras","nome":"Quem está atrás do bando","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":69,"tab":2,"col":0}},{"tipo":"pagina","id":"pg","nome":"Lifepath do Nômade","pag":68},{"tipo":"pagina","id":"pg2","nome":"Lifepath do Nômade (continua)","pag":69}]},{"id":"atr-pc","nome":"Atributos","conds":[{"bloco":"papel:jeito","valores":["Pacote Completo"]}],"texto":"","blocos":[{"tipo":"pontos","id":"a","nome":"Atributos","total":62,"min":2,"max":8,"modo":"definir","itens":[{"campo":"INT","nome":"INT","custo":1},{"campo":"REF","nome":"REF","custo":1},{"campo":"DES","nome":"DES","custo":1},{"campo":"TEC","nome":"TEC","custo":1},{"campo":"COOL","nome":"CAR","custo":1},{"campo":"FVO","nome":"VON","custo":1},{"campo":"SOR","nome":"SOR","custo":1},{"campo":"MOV","nome":"MOV","custo":1},{"campo":"TCO","nome":"BODY","custo":1},{"campo":"EMP","nome":"EMP","custo":1}]},{"tipo":"pagina","id":"p72","nome":"O que é cada atributo","pag":72},{"tipo":"pagina","id":"p78","nome":"Pacote Completo","pag":78},{"tipo":"pagina","id":"p79","nome":"Atributos derivados","pag":79}]},{"id":"atr-rockerboy","nome":"Atributos","conds":[{"bloco":"papel:jeito","valores":["Ratos de Rua","Edgerunners"]},{"bloco":"papel:papel","valores":["Rockerboy"]}],"texto":"","blocos":[{"tipo":"roleta","id":"t","nome":"Atributos do Rockerboy","dado":10,"campo":"","linhas":[],"livro":{"pag":74,"tab":0,"col":0,"campos":["INT","REF","DES","TEC","COOL","FVO","SOR","MOV","TCO","EMP"]}},{"tipo":"pagina","id":"p73","nome":"Ratos de Rua","pag":73},{"tipo":"pagina","id":"p77","nome":"Edgerunners","pag":77},{"tipo":"pagina","id":"p74","nome":"Tabelas dos Papéis","pag":74},{"tipo":"pagina","id":"p79","nome":"Atributos derivados","pag":79}]},{"id":"atr-solo","nome":"Atributos","conds":[{"bloco":"papel:jeito","valores":["Ratos de Rua","Edgerunners"]},{"bloco":"papel:papel","valores":["Solo"]}],"texto":"","blocos":[{"tipo":"roleta","id":"t","nome":"Atributos do Solo","dado":10,"campo":"","linhas":[],"livro":{"pag":74,"tab":1,"col":0,"campos":["INT","REF","DES","TEC","COOL","FVO","SOR","MOV","TCO","EMP"]}},{"tipo":"pagina","id":"p73","nome":"Ratos de Rua","pag":73},{"tipo":"pagina","id":"p77","nome":"Edgerunners","pag":77},{"tipo":"pagina","id":"p74","nome":"Tabelas dos Papéis","pag":74},{"tipo":"pagina","id":"p79","nome":"Atributos derivados","pag":79}]},{"id":"atr-netrunner","nome":"Atributos","conds":[{"bloco":"papel:jeito","valores":["Ratos de Rua","Edgerunners"]},{"bloco":"papel:papel","valores":["Netrunner"]}],"texto":"","blocos":[{"tipo":"roleta","id":"t","nome":"Atributos do Netrunner","dado":10,"campo":"","linhas":[],"livro":{"pag":74,"tab":2,"col":0,"campos":["INT","REF","DES","TEC","COOL","FVO","SOR","MOV","TCO","EMP"]}},{"tipo":"pagina","id":"p73","nome":"Ratos de Rua","pag":73},{"tipo":"pagina","id":"p77","nome":"Edgerunners","pag":77},{"tipo":"pagina","id":"p74","nome":"Tabelas dos Papéis","pag":74},{"tipo":"pagina","id":"p79","nome":"Atributos derivados","pag":79}]},{"id":"atr-tech","nome":"Atributos","conds":[{"bloco":"papel:jeito","valores":["Ratos de Rua","Edgerunners"]},{"bloco":"papel:papel","valores":["Tech"]}],"texto":"","blocos":[{"tipo":"roleta","id":"t","nome":"Atributos do Tech","dado":10,"campo":"","linhas":[],"livro":{"pag":75,"tab":0,"col":0,"campos":["INT","REF","DES","TEC","COOL","FVO","SOR","MOV","TCO","EMP"]}},{"tipo":"pagina","id":"p73","nome":"Ratos de Rua","pag":73},{"tipo":"pagina","id":"p77","nome":"Edgerunners","pag":77},{"tipo":"pagina","id":"p74","nome":"Tabelas dos Papéis","pag":74},{"tipo":"pagina","id":"p79","nome":"Atributos derivados","pag":79}]},{"id":"atr-medtech","nome":"Atributos","conds":[{"bloco":"papel:jeito","valores":["Ratos de Rua","Edgerunners"]},{"bloco":"papel:papel","valores":["Medtech"]}],"texto":"","blocos":[{"tipo":"roleta","id":"t","nome":"Atributos do Medtech","dado":10,"campo":"","linhas":[],"livro":{"pag":75,"tab":1,"col":0,"campos":["INT","REF","DES","TEC","COOL","FVO","SOR","MOV","TCO","EMP"]}},{"tipo":"pagina","id":"p73","nome":"Ratos de Rua","pag":73},{"tipo":"pagina","id":"p77","nome":"Edgerunners","pag":77},{"tipo":"pagina","id":"p74","nome":"Tabelas dos Papéis","pag":74},{"tipo":"pagina","id":"p79","nome":"Atributos derivados","pag":79}]},{"id":"atr-mídia","nome":"Atributos","conds":[{"bloco":"papel:jeito","valores":["Ratos de Rua","Edgerunners"]},{"bloco":"papel:papel","valores":["Mídia"]}],"texto":"","blocos":[{"tipo":"roleta","id":"t","nome":"Atributos do Mídia","dado":10,"campo":"","linhas":[],"livro":{"pag":75,"tab":2,"col":0,"campos":["INT","REF","DES","TEC","COOL","FVO","SOR","MOV","TCO","EMP"]}},{"tipo":"pagina","id":"p73","nome":"Ratos de Rua","pag":73},{"tipo":"pagina","id":"p77","nome":"Edgerunners","pag":77},{"tipo":"pagina","id":"p74","nome":"Tabelas dos Papéis","pag":74},{"tipo":"pagina","id":"p79","nome":"Atributos derivados","pag":79}]},{"id":"atr-exec","nome":"Atributos","conds":[{"bloco":"papel:jeito","valores":["Ratos de Rua","Edgerunners"]},{"bloco":"papel:papel","valores":["Exec"]}],"texto":"","blocos":[{"tipo":"roleta","id":"t","nome":"Atributos do Exec","dado":10,"campo":"","linhas":[],"livro":{"pag":76,"tab":1,"col":0,"campos":["INT","REF","DES","TEC","COOL","FVO","SOR","MOV","TCO","EMP"]}},{"tipo":"pagina","id":"p73","nome":"Ratos de Rua","pag":73},{"tipo":"pagina","id":"p77","nome":"Edgerunners","pag":77},{"tipo":"pagina","id":"p74","nome":"Tabelas dos Papéis","pag":74},{"tipo":"pagina","id":"p79","nome":"Atributos derivados","pag":79}]},{"id":"atr-lawman","nome":"Atributos","conds":[{"bloco":"papel:jeito","valores":["Ratos de Rua","Edgerunners"]},{"bloco":"papel:papel","valores":["Lawman"]}],"texto":"","blocos":[{"tipo":"roleta","id":"t","nome":"Atributos do Lawman","dado":10,"campo":"","linhas":[],"livro":{"pag":76,"tab":0,"col":0,"campos":["INT","REF","DES","TEC","COOL","FVO","SOR","MOV","TCO","EMP"]}},{"tipo":"pagina","id":"p73","nome":"Ratos de Rua","pag":73},{"tipo":"pagina","id":"p77","nome":"Edgerunners","pag":77},{"tipo":"pagina","id":"p74","nome":"Tabelas dos Papéis","pag":74},{"tipo":"pagina","id":"p79","nome":"Atributos derivados","pag":79}]},{"id":"atr-fixer","nome":"Atributos","conds":[{"bloco":"papel:jeito","valores":["Ratos de Rua","Edgerunners"]},{"bloco":"papel:papel","valores":["Fixer"]}],"texto":"","blocos":[{"tipo":"roleta","id":"t","nome":"Atributos do Fixer","dado":10,"campo":"","linhas":[],"livro":{"pag":76,"tab":2,"col":0,"campos":["INT","REF","DES","TEC","COOL","FVO","SOR","MOV","TCO","EMP"]}},{"tipo":"pagina","id":"p73","nome":"Ratos de Rua","pag":73},{"tipo":"pagina","id":"p77","nome":"Edgerunners","pag":77},{"tipo":"pagina","id":"p74","nome":"Tabelas dos Papéis","pag":74},{"tipo":"pagina","id":"p79","nome":"Atributos derivados","pag":79}]},{"id":"atr-nômade","nome":"Atributos","conds":[{"bloco":"papel:jeito","valores":["Ratos de Rua","Edgerunners"]},{"bloco":"papel:papel","valores":["Nômade"]}],"texto":"","blocos":[{"tipo":"roleta","id":"t","nome":"Atributos do Nômade","dado":10,"campo":"","linhas":[],"livro":{"pag":77,"tab":0,"col":0,"campos":["INT","REF","DES","TEC","COOL","FVO","SOR","MOV","TCO","EMP"]}},{"tipo":"pagina","id":"p73","nome":"Ratos de Rua","pag":73},{"tipo":"pagina","id":"p77","nome":"Edgerunners","pag":77},{"tipo":"pagina","id":"p74","nome":"Tabelas dos Papéis","pag":74},{"tipo":"pagina","id":"p79","nome":"Atributos derivados","pag":79}]},{"id":"per-pc","nome":"Perícias","conds":[{"bloco":"papel:jeito","valores":["Pacote Completo"]}],"texto":"Você tem 86 pontos. Cada nível custa 1 ponto (as marcadas x2 custam 2). As 13 básicas começam no nível 2, que é o mínimo delas; nenhuma passa de 6.","blocos":[{"tipo":"pontos","id":"p","nome":"Perícias","total":86,"min":0,"max":6,"modo":"definir","itens":[{"campo":"NVL 1 ATENÇÃO","nome":"Concentração","custo":1,"min":2},{"campo":"NVL 2 ATENÇÃO","nome":"Ocultar/Revelar Objeto","custo":1},{"campo":"NVL 3 ATENÇÃO","nome":"Leitura Labial","custo":1},{"campo":"NVL 4 ATENÇÃO","nome":"Percepção","custo":1,"min":2},{"campo":"NVL 5 ATENÇÃO","nome":"Rastrear","custo":1},{"campo":"NVL 6 CORPORAIS","nome":"Atletismo","custo":1,"min":2},{"campo":"NVL 7 CORPORAIS","nome":"Contorcionismo","custo":1},{"campo":"NVL 8 CORPORAIS","nome":"Dançar","custo":1},{"campo":"NVL 9 CORPORAIS","nome":"Resistência","custo":1},{"campo":"NVL 10 CORPORAIS","nome":"Resistência à Tortura/Drogas","custo":1},{"campo":"NVL 11 CORPORAIS","nome":"Furtividade","custo":1,"min":2},{"campo":"NVL 12 CONDUÇÃO","nome":"Dirigir Veículo Terrestre","custo":1},{"campo":"NVL 13 CONDUÇÃO","nome":"Pilotar Veículo Aéreo","custo":2},{"campo":"NVL 14 CONDUÇÃO","nome":"Pilotar Veículo Marítimo","custo":1},{"campo":"NVL 15 CONDUÇÃO","nome":"Motocicleta","custo":1},{"campo":"NVL 16 EDUCAÇÃO A","nome":"Contabilidade","custo":1},{"campo":"NVL 17 EDUCAÇÃO A","nome":"Lidar com Animais","custo":1},{"campo":"NVL 18 EDUCAÇÃO A","nome":"Burocracia","custo":1},{"campo":"NVL 19 EDUCAÇÃO A","nome":"Negócios","custo":1},{"campo":"NVL 20 EDUCAÇÃO A","nome":"Composição","custo":1},{"campo":"NVL 21 EDUCAÇÃO A","nome":"Criminologia","custo":1},{"campo":"NVL 22 EDUCAÇÃO A","nome":"Criptografia","custo":1},{"campo":"NVL 23 EDUCAÇÃO A","nome":"Dedução","custo":1},{"campo":"NVL 24 EDUCAÇÃO A","nome":"Educação","custo":1,"min":2},{"campo":"NVL 25 EDUCAÇÃO A","nome":"Apostar","custo":1},{"campo":"NVL SUB IDIOMA DAS RUAS","nome":"Idioma: Idioma das Ruas","custo":1,"min":2},{"campo":"NVL SUB IDIOMA 2","nome":"Idioma (escreva qual na ficha)","custo":1},{"campo":"NVL 29 EDUCAÇÃO B","nome":"Pesquisa em Biblioteca","custo":1},{"campo":"NVL SUB SUA CASA","nome":"Especialista Local: Sua casa","custo":1,"min":2},{"campo":"NVL SUB ESPECIALISTA LOCAL 1","nome":"Especialista Local (escreva qual na ficha)","custo":1},{"campo":"NVL SUB ESPECIALISTA LOCAL 2","nome":"Especialista Local (escreva qual na ficha)","custo":1},{"campo":"NVL SUB CIÊNCIA 1","nome":"Ciência (escreva qual na ficha)","custo":1},{"campo":"NVL SUB CIÊNCIA 2","nome":"Ciência (escreva qual na ficha)","custo":1},{"campo":"NVL 35 EDUCAÇÃO B","nome":"Estratégia","custo":1},{"campo":"NVL 36 EDUCAÇÃO B","nome":"Sobrevivência","custo":1},{"campo":"NVL 37 LUTA","nome":"Briga","custo":1,"min":2},{"campo":"NVL 38 LUTA","nome":"Evasão","custo":1,"min":2},{"campo":"NVL 39 LUTA","nome":"Artes Marciais","custo":2},{"campo":"NVL 40 LUTA","nome":"Armas Brancas","custo":1},{"campo":"NVL 41 PERFORMANCE","nome":"Atuação","custo":1},{"campo":"NVL SUB INSTRUMENTO 1","nome":"Tocar Instrumento (escreva qual na ficha)","custo":1},{"campo":"NVL SUB INSTRUMENTO 2","nome":"Tocar Instrumento (escreva qual na ficha)","custo":1},{"campo":"NVL 44 ARMAS A","nome":"Arqueirismo","custo":1},{"campo":"NVL 45 ARMAS A","nome":"Automática","custo":2},{"campo":"NVL 46 ARMAS A","nome":"Armas Curtas","custo":1},{"campo":"NVL 47 ARMAS B","nome":"Armas Pesadas","custo":2},{"campo":"NVL 48 ARMAS B","nome":"Fuzil","custo":1},{"campo":"NVL 49 SOCIAIS","nome":"Suborno","custo":1},{"campo":"NVL 50 SOCIAIS","nome":"Oratória","custo":1,"min":2},{"campo":"NVL 51 SOCIAIS","nome":"Percepção Humana","custo":1,"min":2},{"campo":"NVL 52 SOCIAIS","nome":"Interrogatório","custo":1},{"campo":"NVL 53 SOCIAIS","nome":"Persuasão","custo":1,"min":2},{"campo":"NVL 54 SOCIAIS","nome":"Cuidados Pessoais","custo":1},{"campo":"NVL 55 SOCIAIS","nome":"Malandragem","custo":1},{"campo":"NVL 56 SOCIAIS","nome":"Negociação","custo":1},{"campo":"NVL 57 SOCIAIS","nome":"Roupa e Estilo","custo":1},{"campo":"NVL 58 TÉCNICAS","nome":"Tecnologia de Veículos Aéreos","custo":1},{"campo":"NVL 59 TÉCNICAS","nome":"Tecnologia Básica","custo":1},{"campo":"NVL 60 TÉCNICAS","nome":"Cibertecnologia","custo":1},{"campo":"NVL 61 TÉCNICAS","nome":"Demolições","custo":2},{"campo":"NVL 62 TÉCNICAS","nome":"Eletrônica/Tec. de Segurança","custo":2},{"campo":"NVL 63 TÉCNICAS","nome":"Primeiros Socorros","custo":1,"min":2},{"campo":"NVL 64 TÉCNICAS","nome":"Falsificação","custo":1},{"campo":"NVL 65 TÉCNICAS","nome":"Tecnologia de Veículo Terrestre","custo":1},{"campo":"NVL 66 TÉCNICAS","nome":"Pintar/Desenhar/Esculpir","custo":1},{"campo":"NVL 67 TÉCNICAS","nome":"Medicamentos","custo":2},{"campo":"NVL 68 TÉCNICAS","nome":"Fotografia e Filmagem","custo":1},{"campo":"NVL 69 TÉCNICAS","nome":"Arrombamento","custo":1},{"campo":"NVL 70 TÉCNICAS","nome":"Furto","custo":1},{"campo":"NVL 71 TÉCNICAS","nome":"Tecnologia de Veículo Marítimo","custo":1},{"campo":"NVL 72 TÉCNICAS","nome":"Tecnologia de Armas/Armeiro","custo":1}]},{"tipo":"pagina","id":"p81","nome":"Lista de perícias","pag":81},{"tipo":"pagina","id":"p90","nome":"Perícias no Pacote Completo","pag":90}]},{"id":"per-er","nome":"Perícias","conds":[{"bloco":"papel:jeito","valores":["Edgerunners"]}],"texto":"Divida 86 pontos nas perícias do seu Papel. Cada uma fica entre 2 e 6; as marcadas x2 custam o dobro.","blocos":[{"tipo":"porOpcao","id":"pe","nome":"Perícias do seu Papel","escolha":"papel:papel","modo":"pontos","destino":"pericias","total":86,"min":2,"max":6,"livro":{"pag":88,"tab":0,"col":0,"ate":89}},{"tipo":"pagina","id":"p88","nome":"Perícias no Edgerunners","pag":88},{"tipo":"pagina","id":"p81","nome":"Lista de perícias","pag":81}]},{"id":"per-rr","nome":"Perícias","texto":"","conds":[{"bloco":"papel:jeito","valores":["Ratos de Rua"]}],"blocos":[{"tipo":"porOpcao","id":"pn","nome":"Perícias do seu Papel","escolha":"papel:papel","modo":"niveis","destino":"pericias","total":0,"min":0,"max":6,"livro":{"pag":86,"tab":0,"col":0,"ate":87}},{"tipo":"pagina","id":"p86","nome":"Perícias no Ratos de Rua","pag":86},{"tipo":"pagina","id":"p81","nome":"Lista de perícias","pag":81}]},{"id":"modelo","nome":"Modelo do Papel","texto":"O que o seu Papel já tem vai direto pra ficha. Onde tem duas opções, marque a que quiser.","conds":[{"bloco":"papel:jeito","valores":["Ratos de Rua","Edgerunners"]}],"blocos":[{"tipo":"porOpcao","id":"armas","nome":"Armas e armaduras","escolha":"papel:papel","modo":"itens","destino":"armas","total":0,"min":0,"max":6,"livro":{"pag":98,"tab":0,"col":0}},{"tipo":"porOpcao","id":"equip","nome":"Roupas e equipamento","escolha":"papel:papel","modo":"itens","destino":"equipamento","total":0,"min":0,"max":6,"livro":{"pag":103,"tab":0,"col":0}},{"tipo":"porOpcao","id":"cyber","nome":"Cyberware","escolha":"papel:papel","modo":"itens","destino":"cyberware","total":0,"min":0,"max":6,"livro":{"pag":117,"tab":0,"col":0}},{"tipo":"valor","id":"din","campo":"DINHEIRO","valor":"500","modo":"definir"},{"tipo":"pagina","id":"p98","nome":"Armas e armaduras","pag":98},{"tipo":"pagina","id":"p103","nome":"Roupas e equipamento","pag":103},{"tipo":"pagina","id":"p117","nome":"Cyberware","pag":117}]},{"id":"compras","nome":"Compras","conds":[{"bloco":"papel:jeito","valores":["Pacote Completo"]}],"texto":"No Pacote Completo você compra tudo com 2.550 eb, na lista do livro, e anota na ficha. Tem mais 800 eb só pra moda.","blocos":[{"tipo":"valor","id":"din","campo":"DINHEIRO","valor":"2550","modo":"definir"},{"tipo":"pagina","id":"p104","nome":"Compras no Pacote Completo","pag":104},{"tipo":"pagina","id":"p105","nome":"Moda grátis","pag":105},{"tipo":"pagina","id":"p91","nome":"Armas","pag":91},{"tipo":"pagina","id":"p96","nome":"Armaduras","pag":96},{"tipo":"pagina","id":"p99","nome":"Equipamento","pag":99},{"tipo":"pagina","id":"p102","nome":"Moda","pag":102},{"tipo":"pagina","id":"p110","nome":"Cyberware","pag":110},{"tipo":"pagina","id":"p111","nome":"Perda de Humanidade","pag":111}]},{"id":"vida","nome":"Estilo de Vida","texto":"","conds":[],"blocos":[{"tipo":"livre","id":"estilo","nome":"Estilo de vida","campo":"ESTILO DE VIDA","dica":"Escreva aqui"},{"tipo":"livre","id":"aluguel","nome":"Moradia e aluguel","campo":"ALUGUEL","dica":"Escreva aqui"},{"tipo":"pagina","id":"p105","nome":"Estilo de Vida e Moradia","pag":105}]}]},
    porOpcao: { pericia, custo, seguir, itens },
    alfabetica: (campo) => /^NVL /.test(campo), // os níveis de perícia: o guia mostra em ordem alfabética
    depois(o, mexeu, ficha) {
      // a Humanidade que o cyberware do modelo tira (e a EMP que cai junto, como diz a tabela do Papel)
      const perdaH = +o.__PERDA_HUM || 0, perdaE = +o.__PERDA_EMP || 0;
      delete o.__PERDA_HUM; delete o.__PERDA_EMP;
      const ATRS = ['INT', 'REF', 'DES', 'TEC', 'COOL', 'FVO', 'SOR', 'MOV', 'TCO', 'EMP'];
      const f = ficha(), a = Object.fromEntries(ATRS.map((k) => [k, parseInt(o[k] != null ? o[k] : f[k], 10) || 0]));
      const por = (k, v) => { if (!mexeu.has(k)) o[k] = String(v); };
      // armadura trocada por outra: a marca de cabeça ou corpo era da antiga
      for (let n = 1; n <= 4; n++) if (o[`ARMADURA ${n}`] != null && f[`LOCAL ARMADURA ${n}`] && o[`ARMADURA ${n}`] !== f[`ARMADURA ${n}`]) o[`LOCAL ARMADURA ${n}`] = '';
      if (mexeu.has('TCO') || mexeu.has('FVO')) {
        const pv = 10 + 5 * Math.ceil((a.TCO + a.FVO) / 2);
        por('PONTOS DE VIDA', pv); por('PONTOS DE VIDA 1', pv); por('GRAVEMENTE FERIDO', Math.ceil(pv / 2)); por('RESISTÊNCIA A MORTE', a.TCO);
      }
      if (mexeu.has('EMP')) { por('HUMANIDADE', a.EMP * 10); por('HUMANIDADE TOTAL', a.EMP * 10); por('EMP TOTAL', a.EMP); }
      if (mexeu.has('SOR')) por('SOR TOTAL', a.SOR);
      if (perdaH || perdaE) {
        const total = parseInt(o['HUMANIDADE TOTAL'] != null ? o['HUMANIDADE TOTAL'] : f['HUMANIDADE TOTAL'], 10) || a.EMP * 10;
        o.HUMANIDADE = String(Math.max(0, total - perdaH));
        o['EMP TOTAL'] = String(Math.max(0, a.EMP - perdaE));
      }
    },
  });
})();
/* Geradores do mestre (Comunidade › Ferramentas › Geradores): o que é do Cyberpunk RED. Diz onde estão no Livro Básico
   as fichas prontas de inimigos, as tabelas de encontro e as da Arquitetura NET, e como um inimigo do livro vira ficha.
   Nada do livro vem no site: tudo sai do PDF do mestre na hora (scripts/geradores/ler.js e criacao/pdf.js). As fichas
   prontas do livro estão em inglês (perícias, armas, cyberware): o nome de cada perícia leva ao campo dela na ficha. */
(function () {
  if (!SISTEMAS.cpr) return;
  const norm = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  // [nome no livro, campo da ficha, atributo da perícia]; "sub": perícia com nome (língua, especialista local…), vai
  // pro 1º espaço livre e o que está entre parênteses vira o nome
  const PERICIAS = [
    [/^concentration|^concentra/, 'NVL 1 ATENÇÃO', 'FVO'], [/^conceal|^ocultar|^esconder/, 'NVL 2 ATENÇÃO', 'INT'], [/^lip ?reading|^leitura labial/, 'NVL 3 ATENÇÃO', 'INT'],
    [/^perception|^percep[cç][aã]o$/, 'NVL 4 ATENÇÃO', 'INT'], [/^tracking|^rastrear/, 'NVL 5 ATENÇÃO', 'INT'],
    [/^athletics|^atletismo/, 'NVL 6 CORPORAIS', 'DES'], [/^contortion|^contorcion/, 'NVL 7 CORPORAIS', 'DES'], [/^danc/, 'NVL 8 CORPORAIS', 'DES'],
    [/^endurance|^resist[eê]ncia$/, 'NVL 9 CORPORAIS', 'FVO'], [/^resist/, 'NVL 10 CORPORAIS', 'FVO'], [/^stealth|^furtiv/, 'NVL 11 CORPORAIS', 'DES'],
    [/^drive|^dirigir/, 'NVL 12 CONDUÇÃO', 'REF'], [/^pilot air|^pilotar.*a[eé]re/, 'NVL 13 CONDUÇÃO', 'REF'], [/^pilot sea|^pilotar.*mar/, 'NVL 14 CONDUÇÃO', 'REF'], [/^riding|^montar|^cavalgar/, 'NVL 15 CONDUÇÃO', 'REF'],
    [/^accounting|^contabil/, 'NVL 16 EDUCAÇÃO A', 'INT'], [/^animal|com animais/, 'NVL 17 EDUCAÇÃO A', 'INT'], [/^bureaucracy|^burocracia/, 'NVL 18 EDUCAÇÃO A', 'INT'],
    [/^business|^neg[oó]cios/, 'NVL 19 EDUCAÇÃO A', 'INT'], [/^composition|^composi/, 'NVL 20 EDUCAÇÃO A', 'INT'], [/^criminolog/, 'NVL 21 EDUCAÇÃO A', 'INT'],
    [/^cryptograph|^criptograf/, 'NVL 22 EDUCAÇÃO A', 'INT'], [/^deduc/, 'NVL 23 EDUCAÇÃO A', 'INT'], [/^education|^educa[cç][aã]o/, 'NVL 24 EDUCAÇÃO A', 'INT'],
    [/^gambl|^apostar|^jogos de azar/, 'NVL 25 EDUCAÇÃO A', 'INT'],
    [/^(language|linguagem|idioma).*(street|rua)/, 'NVL SUB IDIOMA DAS RUAS', 'INT'], [/^(language|linguagem|idioma)/, 'IDIOMA', 'INT', 'sub'],
    [/^library|^pesquisa (em )?bibliotec/, 'NVL 29 EDUCAÇÃO B', 'INT'], [/^(local expert|especialista local).*(your home|sua casa)/, 'NVL SUB SUA CASA', 'INT'],
    [/^(local expert|especialista local)/, 'ESPECIALISTA LOCAL', 'INT', 'sub'], [/^scien|^ci[eê]ncia/, 'CIÊNCIA', 'INT', 'sub'],
    [/^tactics|^t[aá]tica/, 'NVL 35 EDUCAÇÃO B', 'INT'], [/^wilderness|^sobreviv/, 'NVL 36 EDUCAÇÃO B', 'INT'],
    [/^brawling|^briga/, 'NVL 37 LUTA', 'DES'], [/^evasion|^evas[aã]o/, 'NVL 38 LUTA', 'DES'], [/^martial|^artes marciais/, 'NVL 39 LUTA', 'DES'], [/^melee|^armas? brancas?|^arma corpo/, 'NVL 40 LUTA', 'DES'],
    [/^acting|^atua[cç]/, 'NVL 41 PERFORMANCE', 'COOL'], [/^play instrument|^tocar instrumento/, 'INSTRUMENTO', 'TEC', 'sub'],
    [/^archery|^arco/, 'NVL 44 ARMAS A', 'REF'], [/^autofire|^disparo autom|^autom[aá]tic/, 'NVL 45 ARMAS A', 'REF'], [/^handgun|^armas? de uma m[aã]o|^armas? curtas?/, 'NVL 46 ARMAS A', 'REF'],
    [/^heavy weapon|^armas? pesadas?/, 'NVL 47 ARMAS B', 'REF'], [/^shoulder|^armas? de ombro|^fuzil/, 'NVL 48 ARMAS B', 'REF'],
    [/^brib|^subornar|^suborno/, 'NVL 49 SOCIAIS', 'COOL'], [/^conversation|^conversa/, 'NVL 50 SOCIAIS', 'EMP'], [/^human perception|^percep[cç][aã]o humana/, 'NVL 51 SOCIAIS', 'EMP'],
    [/^interrogat/, 'NVL 52 SOCIAIS', 'COOL'], [/^persuas/, 'NVL 53 SOCIAIS', 'COOL'], [/^personal grooming|^cuidados pessoais|^higiene/, 'NVL 54 SOCIAIS', 'COOL'],
    [/^streetwise|^malandragem/, 'NVL 55 SOCIAIS', 'COOL'], [/^trading|^negocia[cç]/, 'NVL 56 SOCIAIS', 'COOL'], [/^wardrobe|guarda roupa|roupa e estilo/, 'NVL 57 SOCIAIS', 'COOL'],
    [/^air vehicle|^tecnologia de ve[ií]culos? a[eé]re/, 'NVL 58 TÉCNICAS', 'TEC'], [/^basic tech|^tecnologia b[aá]sica/, 'NVL 59 TÉCNICAS', 'TEC'], [/^cybertech|^c[iy]bertec/, 'NVL 60 TÉCNICAS', 'TEC'],
    [/^demoli/, 'NVL 61 TÉCNICAS', 'TEC'], [/^electronic|^tecnologia el[eé]tr|^eletr[oô]nic/, 'NVL 62 TÉCNICAS', 'TEC'], [/^first aid|^primeiros socorros/, 'NVL 63 TÉCNICAS', 'TEC'],
    [/^forgery|^falsifica/, 'NVL 64 TÉCNICAS', 'TEC'], [/^land vehicle|^tecnologia de ve[ií]culos? terrestre/, 'NVL 65 TÉCNICAS', 'TEC'], [/^paint|^pintar|^desenh/, 'NVL 66 TÉCNICAS', 'TEC'],
    [/^paramedic|^param[eé]dic/, 'NVL 67 TÉCNICAS', 'TEC'], [/^photo|^fotograf/, 'NVL 68 TÉCNICAS', 'TEC'], [/^pick ?lock|^arrombar|^arrombamento/, 'NVL 69 TÉCNICAS', 'TEC'],
    [/^pick ?pocket|^furtar|^furto|^bater carteira/, 'NVL 70 TÉCNICAS', 'TEC'], [/^sea vehicle|^tecnologia de ve[ií]culos? mar/, 'NVL 71 TÉCNICAS', 'TEC'], [/^weapons? ?tech|^tecnologia de armas/, 'NVL 72 TÉCNICAS', 'TEC'],
  ];
  // a primeira "perícia" das fichas de tenente pra cima é a habilidade do Papel
  const HABILIDADES = [
    [/^interface/, 'Netrunner', 'Interface'], [/^combat awareness|^consci[eê]ncia de combate/, 'Solo', 'Consciência de Combate'],
    [/^moto|^fam[ií]lia/, 'Nômade', 'Moto'], [/^charismatic|^impacto carism/, 'Rockerboy', 'Impacto Carismático'], [/^backup|^refor[cç]o/, 'Policial', 'Reforço'],
    [/^teamwork|^trabalho em equipe/, 'Executivo', 'Trabalho em Equipe'], [/^maker|^inventor|^fabricar/, 'Techie', 'Inventor'], [/^medicine|^medicina/, 'Medtech', 'Medicina'],
    [/^credibility|^credibilidade/, 'Mídia', 'Credibilidade'], [/^operator|^opera(dor|[cç][aã]o)/, 'Fixer', 'Operador'],
  ];
  // onde cada cyberware cai na ficha (o resto do "Cyberware & Special Equipment" é equipamento)
  const CYBER = [
    [/neural link|link neural|interface plug|plugs? de interface|chipware|kerenzikov|sandevistan|pain editor|tactile boost/i, 'EQUIPAMENTO NEURAL', 5, 'CAIXA DE SELEÇÃO EQUIPAMENTO NEURAL'],
    [/cyberaudio|ciber[aá]udio|amplified hearing|level damp|internal agent|homing tracer|voice stress|bug detector|radar detector/i, 'CIBERÁUDIO', 3, 'CAIXA DE SELEÇÃO CIBERÁUDIO'],
    [/cybereye|ciberolho|ciber[oó]ptic|targeting scope|tele ?optic|micro ?optic|low.?light|anti.?dazzle|image enhance/i, 'CIBERÓPTICO DIREITO', 3, 'CAIXA DE SELEÇÃO CIBERÓPTICO DIREITO'],
    [/cyberarm|ciberbra[cç]o|wolvers|rippers|scratchers|big knucks|popup|tool hand|grapple hand|superchrome/i, 'CIBERBRAÇO DIREITO', 4, 'CAIXA DE SELEÇÃO CIBERBRAÇO DIREITO'],
    [/cyberleg|ciberperna|jump booster|talon foot|grip foot/i, 'CIBERPERNA DIREITA', 3, 'CAIXA DE SELEÇÃO CIBERPERNA DIREITA'],
    [/subdermal armor|armadura subd|skin ?weave|body plating|hidden holster|subdermal pocket/i, 'CYBERWARE EXTERNO', 7],
    [/techhair|light tattoo|chemskin|biomonitor|skinwatch|shift tacts|cibermoda/i, 'CIBERMODA', 7],
    [/cybersnake|nasal filter|toxin binder|grafted muscle|bone lace|gills|independent air|vampyres|enhanced antibod|contraceptive|sonar|cyberware interno/i, 'CYBERWARE INTERNO', 7],
  ];
  const NIVEIS = {
    mook: { nome: 'Capangas', um: 'Capanga', porPlayer: 1 },
    tenente: { nome: 'Tenentes', um: 'Tenente', porPlayer: 1 / 2 },
    minichefe: { nome: 'Minichefes', um: 'Minichefe', porPlayer: 1 / 3 },
    chefe: { nome: 'Chefe', um: 'Chefe', total: 1 },
  };
  // separa por vírgula sem quebrar o que está entre parênteses: "Cyberarm x2 (Popup SMG, Wolvers), Cybersnake"
  function itensDe(t) {
    const out = []; let nivel = 0, atual = '';
    for (const c of String(t || '')) {
      if (c === '(') nivel++; else if (c === ')') nivel = Math.max(0, nivel - 1);
      if (c === ',' && !nivel) { if (atual.trim()) out.push(atual.trim()); atual = ''; } else atual += c;
    }
    if (atual.trim()) out.push(atual.trim());
    return out;
  }
  const titulo = (t) => String(t || '').replace(/\s+/g, ' ').trim().replace(/(^|\s)(\S)/g, (m, a, b) => a + b.toUpperCase());
  const NATIVO = { native: 'Nativa', nativa: 'Nativa', nativo: 'Nativa' };
  // a perícia do livro → { campo, atr, nome? } (nome: o que vai no campo do nome, nas perícias com nome)
  function pericia(nomeLivro) {
    const n = norm(nomeLivro), dentro = (/\(([^)]*)\)/.exec(nomeLivro) || [])[1] || '';
    const p = PERICIAS.find(([re]) => re.test(n));
    if (p) return { campo: p[1], atr: p[2], sub: !!p[3], nome: NATIVO[norm(dentro)] || dentro.trim() };
    const cr = SISTEMAS.cpr.criacao && SISTEMAS.cpr.criacao.porOpcao;
    const campo = cr && cr.pericia ? cr.pericia(nomeLivro) : null;
    const achado = campo && PERICIAS.find((x) => x[1] === campo);
    return achado ? { campo, atr: achado[2] } : null;
  }
  // um inimigo do livro (npcsDasPaginas) → os dados de uma ficha
  function ficha(npc, nomeFicha) {
    const s = npc.stats || {}, d = {};
    const v = (x) => (x == null ? '' : String(x));
    Object.assign(d, { NOME: nomeFicha || titulo(npc.nome), INT: v(s.INT), REF: v(s.REF), DES: v(s.DES), TEC: v(s.TEC), COOL: v(s.COOL), FVO: v(s.FVO),
      SOR: v(s.SOR), 'SOR TOTAL': v(s.SOR), MOV: v(s.MOV), TCO: v(s.TCO), EMP: v(s.EMP), 'EMP TOTAL': v(s.EMP),
      HUMANIDADE: s.EMP != null ? String(s.EMP * 10) : '', 'HUMANIDADE TOTAL': s.EMP != null ? String(s.EMP * 10) : '',
      'PONTOS DE VIDA': v(npc.hp), 'PONTOS DE VIDA 1': v(npc.hp), 'GRAVEMENTE FERIDO': v(npc.ferido), 'RESISTÊNCIA A MORTE': v(npc.morte) });
    // armadura: o livro dá uma só pra cabeça e corpo
    const a = npc.armadura || {}, pen = npc.penalidade ? `-${npc.penalidade}` : '';
    let na = 0;
    if (a.corpo != null) { na++; Object.assign(d, { [`ARMADURA ${na}`]: `Corpo — ${a.tipo || 'armadura'}`, [`PB ${na}`]: String(a.corpo), [`PENALIDADE ${na}`]: pen }); }
    if (a.cabeca != null) { na++; Object.assign(d, { [`ARMADURA ${na}`]: `Cabeça — ${a.tipo || 'armadura'}`, [`PB ${na}`]: String(a.cabeca), [`PENALIDADE ${na}`]: pen }); }
    (npc.armas || []).slice(0, 6).forEach(([nome, dano], i) => { d[`ARMA ${i + 1}`] = nome; d[`DANO ${i + 1}`] = dano; });
    // perícias: o livro dá a base (atributo + nível); a ficha guarda o nível
    const subs = {}, fora = [];
    for (const [nome, base] of npc.pericias || []) {
      const hab = HABILIDADES.find(([re]) => re.test(norm(nome)));
      if (hab) { Object.assign(d, { PAPEL: hab[1], 'HABILIDADE DO PAPEL': hab[2], NIVEL: String(base) }); continue; }
      const p = pericia(nome);
      if (!p) { fora.push(`${nome} ${base}`); continue; }
      const nivel = String(Math.max(0, base - (s[p.atr] || 0)));
      if (p.sub) {
        const k = (subs[p.campo] = (subs[p.campo] || 0) + 1);
        if (k > 2) { fora.push(`${nome} ${base}`); continue; }
        d[`${p.campo} ${k}`] = p.nome || nome; d[`NVL SUB ${p.campo} ${k}`] = nivel;
      } else d[p.campo] = nivel;
    }
    // cyberware e equipamento
    const conta = {}, equip = [];
    for (const item of itensDe(npc.equipamento)) {
      const c = CYBER.find(([re]) => re.test(item));
      if (!c) { equip.push(item); continue; }
      const k = (conta[c[1]] = (conta[c[1]] || 0) + 1);
      if (k > c[2]) { equip.push(item); continue; }
      d[`${c[1]} ${k}`] = item;
      if (c[3]) d[c[3]] = true;
    }
    equip.slice(0, 19).forEach((e, i) => { d[`EQUIPAMENTO ${i + 1}`] = e; });
    const nivel = NIVEIS[npc.nivel];
    d.NOTAS = [nivel ? nivel.um : '', npc.pag ? `Ficha pronta do livro, pág. ${npc.pag}` : '', npc.programas ? `Programas do cyberdeck: ${npc.programas}` : '',
      fora.length ? `Perícias: ${fora.join(', ')}` : '', equip.length > 19 ? `Equipamento: ${equip.slice(19).join(', ')}` : ''].filter(Boolean).join('\n');
    return d;
  }
  SISTEMAS.cpr.geradores = {
    livro: 'red', // o Livro Básico (o que tem as páginas abaixo); sem ele, o livro escolhido na Criação rápida
    inimigos: { de: 412, ate: 416 }, // fichas prontas de inimigos
    encontros: { de: 417, ate: 425 }, // tabelas de encontro (d100)
    net: { pag: 211 }, // Arquitetura NET: a tabela do lobby (1d6) e a dos outros andares (3d6, uma coluna por dificuldade)
    niveis: NIVEIS,
    ficha,
    itensDe,
  };
})();
/* Ficha rápida do mestre (Comunidade › Mestre › Fichas e Combate): o que é do Cyberpunk RED. Tira dos dados da ficha
   completa só o que o mestre usa na hora. A janela é de scripts/comunidade/ficha-rapida.js. Aqui nada é gravado. */
(function () {
  if (!SISTEMAS.cpr) return;
  const n = (x) => { const v = parseInt(x, 10); return isNaN(v) ? null : v; };
  // [campo do nível na ficha, nome curto, atributo]
  const PERICIAS = [
    ['NVL 1 ATENÇÃO', 'Concentração', 'FVO'], ['NVL 2 ATENÇÃO', 'Ocultar objeto', 'INT'], ['NVL 3 ATENÇÃO', 'Leitura labial', 'INT'], ['NVL 4 ATENÇÃO', 'Percepção', 'INT'], ['NVL 5 ATENÇÃO', 'Rastrear', 'INT'],
    ['NVL 6 CORPORAIS', 'Atletismo', 'DES'], ['NVL 7 CORPORAIS', 'Contorcionismo', 'DES'], ['NVL 8 CORPORAIS', 'Dança', 'DES'], ['NVL 9 CORPORAIS', 'Resistência', 'FVO'], ['NVL 10 CORPORAIS', 'Resistir a drogas', 'FVO'], ['NVL 11 CORPORAIS', 'Furtividade', 'DES'],
    ['NVL 12 CONDUÇÃO', 'Dirigir', 'REF'], ['NVL 13 CONDUÇÃO', 'Pilotar (ar)', 'REF'], ['NVL 14 CONDUÇÃO', 'Pilotar (mar)', 'REF'], ['NVL 15 CONDUÇÃO', 'Montar', 'REF'],
    ['NVL 16 EDUCAÇÃO A', 'Contabilidade', 'INT'], ['NVL 17 EDUCAÇÃO A', 'Lidar com animais', 'INT'], ['NVL 18 EDUCAÇÃO A', 'Burocracia', 'INT'], ['NVL 19 EDUCAÇÃO A', 'Negócios', 'INT'], ['NVL 20 EDUCAÇÃO A', 'Composição', 'INT'],
    ['NVL 21 EDUCAÇÃO A', 'Criminologia', 'INT'], ['NVL 22 EDUCAÇÃO A', 'Criptografia', 'INT'], ['NVL 23 EDUCAÇÃO A', 'Dedução', 'INT'], ['NVL 24 EDUCAÇÃO A', 'Educação', 'INT'], ['NVL 25 EDUCAÇÃO A', 'Apostar', 'INT'],
    ['NVL SUB IDIOMA DAS RUAS', 'Idioma das ruas', 'INT'], ['NVL SUB IDIOMA 1', 'Idioma', 'INT', 'IDIOMA 1'], ['NVL SUB IDIOMA 2', 'Idioma', 'INT', 'IDIOMA 2'],
    ['NVL 29 EDUCAÇÃO B', 'Pesquisa', 'INT'], ['NVL SUB SUA CASA', 'Sua casa', 'INT'], ['NVL SUB ESPECIALISTA LOCAL 1', 'Especialista local', 'INT', 'ESPECIALISTA LOCAL 1'], ['NVL SUB ESPECIALISTA LOCAL 2', 'Especialista local', 'INT', 'ESPECIALISTA LOCAL 2'],
    ['NVL SUB CIÊNCIA 1', 'Ciência', 'INT', 'CIÊNCIA 1'], ['NVL SUB CIÊNCIA 2', 'Ciência', 'INT', 'CIÊNCIA 2'], ['NVL 35 EDUCAÇÃO B', 'Tática', 'INT'], ['NVL 36 EDUCAÇÃO B', 'Sobrevivência', 'INT'],
    ['NVL 37 LUTA', 'Briga', 'DES'], ['NVL 38 LUTA', 'Evasão', 'DES'], ['NVL 39 LUTA', 'Artes marciais', 'DES'], ['NVL 40 LUTA', 'Armas brancas', 'DES'],
    ['NVL 41 PERFORMANCE', 'Atuação', 'COOL'], ['NVL SUB INSTRUMENTO 1', 'Instrumento', 'TEC', 'INSTRUMENTO 1'], ['NVL SUB INSTRUMENTO 2', 'Instrumento', 'TEC', 'INSTRUMENTO 2'],
    ['NVL 44 ARMAS A', 'Arco', 'REF'], ['NVL 45 ARMAS A', 'Automática', 'REF'], ['NVL 46 ARMAS A', 'Armas curtas', 'REF'], ['NVL 47 ARMAS B', 'Armas pesadas', 'REF'], ['NVL 48 ARMAS B', 'Armas de ombro', 'REF'],
    ['NVL 49 SOCIAIS', 'Suborno', 'COOL'], ['NVL 50 SOCIAIS', 'Conversação', 'EMP'], ['NVL 51 SOCIAIS', 'Percepção humana', 'EMP'], ['NVL 52 SOCIAIS', 'Interrogatório', 'COOL'], ['NVL 53 SOCIAIS', 'Persuasão', 'COOL'],
    ['NVL 54 SOCIAIS', 'Cuidados pessoais', 'COOL'], ['NVL 55 SOCIAIS', 'Malandragem', 'COOL'], ['NVL 56 SOCIAIS', 'Negociação', 'COOL'], ['NVL 57 SOCIAIS', 'Roupa e estilo', 'COOL'],
    ['NVL 58 TÉCNICAS', 'Téc. aérea', 'TEC'], ['NVL 59 TÉCNICAS', 'Téc. básica', 'TEC'], ['NVL 60 TÉCNICAS', 'Cibertecnologia', 'TEC'], ['NVL 61 TÉCNICAS', 'Demolições', 'TEC'], ['NVL 62 TÉCNICAS', 'Eletrônica', 'TEC'], ['NVL 63 TÉCNICAS', 'Primeiros socorros', 'TEC'],
    ['NVL 64 TÉCNICAS', 'Falsificação', 'TEC'], ['NVL 65 TÉCNICAS', 'Téc. terrestre', 'TEC'], ['NVL 66 TÉCNICAS', 'Pintar e desenhar', 'TEC'], ['NVL 67 TÉCNICAS', 'Paramédico', 'TEC'], ['NVL 68 TÉCNICAS', 'Fotografia', 'TEC'],
    ['NVL 69 TÉCNICAS', 'Arrombamento', 'TEC'], ['NVL 70 TÉCNICAS', 'Furto', 'TEC'], ['NVL 71 TÉCNICAS', 'Téc. marítima', 'TEC'], ['NVL 72 TÉCNICAS', 'Téc. de armas', 'TEC'],
  ];
  // o número que soma na perícia: a EMP usa o valor atual, que cai com a Humanidade (chave "EMP TOTAL", ver ficha.js)
  const ATRIBUTOS = [['INT', 'INT'], ['REF', 'REF'], ['DES', 'DES'], ['TEC', 'TEC'], ['CAR', 'COOL'], ['VON', 'FVO'], ['SOR', 'SOR'], ['MOV', 'MOV'], ['BODY', 'TCO'], ['EMP', 'EMP TOTAL']];
  const atr = (d, k) => n(d[k === 'EMP' ? 'EMP TOTAL' : k]) || 0;
  // com que perícia cada arma ataca, pelo nome (as fichas prontas do livro vêm em inglês). Sem palpite certo, fica sem bônus
  const ARMAS = [
    [/lan[cç]a|granad|grenade|rocket|foguete|launcher|flame|pesad[ao] de apoio|metralhadora pesada/i, 'NVL 47 ARMAS B'],
    [/escopeta|espingarda|shotgun|fuzil|rifle|sniper|carabina/i, 'NVL 48 ARMAS B'],
    [/pistola|revolver|rev[oó]lver|pistol|submetralhadora|smg|handgun/i, 'NVL 46 ARMAS A'],
    [/\barco\b|besta|crossbow|\bbow\b/i, 'NVL 44 ARMAS A'],
    [/faca|l[aâ]mina|espada|katana|machado|taco|cassetete|bast[aã]o|chave|porrete|martelo|garra|melee|knife|sword|blade|baton|rippers|wolvers|scratchers|branca/i, 'NVL 40 LUTA'],
    [/soco|punho|briga|brawl|fist/i, 'NVL 37 LUTA'],
  ];
  const CYBER = ['EQUIPAMENTO NEURAL', 'CIBERÁUDIO', 'CIBERÓPTICO DIREITO', 'CIBERÓPTICO ESQUERDO', 'CIBERBRAÇO DIREITO', 'CIBERBRAÇO ESQUERDO', 'CIBERPERNA DIREITA', 'CIBERPERNA ESQUERDA', 'CYBERWARE INTERNO', 'CYBERWARE EXTERNO', 'BORGWARE', 'CIBERMODA'];
  const lista = (d, campo, ate) => Array.from({ length: ate }, (_, i) => String(d[`${campo} ${i + 1}`] || '').trim()).filter(Boolean);

  SISTEMAS.cpr.fichaRapida = {
    vida: 'PONTOS DE VIDA', // o campo que os botões de mais e menos mudam
    resumo(d) {
      d = d || {};
      const nivel = (campo) => n(d[campo]);
      const pericias = PERICIAS.map(([campo, nome, a, sub]) => ({ campo, nome: (sub && String(d[sub] || '').trim()) || nome, nivel: nivel(campo) || 0, total: (nivel(campo) || 0) + atr(d, a) }))
        .filter((p) => p.nivel > 0).sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome));
      const ataques = [1, 2, 3, 4, 5, 6].map((i) => {
        const nome = String(d[`ARMA ${i}`] || '').trim(); if (!nome) return null;
        const campo = (ARMAS.find(([re]) => re.test(nome)) || [])[1], p = campo && PERICIAS.find(([c]) => c === campo);
        return { nome, dano: String(d[`DANO ${i}`] || '').trim(), bonus: p && atr(d, p[2]) ? atr(d, p[2]) + (nivel(campo) || 0) : null };
      }).filter(Boolean);
      const arm = [1, 2, 3, 4].map((i) => ({ pb: n(d[`PB ${i}`]), cabeca: localDaArmadura(d, i).cabeca })).filter((a) => a.pb != null);
      const cab = arm.find((a) => a.cabeca), corpo = arm.find((a) => !a.cabeca);
      const pv = n(d['PONTOS DE VIDA']), max = n(d['PONTOS DE VIDA 1']);
      return {
        pv, max, ferido: n(d['GRAVEMENTE FERIDO']) != null ? n(d['GRAVEMENTE FERIDO']) : max != null ? Math.ceil(max / 2) : null,
        caixas: [['PB cabeça', cab && cab.pb], ['PB corpo', corpo && corpo.pb], ['Resist. morte', n(d['RESISTÊNCIA A MORTE'])]],
        atributos: ATRIBUTOS.map(([nome, k]) => [nome, n(d[k])]),
        ataques, pericias,
        extra: [...new Set([...CYBER.flatMap((c) => lista(d, c, 7)), ...lista(d, 'EQUIPAMENTO', 19)])],
      };
    },
  };
})();
/* ================= a ficha do sistema aberto =================
   As abas 1–3 são as páginas de ficha do sistema (SISTEMA.paginas); 4–6 são Anotações, História e Livros,
   iguais pra todos. montarFicha() põe na página as do sistema aberto (do <template id="paginas-<id>">),
   completa com vagas vazias e escondidas as que ele não usa — assim Anotações continua sendo a página 3
   (contando do 0) pra todo mundo — e chama a ficha do sistema pra montar os campos. */
const PAGINAS_FICHA = 3;
const PAGINA_QUADRO = 4, PAGINA_LIVROS = 5;
const FICHA = SISTEMA.ficha || {};

function montarFicha(dados) {
  const stage = $('#stage'), comuns = stage.querySelector('.scaler'); // a primeira página comum (Anotações)
  const t = document.getElementById('paginas-' + SISTEMA.id);
  if (t) stage.insertBefore(t.content, comuns);
  for (let i = SISTEMA.paginas.length; i < PAGINAS_FICHA; i++) {
    const vaga = el('div', 'scaler sem-pagina'); vaga.dataset.sheet = i; vaga.hidden = true;
    vaga.append(el('section', 'sheet'));
    stage.insertBefore(vaga, comuns);
  }
  document.querySelectorAll('template[id^="paginas-"]').forEach((x) => x.remove());
  // .sk-ficha: as folhas de ficha de verdade (quem precisa achar "a ficha", seja de que sistema for)
  stage.querySelectorAll(':scope > .scaler:not(.sem-pagina) > .sheet').forEach((sh, i) => { if (i < SISTEMA.paginas.length) sh.classList.add('sk-ficha'); });
  if (FICHA.montar) FICHA.montar(dados || {});
}
// página de ficha que o sistema aberto não usa
const paginaSemUso = (i) => i < PAGINAS_FICHA && i >= SISTEMA.paginas.length;
// valores calculados (no Cyberpunk RED: o ATR e a BASE das perícias)
function recalc() { if (FICHA.recalcular) FICHA.recalcular(); }
/* ================= celular em pé (tela estreita) =================
   Em pé a ficha continua sendo o desenho do PDF, com zoom livre (ver nucleo/nitidez.js). O modo
   celular (classe body.mob) só ajusta barra, menu, anotações e livros pra tela estreita. */
const MOB_MAX = 760;               // largura (px) a partir da qual vira modo celular
let mobOn = false;

function setMob(on) {
  if (on === mobOn) return;
  mobOn = on;
  document.body.classList.toggle('mob', on);
  if (window.__renderBadges) window.__renderBadges();
  applyScale();
}
// em pé: tela estreita e o celular NÃO está deitado (o teclado aberto não troca o layout)
const wantMob = () => window.innerWidth <= MOB_MAX && !phoneLandscape() && !(matchMedia('(pointer: fine)').matches && !matchMedia('(pointer: coarse)').matches);

/* ================= aviso de que parou de salvar (memória do navegador cheia) =================
   A ficha, as anotações, o quadro e as marcações dos livros dividem uns 5 MB do navegador. Quando uma gravação falha, a
   faixa aparece embaixo da barra e fica até tudo voltar a salvar, com o botão de baixar a cópia de segurança do que está
   na tela. Quem grava só conta o que houve: avisoCheio(oque, erro, repetir) quando falhou, avisoCheio(oque, null) quando
   salvou. Assim que uma gravação volta a caber, as outras que tinham falhado são repetidas (repetir). */
const avisoCheio = (() => {
  const falhas = new Map(); // o que não está salvando -> { cheio, repetir }
  let faixa = null, baixada = '';
  const memoriaCheia = (e) => e === true || !!e && (/quota/i.test(e.name || '') || e.code === 22);

  // o arquivo sai da tela, não do navegador: lá só tem o que coube
  function baixar() {
    const resto = [...falhas.keys()].some((k) => k !== 'a ficha guardada');
    try {
      if (falhas.has('a ficha guardada') && comGuardada()) { const f = collect(); baixarArquivo(nomeArquivo(SISTEMA.id, f, 'ficha'), backupSoFicha(f)); }
      if (resto) { const b = montarBackup(); baixarArquivo(nomeArquivo(SISTEMA.id, b.ficha), b); }
      baixada = 'Cópia baixada às ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    } catch (e) { console.error(e); baixada = 'A cópia não baixou'; }
    pintar();
  }
  function montar() {
    faixa = el('div', 'av-cheio', '<b class="av-cheio-tit"></b><span class="av-cheio-txt"></span><button type="button"></button>');
    faixa.setAttribute('role', 'alert');
    faixa.querySelector('button').addEventListener('click', baixar);
    $('.toolbar').after(faixa);
    addEventListener('resize', encostar);
  }
  const encostar = () => faixa.style.setProperty('--av-topo', $('.toolbar').offsetHeight + 'px');
  const por = (s, t) => { const e = faixa.querySelector(s); if (e.textContent !== t) e.textContent = t; }; // igual não troca: o leitor de tela repetiria
  function pintar() {
    if (!falhas.size) { baixada = ''; if (faixa) faixa.hidden = true; return; }
    if (!faixa) montar();
    const nomes = [...falhas.keys()], lista = nomes.length > 1 ? `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}` : nomes[0];
    const varios = nomes.length > 1 || nomes[0].startsWith('as ');
    por('b', `${lista[0].toUpperCase()}${lista.slice(1)} não ${varios ? 'estão' : 'está'} salvando`);
    por('span', baixada.startsWith('Cópia') ? `${baixada}. O que você mudar depois não entra nela.`
      : baixada ? `${baixada}. Tente de novo antes de fechar o Sketcher.`
      : [...falhas.values()].some((f) => f.cheio) ? 'A memória deste navegador encheu. Baixe a cópia e depois apague fotos das Anotações ou do quadro.'
      : 'Este navegador não deixou guardar. Baixe a cópia antes de fechar o Sketcher.');
    por('button', baixada ? 'Baixar de novo' : 'Baixar cópia');
    faixa.hidden = false;
    encostar();
  }
  return (oque, erro, repetir) => {
    if (erro) falhas.set(oque, { cheio: memoriaCheia(erro), repetir });
    else {
      falhas.delete(oque);
      for (const f of [...falhas.values()]) if (f.repetir) f.repetir();
    }
    pintar();
  };
})();
window.avisoCheio = avisoCheio;
/* ================= persistência ================= */
const KEY = chaveLocal('ficha');
let fields = [];
const status = $('#savestatus');
let saveTimer = null;
let savedExtra = {}; // chaves salvas que não têm campo na tela (ex.: versões antigas) — continuam no salvamento

// os campos da ficha na tela (todo elemento com data-f); a ficha do sistema chama de novo quando refaz os campos
function lerCampos() { fields = Array.from(document.querySelectorAll('[data-f]')); }
function collect() {
  const data = Object.assign({}, savedExtra);
  delete data.__img;
  for (const f of fields) data[f.dataset.f] = f.type === 'checkbox' ? f.checked : f.value;
  const img = $('#portrait-img');
  if (img && img.src && img.src.startsWith('data:')) data.__img = img.src;
  return data;
}

// ----- a mesma ficha em outra aba deste navegador -----
// A ficha guardada é uma só pra todas as abas, e cada aba salva a ficha inteira da tela dela. Por isso cada uma lembra
// `vista` (o que estava guardado quando olhou pela última vez) e `naTela` (os campos dela nessa hora): o que mudou no
// guardado e não mudou aqui veio de outra aba e entra na tela, em vez de ser apagado pelo próximo salvamento.
// Duas abas que salvam no mesmo instante podem não ver a gravação uma da outra: por isso cada uma lembra também o que acabou
// de salvar (`recentes`). Se logo depois a outra trouxer o valor de antes, ela ainda não tinha visto: fica o daqui, salvo de novo.
let vista = null, naTela = {}, recentes = {};
const RECENTE = 3000;
function igualCampo(x, y) {
  const n = (v) => (v === undefined || v === null || v === false ? '' : v);
  return n(x) === n(y) || JSON.stringify(n(x)) === JSON.stringify(n(y));
}
function guardada() { try { return localStorage.getItem(KEY); } catch { return null; } }
function marcarVista(texto) { vista = texto; naTela = collect(); }
function marcarRecentes(tela) {
  const t = Date.now();
  for (const k of new Set([...Object.keys(tela), ...Object.keys(naTela)])) {
    if (igualCampo(tela[k], naTela[k])) continue;
    const r = recentes[k];
    if (r && r.repetida) delete recentes[k]; // só uma vez, pra duas abas nunca ficarem trocando
    else recentes[k] = { t, de: [...(r && t - r.t < RECENTE ? r.de : []), naTela[k]] };
  }
}
// devolve true se ficou algo daqui que o guardado perdeu (falta salvar de novo)
function juntarOutraAba(texto) {
  if (texto === vista) return false;
  let la, antes;
  try { la = JSON.parse(texto) || {}; antes = JSON.parse(vista) || {}; } catch { return false; /* corrompido */ }
  const tela = collect(), t = Date.now();
  const mudaram = [...new Set([...Object.keys(antes), ...Object.keys(la)])]
    .filter((k) => !igualCampo(antes[k], la[k]) && igualCampo(tela[k], naTela[k]) && !igualCampo(la[k], tela[k]));
  const naoViu = texto === null ? [] : mudaram.filter((k) => recentes[k] && t - recentes[k].t < RECENTE && recentes[k].de.some((v) => igualCampo(v, la[k])));
  const vieram = mudaram.filter((k) => !naoViu.includes(k));
  vista = texto;
  if (vieram.length) {
    window.__fichaAplicar(la, vieram);
    const agora = collect();
    for (const k of vieram) naTela[k] = agora[k];
  }
  for (const k of naoViu) { naTela[k] = la[k]; recentes[k] = { t: 0, repetida: true }; } // volta a contar como mudança desta aba
  return naoViu.length > 0;
}
window.addEventListener('storage', (e) => {
  if ((e.key !== KEY && e.key !== null) || window.__fichaRemota || window.__gravandoBackup) return; // (com outra ficha na tela, a volta lê a atual)
  const texto = guardada();
  if ((texto !== null || e.newValue === null) && juntarOutraAba(texto)) save(); // null: a outra aba limpou a ficha
});

function save() {
  if (window.__gravandoBackup) return; // um arquivo acabou de ser carregado: a página vai recarregar com ele
  if (window.__fichaRemota) { status.textContent = window.__fichaRemota.salvou(collect()) || 'Salvo na ficha do player'; return; }
  try {
    const la = guardada();
    if (la !== null) juntarOutraAba(la);
    const tela = collect(), texto = JSON.stringify(tela);
    localStorage.setItem(KEY, texto);
    marcarRecentes(tela);
    marcarVista(texto);
    const h = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    status.textContent = `Salvo automaticamente às ${h}`;
    avisoCheio('a ficha', null);
    if (window.__fichaSalvouLocal) window.__fichaSalvouLocal();
  } catch (e) {
    status.textContent = 'Não consegui salvar (armazenamento cheio?)';
    avisoCheio('a ficha', e);
  }
}
function scheduleSave() {
  clearTimeout(saveTimer);
  status.textContent = 'Salvando…';
  saveTimer = setTimeout(() => { saveTimer = null; save(); }, 400);
}
// salva na hora o que foi digitado agora há pouco (sem nada esperando, não faz nada)
function salvarPendente() {
  if (saveTimer === null) return;
  clearTimeout(saveTimer); saveTimer = null;
  save();
}
// a ficha salva neste navegador (null se não tem)
function lerSalvo() {
  try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; /* corrompido */ }
}
function load(data = lerSalvo()) {
  if (!data) { marcarVista(guardada()); return; }
  // antes as notas do equipamento (pág. 2) e as das armas (pág. 1) dividiam a chave "NOTAS n": agora cada uma tem a sua
  for (let i = 1; i <= 19; i++) {
    const nk = `NOTAS EQUIPAMENTO ${i}`;
    if (data[nk] === undefined && data[`NOTAS ${i}`] !== undefined) data[nk] = data[`NOTAS ${i}`];
  }
  savedExtra = data;
  for (const f of fields) {
    const v = data[f.dataset.f];
    if (v === undefined) continue;
    if (f.type === 'checkbox') f.checked = !!v; else f.value = v;
  }
  if (data.__img && $('#portrait-img')) {
    $('#portrait-img').src = data.__img;
    $('#portrait').classList.add('hasimg');
  }
  marcarVista(guardada());
  status.textContent = 'Ficha carregada — salva automaticamente neste navegador';
}

// põe na tela os dados de outra ficha (a do player, quando o mestre abre) ou volta pra ficha deste aparelho
window.__fichaColetar = () => collect();
window.__fichaAplicar = (data, chaves) => {
  data = data || {};
  const so = chaves ? new Set(chaves) : null;
  // ficha de sistema que monta os campos a partir dos próprios dados (FICHA.remontar) refaz os campos antes
  if (FICHA.remontar && (!so || so.has('__layout'))) { FICHA.remontar(data); lerCampos(); }
  if (!so) savedExtra = Object.assign({}, data);
  else for (const k of so) { if (data[k] === undefined) delete savedExtra[k]; else savedExtra[k] = data[k]; }
  for (const f of fields) {
    const k = f.dataset.f;
    if (so && !so.has(k)) continue;
    const v = data[k];
    if (f.type === 'checkbox') f.checked = !!v; else f.value = v == null ? '' : v;
  }
  if ((!so || so.has('__img')) && $('#portrait-img')) {
    const img = $('#portrait-img');
    if (data.__img) { img.src = data.__img; $('#portrait').classList.add('hasimg'); }
    else { img.removeAttribute('src'); $('#portrait').classList.remove('hasimg'); }
  }
  recalc();
  if (window.__renderBadges) window.__renderBadges();
};
window.__fichaLocal = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null') || {}; } catch { return {}; } };
window.__fichaVoltarLocal = () => { window.__fichaAplicar(window.__fichaLocal()); marcarVista(guardada()); status.textContent = 'Ficha deste aparelho'; };

/* ================= tecla Esc: fecha só o que está por cima =================
   Cada parte que abre alguma coisa por cima da página (menu, gaveta, balão, painel…) se registra com
   aoEsc(prioridade, fechar): `fechar` fecha e devolve true se havia algo aberto. Um Esc fecha só a
   camada de maior prioridade que estava aberta. Janelas modais (confirmar, janelas do dossiê, janelas da
   Comunidade) tratam o próprio Esc e marcam o evento, então nada por baixo fecha junto.
   Prioridades: 80 janela de página salva · 70 modo de vincular · 60 balões da Comunidade (sino, conta)
   · 55 painel Ferramentas · 50 controles de zoom · 45 quadro (seleção, tela cheia) · 40 menu · 30 gaveta do leitor. */
const camadasEsc = [];
function aoEsc(prioridade, fechar) {
  camadasEsc.push({ prioridade, fechar });
  camadasEsc.sort((a, b) => b.prioridade - a.prioridade);
}
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || e.defaultPrevented) return;
  for (const c of camadasEsc) if (c.fechar()) { e.preventDefault(); return; }
});
// ---------- moldura de folha: linha fina com cantos cortados e degraus no meio, como as páginas da ficha ----------
// criarMoldura() devolve { svg, seguir(el) }: o <svg class="sk-moldura"> se redesenha no tamanho de el.
// Usada pela folha da Comunidade e pela tela de escolha de RPG.
function criarMoldura() {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg'), path = document.createElementNS(NS, 'path');
  svg.setAttribute('class', 'sk-moldura'); svg.setAttribute('aria-hidden', 'true'); svg.append(path);
  function desenhar(W, H) {
    if (!W || !H) return;
    const p = matchMedia('(max-width:640px)').matches;
    const c = p ? 12 : 18, d = p ? 4 : 6, e = 1, w = W - 2 * e, h = H - 2 * e; // corte, degrau, meia linha
    const m = Math.round(w * 0.5), n = Math.round(h * 0.5);
    const pts = [[0, d + c], [c, d], [m - d, d], [m, 0], [w - d - c, 0], [w - d, c], [w - d, n - d], [w, n], [w, h - d - c], [w - c, h - d],
      [m + d, h - d], [m, h], [d + c, h], [d, h - c], [d, n + d], [0, n]];
    path.setAttribute('d', 'M' + pts.map(([x, y]) => `${x + e} ${y + e}`).join(' L') + ' Z');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('width', W); svg.setAttribute('height', H);
  }
  const ro = new ResizeObserver((es) => { for (const en of es) { const r = en.target.getBoundingClientRect(); desenhar(Math.round(r.width), Math.round(r.height)); } });
  let alvo = null;
  return { svg, seguir(el) { if (alvo) ro.unobserve(alvo); alvo = el; ro.observe(el); } };
}
// ---------- cor do site (a "vermelha" da ficha: linhas, faixas, botões) ----------
// Escolhida no menu da conta → Aparência; fica neste navegador e vai junto no backup.
const COR_PADRAO = '#cf2b21';
const CORES_SITE = [['#cf2b21', 'Vermelho padrão'], ['#f2a900', 'Amarelo'], ['#e06c1f', 'Laranja'], ['#21a0cf', 'Azul'],
  ['#1fb8a6', 'Ciano'], ['#3fae5a', 'Verde'], ['#9b59cf', 'Roxo'], ['#e0457a', 'Rosa']];
const THEME_KEY = 'cpr-tema-v2'; // nova chave: ignora a cor azul salva antes, e abre no vermelho padrão da ficha
const corDaFicha = () => getComputedStyle(document.documentElement).getPropertyValue('--red').trim() || COR_PADRAO;
function darker(hex) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.max(0, Math.round(v * 0.72));
  return `#${((f(n >> 16) << 16) | (f((n >> 8) & 255) << 8) | f(n & 255)).toString(16).padStart(6, '0')}`;
}
function applyTheme(c, save = true) {
  document.documentElement.style.setProperty('--red', c);
  document.documentElement.style.setProperty('--red-dark', darker(c));
  // a barra do celular (hora, bateria) acompanha a cor do site
  const barra = document.querySelector('meta[name="theme-color"]'); if (barra) barra.content = c;
  if (save) { try { localStorage.setItem(THEME_KEY, c); } catch { /* ok */ } }
}
{
  let salva = null; try { salva = localStorage.getItem(THEME_KEY); } catch { /* ok */ }
  applyTheme(/^#[0-9a-f]{6}$/i.test(salva || '') ? salva : COR_PADRAO, false);
}
/* ================= as páginas: separadas ou em sequência, como num leitor de PDF =================
   A pessoa escolhe no menu da conta → Aparência (jeitoPaginas, em comunidade/conta.js), e a escolha fica no aparelho
   (sk-paginas). Quem nunca escolheu vê as páginas separadas: uma por vez, trocando pelo menu. O resto deste texto é o outro jeito, Rolar como PDF (.stage.rolar).
   As páginas ficam uma embaixo da outra dentro de #stage e quem rola é a janela. A página "aberta" (.sheet.active, a que
   o menu marca e o zoom usa) é a que aparece na tela: muda sozinha quando a rolagem para, ou quando a pessoa toca numa
   delas. showPage(i) (menu-abas.js) leva até uma página.
   Quem aparece junto (o CSS fica em estilos/nucleo/palco.css):
     as da ficha, Anotações e Quadro   sempre
     Livros                            sozinha: é o leitor de tela cheia, com a rolagem dele
     ficha guardada (cm-guardada)      só as páginas da ficha (e Livros, sozinha)
     mestre sem ficha (cm-semficha)    a escolha de ficha sozinha; Anotações e Quadro juntos
   Pra não pesar, a página fora da tela não é desenhada (content-visibility) e o Quadro só é montado quando chega perto. */
const sequencia = (() => {
  const PARADA = 120; // ms sem rolar pra valer como "parou"
  const stage = $('#stage'), raiz = document.documentElement;
  let atual = 0;
  let pino = null;    // onde o próprio site deixou a rolagem: enquanto ela estiver ali, a página aberta não muda
  let ultima = null;  // a última posição conhecida, com a largura da tela: ao girar, o celular mexe na rolagem e na altura das
                      // páginas antes de avisar, então é dela que se volta
  let tParou = 0;

  const CHAVE = 'sk-paginas'; // 'rolar' ou 'separadas', por aparelho
  let rolar = false;
  try { rolar = localStorage.getItem(CHAVE) === 'rolar'; } catch { /* sem armazenamento */ }
  const pintarModo = () => stage.classList.toggle('rolar', rolar);
  pintarModo();

  const paginas = () => [...stage.querySelectorAll(':scope > .scaler')];
  const caixa = (sc) => (sc && sc.getClientRects().length ? sc.getBoundingClientRect() : null);
  const temClasse = (c) => document.body.classList.contains(c);
  // tem algo cobrindo a ficha: a rolagem que acontecer por baixo não conta
  const coberta = () => temClasse('comu-on') || temClasse('reading') || raiz.classList.contains('cm-gate') || atual === PAGINA_LIVROS;
  const barra = () => { const tb = document.querySelector('.toolbar'); return tb && !temClasse('land') ? tb.offsetHeight : 0; };
  // a altura da tela em que o topo de uma página fica encostado
  const linha = () => barra() + (parseFloat(getComputedStyle(stage).paddingTop) || 0);

  function marcar(i) {
    atual = i;
    document.querySelectorAll('.tab').forEach((t, k) => t.classList.toggle('active', k === i));
    document.querySelectorAll('.sheet').forEach((s, k) => s.classList.toggle('active', k === i));
    paginas().forEach((sc, k) => sc.classList.toggle('atual', k === i));
    stage.dataset.grupo = i === PAGINA_LIVROS ? 'livros' : i >= PAGINAS_FICHA ? 'comuns' : 'ficha';
    document.body.classList.toggle('on-board', i === PAGINA_QUADRO);
  }

  // onde a leitura está: a página aberta e quanto dela já passou da linha do topo (0 = encostada)
  function posicao() {
    const r = caixa(paginas()[atual]);
    return r && r.height ? { i: atual, f: (linha() - r.top) / r.height } : null;
  }
  const anotar = (p) => { ultima = p && { ...p, larg: innerWidth }; };
  function rolarPara(i, f) {
    const r = caixa(paginas()[i]);
    if (!r) return;
    window.scrollTo({ top: Math.max(0, scrollY + r.top - linha() + (f || 0) * r.height), behavior: 'instant' });
    pino = scrollY;
    anotar({ i, f: f || 0 });
  }
  // faz uma mudança de tamanho sem tirar a pessoa do ponto que ela está vendo
  function segurar(mudar, girou) {
    const p = ultima && ultima.i === atual && (girou || ultima.larg !== innerWidth) ? ultima : posicao();
    mudar();
    if (p) rolarPara(p.i, girou ? Math.max(0, p.f) : p.f);
  }

  // a página aberta é a primeira, de cima pra baixo, com pelo menos metade dela na tela (ou ocupando metade da tela)
  function naTela() {
    const topo = barra(), alt = innerHeight - topo;
    let melhor = -1, mais = 0;
    for (const [i, sc] of paginas().entries()) {
      const r = caixa(sc);
      if (!r || !r.height) continue;
      const v = (Math.min(r.bottom, innerHeight) - Math.max(r.top, topo)) / Math.min(r.height, alt);
      if (v >= 0.5) return i;
      if (v > mais) { mais = v; melhor = i; }
    }
    return melhor;
  }
  // trocou sem ser pelo menu: avisa como o showPage, com rolando: true, e não mexe na rolagem
  function trocar(i) {
    if (i < 0 || i === atual) return;
    const detail = { pagina: i, rolando: true };
    dispatchEvent(new CustomEvent('sk:trocando-pagina', { detail }));
    marcar(i);
    anotar(posicao());
    dispatchEvent(new CustomEvent('sk:pagina', { detail }));
  }
  function parou() {
    montarQuadro();
    if (coberta() || (pino !== null && Math.abs(scrollY - pino) < 2)) return;
    pino = null;
    trocar(naTela());
    anotar(posicao());
  }
  addEventListener('scroll', () => { clearTimeout(tParou); tParou = setTimeout(parou, PARADA); }, { passive: true });

  // troca o jeito de ver sem sair da página (nem do ponto dela) em que a pessoa está
  function escolher(modo) {
    if ((modo === 'rolar') === rolar) return;
    clearTimeout(tParou); parou(); // a rolagem pode não ter parado ainda: vale a página que está na tela
    const p = posicao();
    rolar = modo === 'rolar';
    try { localStorage.setItem(CHAVE, rolar ? 'rolar' : 'separadas'); } catch { /* vale só até fechar */ }
    pintarModo();
    applyScale();
    if (p) rolarPara(p.i, Math.max(0, p.f));
    dispatchEvent(new CustomEvent('sk:modo-paginas', { detail: { rolar } }));
  }

  // tocar numa página (ou entrar num campo dela) abre ela, mesmo com outra maior na tela
  function tocou(e) {
    if (coberta() || !e.target.closest) return;
    const sc = e.target.closest('#stage > .scaler');
    if (sc) trocar(paginas().indexOf(sc));
  }
  document.addEventListener('click', tocou, true);
  document.addEventListener('focusin', tocou, true);

  // entrou ou saiu de uma ficha guardada (ou o mestre ficou sem ficha): mudam as páginas da fila, a aberta fica no lugar
  const quaisFila = () => `${temClasse('cm-guardada')} ${temClasse('cm-semficha')}`;
  let fila = quaisFila();
  new MutationObserver(() => {
    const f = quaisFila();
    if (f === fila) return;
    fila = f;
    if (atual !== PAGINA_LIVROS) rolarPara(atual);
  }).observe(document.body, { attributes: true, attributeFilter: ['class'] });

  // o Quadro só é montado quando falta uma tela pra chegar nele
  let io = null, quadroPerto = false;
  function montarQuadro() {
    if (!rolar || !quadroPerto || !io || coberta() || !scrollY) return; // no começo da ficha ninguém está indo pra ele ainda
    io.disconnect(); io = null;
    if (window.__boardShow) window.__boardShow();
  }
  addEventListener('load', () => {
    const quadro = paginas()[PAGINA_QUADRO];
    if (!quadro || !window.IntersectionObserver) return;
    io = new IntersectionObserver((v) => { quadroPerto = v[v.length - 1].isIntersecting; montarQuadro(); }, { rootMargin: '100% 0px' });
    io.observe(quadro);
  });

  // com zoom, a barra de rolar de lado da área da ficha ficaria só no fim da última página: esta fica no pé da tela.
  // No celular, Anotações e Quadro têm a largura da tela: com a ficha ampliada e rolada de lado, eles acompanham (--lado).
  const lado = el('div', 'rola-lado'), dentro = el('div');
  let posto = 0; // onde o site pôs a barra: o aviso de rolagem dela chega atrasado e não pode puxar a ficha de volta
  const seguir = () => { lado.scrollLeft = stage.scrollLeft; posto = lado.scrollLeft; };
  lado.hidden = true; lado.setAttribute('aria-hidden', 'true');
  lado.append(dentro); document.body.append(lado);
  function medirLado() {
    const sobra = stage.scrollWidth > stage.clientWidth + 1;
    lado.hidden = !rolar || !sobra || atual === PAGINA_LIVROS;
    stage.classList.toggle('com-lado', !lado.hidden);
    if (lado.hidden) return;
    lado.style.width = `${stage.clientWidth}px`;
    dentro.style.width = `${stage.scrollWidth}px`;
    seguir();
  }
  stage.addEventListener('scroll', () => {
    stage.style.setProperty('--lado', `${stage.scrollLeft}px`);
    if (!lado.hidden) seguir();
  }, { passive: true });
  lado.addEventListener('scroll', () => { if (Math.abs(lado.scrollLeft - posto) > 1) stage.scrollLeft = posto = lado.scrollLeft; }, { passive: true });

  return { atual: () => atual, modo: () => (rolar ? 'rolar' : 'separadas'), escolher, marcar, posicao, rolarPara, segurar, medirLado, barra };
})();
/* ================= zoom da ficha =================
   A ficha (desenho de 1920×1080) fica encaixada na tela ('fit') ou num zoom escolhido ('manual').
   No PC o encaixe leva em conta o zoom do navegador (Ctrl + / Ctrl −): com 125% a ficha fica 25% maior e rola.
   As interações (Ctrl + rodinha no ponto do mouse, arrastar com o botão direito, botões e toque no celular) ficam em nucleo/nitidez.js. */
let zoomMode = 'fit';   // 'fit' | 'manual'
let zoomVal = 1;        // escala manual
const ZMIN = 0.2, ZMAX = 2.5;

const ZOOM_OK = !!(window.CSS && CSS.supports && CSS.supports('zoom', '0.5'));
const NIVEIS_NAVEGADOR = [0.25, 0.33, 0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4, 5];

// aparelho de toque com tela de celular (no PC com zoom alto a janela fica estreita, mas continua sendo PC)
function celular() {
  return matchMedia('(pointer: coarse)').matches && !matchMedia('(pointer: fine)').matches
    && (document.body.classList.contains('mob') || document.body.classList.contains('land') || Math.min(screen.width, screen.height) <= 600);
}
// zoom do navegador, deduzido da janela (1 quando não dá pra saber)
function zoomNavegador() {
  if (celular() || !window.outerWidth || !window.innerWidth) return 1;
  const r = window.outerWidth / window.innerWidth;
  let melhor = 1, dif = 9;
  for (const n of NIVEIS_NAVEGADOR) { const d = Math.abs(r - n * 1.008); if (d < dif) { dif = d; melhor = n; } }
  return dif <= 0.03 * melhor ? melhor : 1; // janela com painel lateral aberto etc.: não dá pra saber, fica como estava
}
window.__zoomNavegador = zoomNavegador;
// escala em que a página inteira cabe na tela (largura e altura; deitado, só a largura)
function encaixe(z, land, vw) {
  if (z == null) { land = document.body.classList.contains('land'); z = zoomNavegador(); vw = (document.documentElement.clientWidth - (land ? 56 : 16) - (window.__ladoW || 0)) * z; }
  let s = Math.min(vw, 1920 * z) / 1920;
  if (!land) { const tb = document.querySelector('.toolbar'); const vh = (window.innerHeight - (tb ? tb.offsetHeight : 0) - 60) * z; s = Math.min(s, Math.max(0.2, vh / 1080)); }
  return s;
}
// Mudou o tamanho das páginas: a pessoa continua no mesmo ponto da mesma página (nucleo/sequencia.js).
let escalaDe = '';
function applyScale() {
  const land = document.body.classList.contains('land');
  const z = zoomMode === 'fit' ? zoomNavegador() : 1;
  const vw = (document.documentElement.clientWidth - (land ? 56 : 16) - (window.__ladoW || 0)) * z;
  let s;
  if (zoomMode === 'fit') s = encaixe(z, land, vw);
  else s = Math.min(ZMAX, Math.max(ZMIN, zoomVal));
  const fluid = document.body.classList.contains('mob');
  const modo = `${fluid} ${land}`, chave = `${s} ${modo}`;
  if (chave !== escalaDe) { const girou = !escalaDe.endsWith(modo); escalaDe = chave; sequencia.segurar(() => porEscala(s, fluid, land), girou); } else porEscala(s, fluid, land);
  sequencia.medirLado();
  const pct = document.getElementById('zoom-pct'); if (pct) pct.textContent = `${Math.round(s * 100)}%`;
}
function porEscala(s, fluid, land) {
  for (const sc of document.querySelectorAll('.scaler')) {
    if ((fluid && sc.classList.contains('fl')) || (land && sc.classList.contains('fl'))) {
      const fl = sc.querySelector('.sheet'); sc.style.width = ''; sc.style.height = ''; fl.style.transform = ''; fl.style.zoom = '';
      continue;
    }
    sc.style.width = `${1920 * s}px`;
    sc.style.height = `${1080 * s}px`;
    const sh = sc.querySelector('.sheet');
    if (ZOOM_OK) { sh.style.transform = ''; sh.style.zoom = s; } else sh.style.transform = `scale(${s})`;
  }
}
/* ================= menu ☰: o caco do canto quebrado cai =================
   Abrindo, o menu desliza como sempre e chega inteiro: o caco do canto de baixo à direita vai junto, desenhado num
   <canvas> por cima do recorte. Quando o menu para, o caco fica preto piscando (vidro morrendo) e cai pra fora da
   tela com umas lasquinhas, deixando o corte do clip-path. Fechando, só desliza. O efeito é só visual: o estado
   (classe .open) e os cliques não esperam por ele. Pra quem pede menos movimento e no celular deitado (o menu
   ocupa a tela toda, sem o corte), não tem caco.
   O canto (CANTO) tem que bater com o clip-path de #menu#menu em estilos/nucleo/menu-scouter.css. */
let menuQuebraAnim = null;
function menuQuebra(menu, abrindo) {
  const CANTO = (W, H) => [[W, H - 76], [W - 20, H - 48], [W - 27, H - 50], [W - 31, H - 40], [W - 54, H], [W, H]];
  if (menuQuebraAnim) menuQuebraAnim.fim();
  if (!abrindo || document.body.classList.contains('land') || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const r0 = menu.getBoundingClientRect();
  if (!r0.width || !r0.height) return;
  const W = r0.width, H = r0.height;

  // a cor do site (vem da variável) pra borda e o tom do caco
  const sonda = document.createElement('i'); sonda.style.color = 'var(--red)'; sonda.style.display = 'none';
  menu.append(sonda); const cor = getComputedStyle(sonda).color; sonda.remove();
  const rgb = (cor.match(/\d+/g) || [207, 43, 33]).slice(0, 3).join(',');

  const tela = document.createElement('canvas');
  tela.className = 'mq-caco'; tela.setAttribute('aria-hidden', 'true');
  tela.style.zIndex = String((parseInt(getComputedStyle(menu).zIndex, 10) || 100) + 1);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  tela.width = Math.round(innerWidth * dpr); tela.height = Math.round(innerHeight * dpr);
  document.body.append(tela);
  const ctx = tela.getContext('2d'); ctx.scale(dpr, dpr);
  const caco = (pts, x, y, giro, alfa, preto) => {
    if (alfa <= 0.01) return;
    ctx.save(); ctx.globalAlpha = alfa; ctx.translate(x, y); ctx.rotate(giro);
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.closePath();
    ctx.fillStyle = preto ? `rgba(5,5,6,${preto})` : 'rgba(6,8,10,.55)'; ctx.fill();
    if (!preto || preto < 1) { ctx.fillStyle = `rgba(${rgb},${0.3 * (1 - (preto || 0))})`; ctx.fill(); }
    ctx.strokeStyle = `rgba(${rgb},.95)`; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.restore();
  };

  const canto = CANTO(W, H);
  const ccx = canto.reduce((s, p) => s + p[0], 0) / canto.length, ccy = canto.reduce((s, p) => s + p[1], 0) / canto.length;
  const rel = canto.map(([x, y]) => [x - ccx, y - ccy]);
  // lasquinhas pretas que soltam junto do caco
  const farelos = Array.from({ length: 5 }, () => {
    const s = 5 + Math.random() * 6;
    return { p: [[-s, -s * 0.6], [s, -s * 0.2], [-s * 0.2, s]], x: W - 10 - Math.random() * 40, y: H - Math.random() * 50,
      vx: 20 + Math.random() * 110, vy: -60 - Math.random() * 160, giro: (Math.random() * 2 - 1) * 9 };
  });
  // DESLIZA cobre o deslizar do CSS (.22s em estilos/nucleo/menu.css)
  const DESLIZA = 260, ESCURECE = 220, CAI = 650, total = DESLIZA + ESCURECE + CAI;
  const ini = performance.now();
  const fim = () => {
    if (menuQuebraAnim !== a) return;
    menuQuebraAnim = null; cancelAnimationFrame(a.raf); clearTimeout(a.t);
    tela.remove();
  };
  const quadro = (agora) => {
    if (menuQuebraAnim !== a) return;
    const t = agora - ini, r = menu.getBoundingClientRect();
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    if (t < DESLIZA) caco(rel, r.left + ccx, r.top + ccy, 0, 1, 0); // inteiro, deslizando junto
    else {
      const tq = t - DESLIZA;
      const pe = tq / ESCURECE;
      const preto = pe < 0.25 ? 0.05 + pe * 2.4 : pe < 0.4 ? 0.15 : pe < 0.6 ? 1 : pe < 0.72 ? 0.45 : 1;
      const tc = Math.max(0, tq - ESCURECE) / 1000; // segundos caindo
      const kc = Math.min(1, Math.max(0, (tq - ESCURECE) / CAI));
      const alfa = kc > 0.6 ? 1 - (kc - 0.6) / 0.4 : 1;
      caco(rel, r.left + ccx + 70 * tc, r.top + ccy - 140 * tc + 0.5 * 1800 * tc * tc, 1.7 * tc, alfa, preto);
      if (tc > 0) for (const f of farelos) caco(f.p, r.left + f.x + f.vx * tc, r.top + f.y + f.vy * tc + 0.5 * 1800 * tc * tc, f.giro * tc, alfa, 1);
    }
    if (t < total) a.raf = requestAnimationFrame(quadro); else fim();
  };
  const a = { fim, raf: 0, t: 0 };
  menuQuebraAnim = a;
  a.raf = requestAnimationFrame(quadro);
  a.t = setTimeout(fim, total + 400); // se a aba ficar sem quadros (em segundo plano), termina mesmo assim
}
/* ================= menu / abas ================= */
// Leva até uma página (0–2 ficha, 3 anotações, 4 história, 5 livros). No jeito Rolar como PDF, as de 0 a 4 ficam uma
// embaixo da outra e rolar também troca de página (nucleo/sequencia.js). f: quanto da página já passou do topo (o voltar usa; sem ele, o começo).
// Quem precisa reagir escuta os eventos em window, em vez de embrulhar esta função:
//   'sk:trocando-pagina' — antes da troca (fechar a Comunidade, sair da leitura…)
//   'sk:pagina'          — depois da troca (brilho das linhas, entrar na leitura, ajustar o zoom…)
// Os dois levam { detail: { pagina } }; quando a troca veio da rolagem, também rolando: true.
function showPage(i, f) {
  if (paginaSemUso(i)) i = 0;
  if (foraDaGuardada(i)) i = 0;
  dispatchEvent(new CustomEvent('sk:trocando-pagina', { detail: { pagina: i } }));
  sequencia.marcar(i);
  applyScale();
  sequencia.rolarPara(i, f);
  if (i === PAGINA_QUADRO && window.__boardShow) window.__boardShow();
  dispatchEvent(new CustomEvent('sk:pagina', { detail: { pagina: i } }));
}
// com uma ficha guardada aberta: só as páginas da ficha e os Livros (Anotações e Quadro seriam os do aparelho, não os dela)
const foraDaGuardada = (i) => i >= PAGINAS_FICHA && i !== PAGINA_LIVROS && document.body.classList.contains('cm-guardada');
// abas do menu: as páginas de ficha do sistema e depois Anotações, História e Livros, numeradas em ordem (as que aparecem:
// abrir ou fechar uma ficha guardada numera de novo)
function rotularAbas() {
  let n = 0;
  const folhas = document.querySelectorAll('#stage > .scaler > .sheet');
  document.querySelectorAll('#fold-paginas .tab').forEach((t, i) => {
    const nome = i < PAGINAS_FICHA ? SISTEMA.paginas[i] : t.textContent.split(' · ').pop();
    t.hidden = !nome;
    if (!nome || foraDaGuardada(i)) return;
    t.textContent = `${++n} · ${nome}`;
    if (folhas[i]) folhas[i].setAttribute('aria-label', `Página ${n} — ${nome}`);
  });
}
let menuDe = null; // de onde o menu foi aberto, pra devolver o foco de quem usa o teclado
function openMenu(o) {
  const m = $('#menu'), antes = m.classList.contains('open');
  if (o && !antes) menuDe = document.activeElement;
  const focoDentro = m.contains(document.activeElement);
  m.classList.toggle('open', o);
  if (o && !antes) $('#btn-menu-close').focus({ preventScroll: true });
  else if (!o && antes && focoDentro && menuDe) menuDe.focus({ preventScroll: true });
  if (antes !== !!o) menuQuebra(m, !!o); // abrindo, o caco do canto cai (nucleo/menu-quebra.js)
  $('#backdrop').classList.toggle('open', o);
  $('#zoom-fab').classList.toggle('hide', !o); // a lupa só aparece com o menu aberto
  if (!o) $('#zoom-pop').classList.remove('open');
}

// ---------- conta por e-mail e senha: janelas de Entrar, Criar conta e Esqueci a senha ----------
// No visual da tela inicial (pergaminho). Servem pra tela inicial (escolha-rpg.js) e pra Comunidade (lobby e menu da
// conta). Quem faz o login de verdade é o fb.js (__cmEntrarEmail, __cmCriarConta, __cmEsqueciSenha); depois de entrar
// ele recarrega a página, igual ao login com Google. contaEmail.abrir(modo, { antes }) — antes() roda logo antes de
// entrar (a Comunidade usa pra voltar pra ela depois de recarregar).

const contaEmail = (() => {
  let fundo = null, janela = null, voltarFoco = null, opcoes = {};

  function el(tag, attrs, ...filhos) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'text') e.textContent = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v);
    }
    e.append(...filhos.flat().filter((f) => f != null));
    return e;
  }
  const X = '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M2 2l10 10M12 2L2 12" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';

  // o que o Firebase responde, em português e dizendo o que fazer
  function mensagem(e) {
    const c = String((e && e.code) || '');
    if (/invalid-credential|wrong-password|user-not-found|invalid-login/.test(c)) return 'E-mail ou senha não conferem. Confira e tente de novo.';
    if (/email-already-in-use/.test(c)) return 'Já existe uma conta com esse e-mail. Toque em Entrar.';
    if (/weak-password/.test(c)) return 'A senha precisa de pelo menos 6 caracteres.';
    if (/invalid-email|missing-email/.test(c)) return 'Esse e-mail não parece certo. Confira se digitou tudo.';
    if (/too-many-requests/.test(c)) return 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.';
    if (/operation-not-allowed/.test(c)) return 'A conta por e-mail ainda não foi ligada no Sketcher. Por enquanto, entre com o Google.';
    if (/network-request-failed/.test(c)) return 'Sem internet agora. Confira a conexão e tente de novo.';
    if (/user-disabled/.test(c)) return 'Essa conta foi desativada.';
    if (/sem_servidor|sem-config/.test(c)) return 'A conta não está disponível neste endereço.';
    return 'Não deu certo agora. Tente de novo.';
  }

  // carrega o fb.js (só vem quando precisa) e espera ele chegar; sem Firebase configurado, não tem conta
  async function api(nome) {
    const a = await (window.__fbCarregar ? window.__fbCarregar() : window.__fbPronto || Promise.resolve(null));
    if (!a || typeof window[nome] !== 'function') throw { code: 'sem-config' };
    return window[nome];
  }

  function montar() {
    if (fundo) return;
    fundo = el('div', { id: 'sk-conta-email', class: 'ini-janela-fundo', hidden: '' });
    fundo.addEventListener('mousedown', (e) => { if (e.target === fundo) fechar(); });
    fundo.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fechar(); return; }
      if (e.key !== 'Tab' || !janela) return;
      const fs = [...janela.querySelectorAll('button:not([disabled]),input,a[href]')].filter((x) => x.getClientRects().length);
      const i = fs.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); fs[fs.length - 1].focus(); }
      else if (!e.shiftKey && i === fs.length - 1) { e.preventDefault(); fs[0].focus(); }
    });
    document.body.append(fundo);
  }

  const campo = (rot, attrs, dica) => el('label', { class: 'ini-campo' }, el('span', { text: rot }), el('input', attrs), dica ? el('small', { text: dica }) : null);

  // monta a janela do modo pedido
  function pintar(modo, email) {
    const erro = el('p', { class: 'ini-erro', role: 'alert' });
    const topo = (rot, tit, txt) => [el('span', { class: 'ini-rot', text: rot }), el('h2', { class: 'ini-tit', id: 'ini-janela-tit', text: tit }), txt ? el('p', { class: 'ini-txt', text: txt }) : null];
    const fechar_ = el('button', { type: 'button', class: 'ini-x', 'aria-label': 'Fechar', title: 'Fechar (Esc)', onclick: () => fechar() });
    fechar_.innerHTML = X;
    const ir = (m, texto) => el('button', { type: 'button', class: 'ini-link', text: texto, onclick: () => trocar(m) });
    let corpo;

    async function enviar(ev, bt, rotulo, trabalho) {
      ev.preventDefault();
      erro.textContent = '';
      bt.disabled = true; const antes = bt.textContent; bt.textContent = rotulo;
      try { await trabalho(); }
      catch (e) { erro.textContent = typeof e === 'string' ? e : mensagem(e); bt.disabled = false; bt.textContent = antes; }
    }

    if (modo === 'entrar') {
      const em = campo('E-mail', { type: 'email', name: 'email', autocomplete: 'email', required: '', inputmode: 'email', value: email || '' });
      const se = campo('Senha', { type: 'password', name: 'senha', autocomplete: 'current-password', required: '' });
      const bt = el('button', { type: 'submit', class: 'ini-bt roxo', text: 'Entrar' });
      corpo = [...topo('Conta', 'Entrar', 'Use o e-mail e a senha da sua conta do Sketcher.'),
        el('form', { novalidate: '', onsubmit: (ev) => enviar(ev, bt, 'Entrando…', async () => {
          const e = em.querySelector('input').value.trim(), s = se.querySelector('input').value;
          if (!/^\S+@\S+\.\S+$/.test(e)) throw 'Digite o e-mail da conta.';
          if (!s) throw 'Digite a senha.';
          const f = await api('__cmEntrarEmail');
          if (opcoes.antes) opcoes.antes();
          await f(e, s);
        }) }, em, se, erro, bt),
        el('div', { class: 'ini-janela-pe' }, ir('esqueci', 'Esqueci a senha'), el('span', null, 'Ainda não tem conta? ', ir('criar', 'Criar conta')))];
    } else if (modo === 'criar') {
      const no = campo('Nome', { type: 'text', name: 'nome', autocomplete: 'nickname', required: '', maxlength: '40' }, 'É o nome que a mesa vê.');
      const em = campo('E-mail', { type: 'email', name: 'email', autocomplete: 'email', required: '', inputmode: 'email', value: email || '' }, 'Só serve pra entrar; ninguém da mesa vê.');
      const se = campo('Senha', { type: 'password', name: 'senha', autocomplete: 'new-password', required: '', minlength: '6' }, 'Pelo menos 6 caracteres.');
      const bt = el('button', { type: 'submit', class: 'ini-bt roxo', text: 'Criar conta' });
      const legal = el('p', { class: 'ini-legal' }, 'Ao criar a conta você aceita os ', el('a', { href: 'termos.html', target: '_blank', rel: 'noopener', text: 'Termos de Uso' }),
        ' e a ', el('a', { href: 'privacidade.html', target: '_blank', rel: 'noopener', text: 'Privacidade' }), '.');
      corpo = [...topo('Conta', 'Criar conta', null),
        el('form', { novalidate: '', onsubmit: (ev) => enviar(ev, bt, 'Criando…', async () => {
          const n = no.querySelector('input').value.trim(), e = em.querySelector('input').value.trim(), s = se.querySelector('input').value;
          if (!n) throw 'Digite o seu nome.';
          if (!/^\S+@\S+\.\S+$/.test(e)) throw 'Esse e-mail não parece certo. Confira se digitou tudo.';
          if (s.length < 6) throw 'A senha precisa de pelo menos 6 caracteres.';
          const f = await api('__cmCriarConta');
          if (opcoes.antes) opcoes.antes();
          await f(n.slice(0, 40), e, s);
        }) }, no, em, se, legal, erro, bt),
        el('div', { class: 'ini-janela-pe centro' }, el('span', null, 'Já tem uma conta? ', ir('entrar', 'Entrar')))];
    } else {
      const em = campo('E-mail', { type: 'email', name: 'email', autocomplete: 'email', required: '', inputmode: 'email', value: email || '' });
      const bt = el('button', { type: 'submit', class: 'ini-bt roxo', text: 'Mandar link' });
      const form = el('form', { novalidate: '', onsubmit: (ev) => enviar(ev, bt, 'Mandando…', async () => {
        const e = em.querySelector('input').value.trim();
        if (!/^\S+@\S+\.\S+$/.test(e)) throw 'Digite o e-mail da conta.';
        const f = await api('__cmEsqueciSenha');
        await f(e).catch((x) => { if (!/user-not-found/.test(String(x && x.code))) throw x; });
        // mesma resposta com ou sem conta: não entrega quem tem cadastro
        form.replaceWith(el('p', { class: 'ini-ok', role: 'status', text: 'Pronto. Se esse e-mail tiver conta, o link chega em alguns minutos. Olhe também a caixa de spam.' }));
      }) }, em, erro, bt);
      corpo = [...topo('Conta', 'Esqueci a senha', 'Digite o e-mail da conta. A gente manda um link pra você criar uma senha nova.'), form,
        el('div', { class: 'ini-janela-pe centro' }, ir('entrar', 'Voltar pra entrar'))];
    }
    janela = el('div', { class: 'ini-janela', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'ini-janela-tit', 'data-modo': modo }, fechar_, ...corpo);
    fundo.replaceChildren(janela);
    const primeiro = janela.querySelector('input:not([value]), input[value=""]') || janela.querySelector('input') || janela.querySelector('button');
    if (primeiro) primeiro.focus({ preventScroll: true });
  }

  // troca de janela levando o e-mail digitado
  function trocar(modo) {
    const e = janela && janela.querySelector('input[type=email]');
    pintar(modo, e ? e.value.trim() : '');
  }

  function abrir(modo = 'entrar', op = {}) {
    montar();
    opcoes = op || {};
    if (fundo.hidden) voltarFoco = document.activeElement;
    fundo.hidden = false;
    pintar(modo, '');
  }
  function fechar() {
    if (!fundo || fundo.hidden) return false;
    fundo.hidden = true; fundo.replaceChildren(); janela = null;
    const v = voltarFoco; voltarFoco = null;
    if (v && v.isConnected && v.getClientRects().length) v.focus({ preventScroll: true });
    return true;
  }
  aoEsc(96, () => fechar());
  return { abrir, fechar, aberta: () => !!fundo && !fundo.hidden, mensagem };
})();
// ---------- tela inicial: o portal do Sketcher (escolher o RPG e entrar na conta) ----------
// Aparece sozinha toda vez que o site abre (html.sk-escolher, decidido em cabeca/sistema.js) e pelo "Trocar de RPG"
// (menu ☰, menu da conta e entrada da Comunidade). É o desenho do Matheus em três tamanhos (computador, tablet e celular):
// o SVG de cada um (src/inicio/arte-*.svg) fica por baixo e os cards, a dica, o Começar, a conta e a engrenagem ficam por
// cima, nas coordenadas do desenho. A composição inteira aumenta ou diminui pra caber (zoom em --ini-z).
// Tocar num card marca o sistema; "Começar" (ou "Bora jogar?") entra. D&D e Ordem Paranormal estão no desenho e ainda
// não existem no site: aparecem e avisam que estão chegando — pra ligar um, basta registrar o mesmo id em SISTEMAS.
// Escolher o RPG que já está aberto fecha a tela e vai pra entrada das sessões; escolher outro chama trocarSistema (recarrega
// e abre na mesma entrada).

// o RPG aberto aparece no título da aba, na barra e no menu ☰
document.title = `Sketcher · ${SISTEMA.nome}`;
for (const id of ['marca-rpg', 'btn-rpg-nome']) { const e = document.getElementById(id); if (e) e.textContent = SISTEMA.nome; }

// a arte de cada tamanho fica fora daqui, em window.__skArte.svg: só a deste aparelho vem na abertura (cabeca/arte.js)
const ARTE_INICIO = {
  pc: { W: 1440, H: 924, moldura: `<svg class="ini-moldura" aria-hidden="true" focusable="false" viewBox="0 0 1440 924" preserveAspectRatio="none" fill="none" xmlns="http://www.w3.org/2000/svg"><path vector-effect="non-scaling-stroke" opacity="0.66" d="M14 23L21 14L238.56 16L245.56 15L550.08 13L559.08 15L904.08 14L917.08 15L1187.28 13L1417 17L1426 23L1425 245.52L1426 249.52L1424 633.38L1426 638.38L1425 901L1417 909L1158.96 908L1150.96 909L833.28 908L823.28 910H507.6L497.6 908L210.24 910L22 907L15 902L16 660.44L14 654.44L15 308.66L14 302.66V23Z" stroke-width="1.15" stroke="#AF805D"></path><path vector-effect="non-scaling-stroke" opacity="0.44" d="M20 75L21 844M1419 77L1420 844M69 19L1371 20M69 905L1370 904" stroke-width="0.7" stroke="#A96B6B"></path></svg>` },
  tab: { W: 820, H: 1159, moldura: `<svg class="ini-moldura" aria-hidden="true" focusable="false" viewBox="0 0 820 1159" preserveAspectRatio="none" fill="none" xmlns="http://www.w3.org/2000/svg"><path vector-effect="non-scaling-stroke" opacity="0.66" d="M14 23L21 14L139.36 16L146.36 15L314.48 13L323.48 15L513.48 14L526.48 15L672.68 13L797 17L806 23L805 306.62L806 310.62L804 795.53L806 800.53L805 1136L797 1144L656.76 1143L648.76 1144L473.68 1143L463.68 1145H290.6L280.6 1143L123.44 1145L22 1142L15 1137L16 829.64L14 823.64L15 386.21L14 380.21V23Z" stroke-width="1.15" stroke="#AF805D"></path><path vector-effect="non-scaling-stroke" opacity="0.44" d="M20 75L21 1079M799 77L800 1079M69 19L751 20M69 1140L750 1139" stroke-width="0.7" stroke="#A96B6B"></path></svg>` },
  cel: { W: 390, H: 1509, moldura: `<svg class="ini-moldura" aria-hidden="true" focusable="false" viewBox="0 0 390 1509" preserveAspectRatio="none" fill="none" xmlns="http://www.w3.org/2000/svg"><path vector-effect="non-scaling-stroke" opacity="0.66" d="M14 23L21 14L70.56 16L77.56 15L151.08 13L160.08 15L195 14L229.92 15L238.92 13L312.44 15L319.44 16L369 14L376 23L376 495.71L375 501.71L376 1075.64L374 1081.64L375 1487L368 1492L326.76 1495L259.9 1493L249.9 1495L195 1495L140.1 1495L130.1 1493L63.24 1495L22 1492L15 1487L16 1081.64L14 1075.64L15 501.71L14 495.71L14 23Z" stroke-width="1.15" stroke="#AF805D"></path><path vector-effect="non-scaling-stroke" opacity="0.44" d="M18.5 76V1429M371.5 76V1429M69 19.5H321M69 1489.5H321" stroke-width="0.7" stroke="#A96B6B"></path></svg>` },
};
// os sistemas do desenho, na ordem dele (o que não está em SISTEMAS aparece como "chegando")
const CARDS_INICIO = [
  { id: 'cpr', nome: 'Cyberpunk RED', sub: 'Futuro distópico', icone: `<svg aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 500" fill="none"><path stroke="#2e1735" stroke-width="10.6" d="M277 32L283 32L283 64L277 64L277 32Z"/><path stroke="#2e1735" stroke-width="21.6" d="M258 75L298 75L298 87L258 87L258 75ZM261 100L307 100L307 111L261 111L261 100Z"/><path stroke="#2e1735" stroke-width="63.5" d="M281 147L316 147L316 179L281 179L281 147ZM285 228L352 242L350 281L285 238L285 228Z"/><path stroke="#2e1735" stroke-width="36.7" d="M385 217L422 217L422 355L385 355L385 217Z"/><path stroke="#2e1735" stroke-width="22.7" d="M423 363L444 363L444 364L423 364L423 363Z"/><path stroke="#2e1735" stroke-width="61.0" d="M97 228L167 272L168 295L93 296L97 228Z"/><path stroke="#2e1735" stroke-width="31.1" d="M76 171L142 168L143 171L76 212L76 171Z"/><path stroke="#2e1735" stroke-width="22.7" d="M177 196L189 188L189 204L175 197L177 196Z"/><path stroke="#2e1735" stroke-width="57.1" d="M84 326L122 326L122 412L84 412L84 326Z"/><path stroke="#2e1735" stroke-width="30.1" d="M176 348L202 348L202 427L176 427L176 348Z"/><path stroke="#2e1735" stroke-width="11.7" d="M246 342L250 341L250 431L238 431L246 342Z"/><path stroke="#2e1735" stroke-width="35.6" d="M361 369L361 420L346 418L322 388L361 369Z"/><path stroke="#2e1735" stroke-width="14.8" d="M282 413L292 422L298 431L282 431L282 413Z"/><path stroke="#2e1735" stroke-width="22.7" d="M285 326L301 336L295 341L286 347L285 326ZM57 358L70 358L70 360L57 360L57 358Z"/><path stroke="#2e1735" stroke-width="6.4" d="M148 182C125 182 103 182 103 182C103 182 103 286 103 286C103 286 163 286 163 286C163 286 163 322 163 322C163 322 196 322 196 322C196 322 196 291 196 256M196 221C196 199 196 182 196 182C196 182 189 182 179 182M139 219C135 219 128 219 128 219C128 219 128 211 128 208M160 206C164 206 168 206 168 206C168 206 168 207 168 209M276 309C276 327 276 346 276 363M276 399C276 422 276 438 276 438C276 438 308 438 317 438M320 418C320 417 320 417 320 417M320 417C320 415 320 414 320 414C320 414 335 414 335 414C335 414 335 428 335 435M339 438C346 438 379 438 379 438C379 438 379 211 379 211C379 211 276 211 276 211C276 211 276 236 276 269M128 231C128 231 142 231 142 231C142 231 142 243 142 243C142 243 128 243 128 243C128 243 128 231 128 231ZM168 236C168 239 168 243 168 243C168 243 155 243 155 243C155 243 155 231 155 231C155 231 157 231 160 231M335 235C335 235 349 235 349 235C349 235 349 247 349 247C349 247 335 247 335 247C335 247 335 235 335 235ZM306 235C306 235 320 235 320 235C320 235 320 247 320 247C320 247 306 247 306 247C306 247 306 235 306 235ZM305 259C305 259 320 259 320 259C320 259 320 271 320 271C320 271 305 271 305 271C305 271 305 259 305 259ZM335 259C335 259 349 259 349 259C349 259 349 271 349 271C349 271 335 271 335 271C335 271 335 259 335 259ZM305 287C305 285 305 283 305 283C305 283 320 283 320 283C320 283 320 295 320 295C320 295 317 295 314 295M335 283C335 283 349 283 349 283C349 283 349 295 349 295C349 295 335 295 335 295C335 295 335 283 335 283ZM56 298C56 298 56 438 56 438C56 438 96 438 96 438C96 438 96 414 96 414C96 414 109 414 109 414C109 414 109 438 109 438C109 438 149 438 149 438C149 438 149 298 149 298C149 298 56 298 56 298ZM335 310C335 308 335 307 335 307C335 307 349 307 349 307C349 307 349 319 349 319C349 319 347 319 344 319M83 316C83 316 96 316 96 316C96 316 96 328 96 328C96 328 83 328 83 328C83 328 83 316 83 316ZM109 316C109 316 123 316 123 316C123 316 123 328 123 328C123 328 109 328 109 328C109 328 109 316 109 316ZM311 343C308 343 305 343 305 343C305 343 305 331 305 331C305 331 310 331 315 331M217 334C191 334 163 334 163 334C163 334 163 438 163 438C163 438 202 438 202 438C202 438 203 414 203 414C203 414 216 414 216 414C216 414 216 438 216 438C216 438 255 438 255 438C255 438 255 334 255 334C255 334 251 334 244 334M83 340C83 340 96 340 96 340C96 340 96 353 96 353C96 353 83 353 83 353C83 353 83 340 83 340ZM109 340C109 340 123 340 123 340C123 340 123 353 123 353C123 353 109 353 109 353C109 353 109 340 109 340ZM345 354C347 354 349 354 349 354C349 354 349 366 349 366C349 366 335 366 335 366C335 366 335 363 335 360M83 365C83 365 96 365 96 365C96 365 96 377 96 377C96 377 83 377 83 377C83 377 83 365 83 365ZM109 365C109 365 123 365 123 365C123 365 123 377 123 377C123 377 109 377 109 377C109 377 109 365 109 365ZM305 378C305 378 320 378 320 378C320 378 320 390 320 390C320 390 305 390 305 390C305 390 305 378 305 378ZM335 378C335 378 349 378 349 378C349 378 349 390 349 390C349 390 335 390 335 390C335 390 335 378 335 378Z"/><path stroke="#2e1735" stroke-width="7.1" d="M156 154C142 154 63 154 63 154C63 154 63 240 63 297M56 349C51 349 45 349 45 349C45 349 45 367 45 367C45 367 50 367 56 367M152 367C156 367 160 367 163 367M378 372C403 372 432 372 432 372C432 372 455 372 455 372C455 372 455 354 455 354C455 354 437 354 437 354C437 354 437 199 437 199C437 199 370 198 369 199M347 211C347 211 347 211 347 211C347 211 348 116 348 116C348 116 318 116 318 116C318 116 318 90 318 90C318 90 309 90 309 90C309 90 309 67 309 67C309 67 285 67 285 67C285 67 285 30 285 30C285 30 274 30 274 30C274 30 274 67 274 67C274 67 250 67 250 67C250 67 250 78 250 85M216 116C213 116 211 116 211 116C211 116 211 132 211 145M211 162C211 167 211 194 211 229M211 266C211 291 211 315 211 334M103 287C103 287 94 287 94 287C94 287 94 273 94 273C94 273 103 273 103 273C103 273 103 287 103 287ZM103 258C103 258 94 258 94 258C94 258 94 244 94 244C94 244 103 244 103 244C103 244 103 258 103 258ZM103 229C103 229 94 229 94 229C94 229 94 215 94 215C94 215 103 215 103 215C103 215 103 229 103 229ZM102 200C102 200 94 200 94 200C94 200 94 186 94 186C94 186 102 186 102 186C102 186 102 200 102 200ZM273 149C273 149 287 149 287 149C287 149 287 163 287 163C287 163 273 163 273 163C273 163 273 149 273 149ZM273 178C273 178 287 178 287 178C287 178 287 192 287 192C287 192 273 192 273 192C273 192 273 178 273 178ZM257 308C257 308 250 308 250 308C250 308 250 299 250 299C250 299 257 299 257 299C257 299 257 308 257 308ZM257 250C257 250 250 250 250 250C250 250 250 236 250 236C250 236 257 236 257 236C257 236 257 250 257 250ZM257 221C257 221 250 221 250 221C250 221 250 207 250 207C250 207 257 207 257 207C257 207 257 221 257 221ZM257 192C257 192 250 192 250 192C250 192 250 178 250 178C250 178 257 178 257 178C257 178 257 192 257 192ZM257 163C257 163 250 163 250 163C250 163 250 149 250 149C250 149 257 149 257 149C257 149 257 163 257 163ZM316 192C316 192 303 192 303 192C303 192 303 178 303 178C303 178 316 178 316 178C316 178 316 192 316 192ZM316 163C316 163 303 163 303 163C303 163 303 149 303 149C303 149 316 149 316 149C316 149 316 163 316 163ZM391 354C391 354 379 354 379 354C379 354 379 331 379 331C379 331 391 331 391 331C391 331 391 354 391 354ZM405 311C405 311 380 311 380 311C380 311 380 303 380 303C380 303 405 303 405 303C405 303 405 311 405 311ZM405 287C405 287 379 287 379 287C379 287 379 279 379 279C379 279 405 279 405 279C405 279 405 287 405 287ZM405 264C405 264 379 264 379 264C379 264 379 256 379 256C379 256 405 256 405 256C405 256 405 264 405 264ZM405 241C405 241 381 241 381 241C381 241 381 233 381 233C381 233 405 233 405 233C405 233 405 241 405 241ZM157 154L157 177M369 198L369 209"/><path stroke="#c57691" stroke-width="11.7" d="M307 238L318 238L318 245L307 245L307 238ZM337 238L348 238L348 245L337 245L337 238ZM307 262L318 262L318 269L307 269L307 262ZM337 262L348 262L348 269L337 269L337 262ZM307 286L317 286L317 293L307 293L307 286ZM337 286L347 286L347 293L337 293L337 286Z"/><path stroke="#c57691" stroke-width="17.6" d="M229 68L242 51L244 116L228 116L229 68Z"/><path stroke="#c57691" stroke-width="11.7" d="M336 310L347 310L347 317L336 317L336 310ZM307 334L318 334L318 341L307 341L307 334ZM336 357L347 357L347 364L336 364L336 357ZM307 381L317 381L317 388L307 388L307 381ZM337 381L347 381L347 388L337 388L337 381ZM305 151L314 151L314 160L305 160L305 151ZM305 180L314 180L314 189L305 189L305 180ZM275 151L285 151L285 160L275 160L275 151ZM275 180L285 180L285 189L275 189L275 180ZM245 209L255 209L255 218L245 218L245 209ZM245 180L255 180L255 189L245 189L245 180ZM245 151L255 151L255 160L245 160L245 151ZM245 238L255 238L255 247L245 247L245 238ZM387 235L402 235L402 239L387 239L387 235ZM387 258L402 258L402 262L387 262L387 258ZM387 282L402 282L402 285L387 285L387 282ZM387 305L402 305L402 309L387 309L387 305ZM157 233L168 240L157 240L157 233ZM129 233L140 233L140 240L129 240L129 233ZM129 214L133 217L129 217L129 214ZM108 101L233 71L235 78L125 109L108 101ZM97 189L107 189L107 198L97 198L97 189ZM97 218L107 218L107 227L97 227L97 218ZM96 247L107 247L107 256L96 256L96 247ZM96 276L107 276L107 285L96 285L96 276ZM112 319L120 319L120 326L112 326L112 319ZM86 319L94 319L94 326L86 326L86 319ZM112 343L120 343L120 350L112 350L112 343ZM86 343L94 343L94 350L86 350L86 343ZM112 367L120 367L120 374L112 374L112 367ZM86 367L94 367L94 374L86 374L86 367ZM114 99L211 155L203 162L113 107L114 99Z"/><path stroke="#c57691" stroke-width="17.6" d="M230 379L226 413L223 341L236 335L230 379Z"/><path stroke="#c57691" stroke-width="15.8" d="M226 116L242 116L242 316L226 332L226 116Z"/><path stroke="#c57691" stroke-width="14.8" d="M138 199L187 162L195 165L146 200L138 199Z"/><path stroke="#c57691" stroke-width="16.4" d="M154 212L219 241L217 258L143 211L154 212Z"/><path stroke="#c57691" stroke-width="16.7" d="M219 250L225 250L225 296L219 296L219 250ZM253 267L356 336L340 341L255 284L253 267ZM268 379L340 331L347 345L277 388L268 379ZM294 396L332 438L321 433L286 397L294 396Z"/><path stroke="#c57691" stroke-width="6.2" d="M342 451L349 453L353 462L346 456L342 451Z"/><path stroke="#2e1735" stroke-width="8.0" d="M250 26L250 250M250 26L225 63M225 63L90 98M90 99L184 157M185 158L118 202M118 202L212 267M212 267L223 463M250 295L225 461M250 294L323 334M323 334L250 379M250 378L379 490M293 381L379 488M294 382L375 340M375 340L250 250M151 202L217 158M218 158L214 232M214 230L153 203M148 108L215 147M215 147L217 90M148 107L217 91"/></svg>
` },
  { id: 'dnd', nome: 'Dungeons & Dragons', sub: 'Fantasia épica', icone: `<svg aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300"><path fill="#2e1735" fill-rule="evenodd" d="M121.5 191.2L121 192.0L124.2 195.8L125.5 196.8L126.2 196.8L126.8 195.8L122.5 191.2ZM121.5 179.2L121 180.0L125.2 184.5L126.2 184.5L126.8 183.8L125.8 182.2L122.5 179.2ZM225.5 52.2L223 51.0L212.8 51.0L211 52.0L206.8 52.0L205 53.0L203.8 53.0L202 54.0L200.8 54.0L194.2 57.2L190.2 60.0L188.5 61.8L186.2 63.0L183 66.2L181.8 68.5L180 70.0L178 69.0L176.8 69.0L175 68.0L173.8 68.0L172 67.0L170.8 67.0L169 66.0L167.8 66.0L166 65.0L164 66.2L163 68.0L164 69.8L164 73.0L165 74.8L165 77.0L166 78.8L166 82.0L167 83.8L167 85.0L166 86.5L162 90.2L159.2 94.2L157 98.8L157 100.0L155 104.8L155 107.0L154 108.8L154 117.0L155 118.8L155 122.0L156 123.8L156 125.0L157 126.8L157 128.0L159 131.8L159 140.0L158 141.0L153.8 141.0L153 140.5L152.8 129.8L150.5 127.2L133.8 127.0L131.2 129.2L131 133.2L130.2 134.0L126 129.5L125.5 128.2L124 126.5L123.8 124.8L122.8 123.0L122.8 111.8L123.8 110.0L123.8 108.8L127 102.2L130.8 98.5L132.2 96.0L134.5 94.8L137.2 91.8L143.5 87.5L143.5 84.2L141 83.0L134.8 83.0L133 82.0L129.8 82.0L128 81.0L125.8 81.0L124 80.0L122.8 80.0L121 79.0L119.8 79.0L118 78.0L116.8 78.0L106.2 72.8L99.2 68.0L97.5 66.0L94.2 64.0L89.8 59.5L87.8 56.2L85.5 54.2L82.2 54.2L81 56.8L81 60.0L80 61.8L80 66.0L79 67.8L79 73.0L78 74.8L78 102.0L79 103.8L79 108.0L80 109.8L80 112.0L81 113.8L81 115.0L83 118.8L83 120.0L88.5 130.0L88 131.8L88 136.0L87 137.8L86.8 139.5L85.5 140.5L84.8 139.8L84.8 129.8L83.5 128.0L81.8 127.0L79.2 128.2L76.5 131.0L73.2 133.0L68 138.2L66.8 140.5L61.2 147.2L55 159.8L55 161.0L53 165.8L53 168.0L52 169.8L52 175.0L51 176.8L51 188.0L52 189.8L52 195.0L53 196.8L53 199.0L54 200.8L54 202.0L55 203.8L55 205.0L56 206.8L56 208.0L61.2 218.5L64 222.5L65.8 224.2L67 226.5L68.5 228.0L68.5 229.8L70 231.2L71.8 231.2L80.2 237.5L87.5 241.0L88.8 242.2L89 244.0L90 245.2L91.8 244.8L96 244.8L97.8 245.8L99 245.8L103.8 247.8L106 247.8L107.8 248.8L110 248.8L111.8 249.8L115 249.8L116.8 250.8L122 250.8L123.8 251.8L151 251.8L152.8 250.8L159 250.8L160.8 249.8L164 249.8L165.8 248.8L169 248.8L170.8 247.8L173 247.8L174.8 246.8L176 246.8L177.8 245.8L179 245.8L180.8 244.8L182 244.8L183.8 243.8L185 243.8L188.8 241.8L190 241.8L204.5 234.5L211.5 229.8L214.2 227.0L216.5 225.8L223.8 218.5L225 216.2L227.5 213.5L229 210.2L230.5 208.5L233 203.2L234.2 202.0L237 201.8L238.8 200.8L240 200.8L241.8 199.8L243 199.8L244.5 198.8L245.2 197.8L245.2 197.0L244 195.5L241.5 190.2L240 188.5L238.5 185.5L238.2 184.0L239.2 182.8L242.5 180.8L245.2 177.8L248.5 175.5L248.8 172.8L248.5 172.2L243.2 169.8L241.5 168.2L236.2 165.8L235.8 165.0L235.8 163.8L237.8 159.0L237.8 156.8L238.8 155.0L238.8 153.8L240.8 149.0L240.5 145.2L239.8 144.5L236.8 145.0L235 146.0L232.8 146.0L228 148.0L225.8 148.0L224.2 147.0L212.2 134.8L213 133.8L221 133.8L222.8 132.8L224 132.8L225.8 131.8L227 131.8L228.8 130.8L230 130.8L234.5 128.5L235.5 127.5L235.5 124.2L226.8 124.0L225 123.0L220.8 123.0L219 122.0L216.8 122.0L215 121.0L213.8 121.0L209.2 118.8L205.2 116.0L199.8 110.5L195.8 104.0L195.8 102.2L196.2 101.8L201 101.8L202.8 102.8L206 102.8L207.8 103.8L212 103.8L213.8 104.8L215 104.8L217.5 106.0L219.2 107.5L224.5 110.0L226 111.2L228 114.8L228 116.0L230.2 120.5L231.8 121.8L233.5 120.5L233.8 118.8L231.8 115.0L231.8 113.8L230.8 112.0L231 111.2L231.8 110.8L233 110.8L234.8 109.8L236 109.8L237.8 108.8L240 108.8L242.5 107.5L243.5 106.5L243.8 105.8L242.5 104.2L240.8 104.0L239 105.0L236.8 105.0L232 107.0L229.8 107.0L228 107.5L219.2 102.8L218.2 101.8L219 99.2L220.8 97.5L222 95.2L227.5 88.5L228.8 86.0L228.5 85.2L226 83.0L224.8 83.0L223 82.0L221.8 82.0L220 81.0L218.8 81.0L217 80.0L215.8 80.0L214 79.0L212.8 79.0L211 78.0L209.8 78.0L204.2 75.8L203.8 75.0L203.8 73.8L202.8 72.0L202.8 69.8L203.8 68.2L210.2 63.0L211.5 62.5L213.2 61.0L219.8 57.8L221 57.8L225.5 55.5ZM168 232.8L167.5 233.8L165.8 234.0L164 235.0L158.8 235.0L157 236.0L145.5 236.0L141.8 235.5L142 235.0L144.8 235.0L146.8 233.8L150 233.8L151.8 232.8L154 232.8L155.8 231.8L158 231.8L159.8 230.8L162 230.8L163.8 229.8L166.5 230.0ZM110.8 228.0L111.8 226.8L115 226.8L116.8 227.8L119 227.8L121 229.8L120 231.0L116.8 231.0L115 230.0L112.8 230.0ZM184 227.8L183.8 228.5L182 230.0L180.8 230.0L179 231.0L177.8 231.0L173 233.0L171.2 232.8L169.8 230.0L169.8 228.8L170.2 228.0L180.8 223.8L182.8 225.2ZM92.8 222.0L93.8 220.8L97 220.8L98.8 221.8L101 221.8L103 223.8L102 225.0L98.8 225.0L97 224.0L94.8 224.0ZM196.2 215.2L199.8 219.2L199.8 220.5L195.5 223.8L189 227.0L187.2 226.8L186 225.5L184.8 223.0L185 222.2L189.2 219.0L192.5 217.5L194.2 216.0ZM77.2 209.0L79.5 209.0L84 213.2L85 214.8L85 216.0L84.5 216.8L82.2 216.8L77.8 212.5L76.8 211.0L76.8 209.8ZM208 204.8L211.8 208.0L212.5 209.0L212.5 209.8L206.5 216.0L202.8 218.0L199.8 215.5L198.8 214.0L198.8 212.8L199.8 211.2L205.2 205.8L206.8 204.8ZM211.8 194.8L214 194.8L215.8 195.8L217 195.8L218.8 196.8L219.8 196.8L220.5 197.5L219.8 199.5L218.2 201.2L216.8 204.5L215 206.0L213.2 205.8L208.8 202.0L208.8 199.8L211 195.2ZM70 192.8L71.8 194.2L72 196.0L73 197.8L73 200.0L71.8 201.0L70 199.5L69.8 197.8L68.8 196.0L68.8 193.8ZM212 185.2L212.8 184.8L216 184.8L217.8 183.8L223.5 184.0L224 184.8L224 189.0L223 190.8L222.8 192.5L221.5 193.8L219.8 194.0L218 193.0L215.8 193.0L214 192.0L212.2 191.8L211.8 191.0ZM74.5 175.0L75 175.8L75 177.0L71.8 183.5L70.5 184.8L69.2 184.8L68.8 184.0L68.8 182.8L72 176.2L73.2 175.0ZM119 174.2L119.8 173.8L127.5 174.0L128 174.8L128 182.0L129.8 183.8L130.5 183.5L131.8 182.0L131.8 174.8L132.8 173.8L146.5 174.0L155.8 179.8L162.2 177.2L163 178.0L163 197.0L162.5 197.8L152.8 198.0L152 197.5L151.8 181.8L150 179.5L149.2 177.8L147.8 176.2L144.8 174.8L143 174.8L139.2 177.0L136 181.8L136 199.0L136.8 199.8L149 199.8L151.8 201.8L162.5 202.0L163 202.8L162.8 216.5L162 217.0L158.2 216.8L157.8 216.0L157.8 211.8L156.5 210.2L155.8 210.0L154 211.8L154 217.0L153.5 217.8L152.2 217.8L150.8 215.2L147.5 212.2L145 211.0L141.8 211.0L138.2 213.0L132.5 219.0L131 220.0L125.8 220.0L124 219.0L119.2 218.8L118.8 218.0L119 202.2L119.8 201.8L132 201.8L133.5 200.5L133.8 199.8L132 198.0L119.8 198.0L119 197.5ZM220.8 170.2L222 171.8L222 173.0L224 177.8L223.8 180.5L223 181.0L217.8 181.0L216 182.0L212.2 181.8L211.8 181.0L211.8 179.8L210.8 178.0L210.2 175.0L211.2 174.0L217.8 170.8ZM118.8 169.0L118.8 164.8L119.8 163.8L142 163.8L143 164.8L143 166.0L142 167.8L142 169.0L141 170.0L119.8 170.0ZM213 158.8L213.8 159.2L214.2 160.5L216 162.2L219 166.8L218.5 167.8L212 171.0L209 171.5L204.2 164.8L204.2 164.0L211.2 159.0ZM179 156.8L180.5 157.8L193.8 171.2L197 177.8L197 179.0L198 180.8L198 188.0L197 189.8L197 192.0L194.8 196.5L193 198.2L191 201.5L188.5 204.0L181.5 208.8L171 214.0L169.8 214.0L168.8 213.0L168.8 175.8L170.2 174.0L174.8 171.8L176 171.8L181.8 168.8L183.5 168.5L185.8 166.0L185 164.5L182.2 163.8L180 161.5L177.8 158.0ZM200.8 147.8L206.5 151.8L210 155.8L208.5 158.0L202.8 161.5L202 161.5L199.8 159.5L197.8 156.2L194.2 152.8L194.2 152.0L195.2 151.0ZM97.5 140.2L104.8 145.2L105 156.0L107 159.5L112 164.2L113 165.8L113 216.8L112.2 217.5L111 217.0L108.8 217.0L107 216.0L105.8 216.0L104 215.0L102.8 215.0L101 214.0L99.8 214.0L91.2 209.0L89.5 207.0L86.2 205.0L85 203.5L84.5 202.2L81 197.5L80.8 195.8L79.8 194.0L79.8 192.8L78.8 191.0L78.8 176.8L79.8 175.0L79.8 172.8L80.8 171.0L80.8 168.8L85 160.2L86.5 158.5L89 154.2L90.8 152.5L93.5 148.5L95.8 144.0L95.8 142.8ZM189.8 137.8L191 137.8L192.5 138.8L198.5 145.0L198.5 145.8L197.5 146.8L192.8 149.5L192 149.5L188.8 146.5L185.8 142.0L186 140.2ZM110.8 133.8L111.8 132.8L118 132.8L118.8 133.2L119 144.0L121.2 146.5L134 146.8L135.5 145.8L136.8 144.0L137 133.2L137.8 132.8L146 132.8L147 133.8L147 144.0L149.2 146.5L162 146.8L163.8 145.5L164.8 144.2L165 143.0L165.5 142.8L172 149.2L173 150.8L173 152.0L172.5 152.8L167.8 155.5L166.5 156.8L165.5 156.8L165.2 156.0L166.8 154.0L166.2 153.2L165.2 153.2L159.5 159.0L158 160.0L149.8 160.0L146 158.0L143 160.0L115.8 160.0L114.2 159.0L110.8 155.0ZM182.8 124.8L184 124.8L184.8 125.2L185 127.0L189 134.8L188.5 135.8L184 138.0L182 136.5L180.8 134.0L180.8 132.8L179.8 131.0L179.8 129.8L178.8 128.0L180.2 126.0ZM196 119.8L196.8 119.2L197.5 119.8L199 119.8L200.8 120.8L204 120.8L213.8 125.8L215 125.8L216.8 126.8L219 126.8L221 128.5L220.2 129.0L215.8 129.0L214 130.0L211.8 130.0L210 129.0L205.8 129.0L202.2 127.0L196 120.5ZM170 112.8L171.8 114.2L172 116.0L173 117.8L173 120.0L171.8 121.0L170 119.5L169.8 117.8L168.8 116.0L168.8 113.8ZM185.5 107.2L185.8 108.5L185 109.5L185 111.0L184 112.8L184 120.0L182.5 122.0L179.5 123.5L178.8 122.8L178.8 117.8L180.8 114.0L181 112.2L182.5 110.5L183 109.2L185 107.2ZM191.2 106.5L192 107.0L193 109.2L194.8 111.2L196 113.5L199.5 117.2L199 117.8L197 117.0L194 117.5L192 115.5L191.8 113.8L192.8 111.8L190.2 108.8L190.2 108.0ZM174.5 95.0L175 95.8L175 97.0L171.8 103.5L170.5 104.8L169.2 104.8L168.8 104.0L168.8 102.8L172 96.2L173.2 95.0ZM92 86.8L94 88.8L94 92.0L95 93.8L95 98.0L96 99.8L96 103.0L97 104.8L97 108.0L98 109.8L98 114.0L99 115.8L99 118.0L100.2 120.5L102 122.2L103.2 124.5L106 127.8L104.2 130.5L103 129.5L102.5 128.2L97 121.5L95.8 119.0L95.8 115.8L94.8 114.0L94.8 110.8L93.8 109.0L93.8 104.8L92.8 103.0L92.8 99.8L91.8 98.0L91.8 94.8L90.8 93.0L90.8 87.8ZM190.2 86.5L191 85.8L193 85.8L194.8 86.8L200 86.8L201.8 87.8L202.5 88.8L201.5 89.8L198.2 91.2L196.5 92.8L194 93.5L193 92.5ZM91.5 73.2L95.5 75.0L97.2 76.5L107.8 81.8L109 81.8L112.8 83.8L114 83.8L115.8 84.8L118 84.8L122.8 86.8L126 86.8L126.8 87.2L126.8 88.5L126 89.0L122.8 89.0L121 90.0L117.8 90.0L116 91.0L112.8 91.0L110.2 92.2L110 92.8L110 97.0L111 98.8L111 111.0L112 112.8L112 117.2L111.5 118.0L110 116.5L107.8 112.0L107.8 110.8L102.8 101.0L102.8 99.8L96.8 88.0L96.8 86.8L91.8 77.0L91.8 75.8L91 74.5L91 73.8ZM210 57.2L209.2 58.2L206.2 60.0L202 64.0L201 63.5L200.2 60.0L201.2 59.0L203.8 57.8L206 57.8L207.8 56.8L209.2 56.8Z"/><path fill="#ba9d68" stroke="#ba9d68" stroke-width="1.2" stroke-linejoin="round" fill-rule="evenodd" d="M167.8 232.8L166.5 230.2L163.8 230.0L162 231.0L159.8 231.0L158 232.0L155.8 232.0L154 233.0L151.8 233.0L150 234.0L146.8 234.0L144.8 235.2L142 235.5L157 235.8L158.8 234.8L164 234.8L165.8 233.8L167.5 233.5ZM111 228.0L112.8 229.8L115 229.8L116.8 230.8L120 230.8L120.8 229.8L119 228.0L116.8 228.0L115 227.0L111.8 227.0ZM182.5 225.2L180.8 224.0L170.2 228.2L170 230.0L171.2 232.5L173 232.8L174.8 231.8L176 231.8L177.8 230.8L179 230.8L180.8 229.8L182.5 229.5L183.8 228.0ZM93 222.0L94.8 223.8L97 223.8L98.8 224.8L102 224.8L102.8 223.8L101 222.0L98.8 222.0L97 221.0L93.8 221.0ZM199.5 219.2L196 215.5L186.2 221.2L185 223.0L186.2 225.5L187.2 226.5L189 226.8L195.5 223.5L197.2 222.0L198.5 221.5L199.8 220.0ZM77.2 209.2L77 211.0L78 212.5L82.2 216.5L84.5 216.5L84.8 214.8L83.8 213.2L79.5 209.2ZM208 205.0L206.8 205.0L205.2 206.0L200 211.2L199 212.8L199.2 214.5L201.2 216.8L202.8 217.8L206.5 215.8L212.2 209.8L212.2 209.0L211.5 208.0ZM211.8 195.0L211.2 195.2L209 199.8L209 202.0L213.2 205.5L215 205.8L216.5 204.5L218 201.2L219.5 199.5L220.2 197.5L219.8 197.0L218.8 197.0L217 196.0L215.8 196.0L214 195.0ZM70 193.0L69 193.8L69 196.0L70 197.8L70.2 199.5L71.8 200.8L72.8 200.0L72.8 197.8L71.8 196.0L71.5 194.2ZM212.2 185.2L212.2 191.5L214 191.8L215.8 192.8L218 192.8L219.8 193.8L221 193.8L222.5 192.5L222.8 190.8L223.8 189.0L223.5 184.2L217.8 184.0L216 185.0ZM74.5 175.2L73.8 175.0L72.2 176.2L69 182.8L69.2 184.5L70 184.8L71.5 183.5L74.8 177.0ZM119.2 174.2L119.2 197.5L132 197.8L134 199.8L133.8 200.5L132 202.0L119.2 202.2L119.2 218.5L124 218.8L125.8 219.8L131 219.8L132.5 218.8L138.2 212.8L141.8 210.8L145 210.8L147.5 212.0L151 215.2L152.2 217.5L153.5 217.5L153.8 211.8L155.8 209.8L156.5 210.0L158 211.8L158.2 216.5L162.5 216.5L162.5 202.2L151.8 202.0L149 200.0L136.8 200.0L135.8 199.0L135.8 181.8L138.8 177.2L143 174.5L144.8 174.5L147.8 176.0L149.5 177.8L150.2 179.5L152 181.8L152.2 197.5L162.5 197.5L162.8 178.0L162.2 177.5L155.8 180.0L146.5 174.2L132.8 174.0L132 174.8L132 182.0L130.5 183.8L129.8 184.0L127.8 182.0L127.5 174.2ZM121.5 191.0L122.5 191.0L126 194.2L127 195.8L126.2 197.0L125.5 197.0L121.8 193.5L120.8 192.0ZM121.5 179.0L122.5 179.0L126 182.2L127 183.8L126.2 184.8L125.2 184.8L121.8 181.5L120.8 180.0ZM220.8 170.5L217.8 171.0L211.2 174.2L210.5 175.0L211 178.0L212 179.8L212.2 181.5L216 181.8L217.8 180.8L223.5 180.5L223.8 177.8L222.8 176.0L222.8 174.8L221.8 173.0L221.8 171.8ZM119 169.0L119.8 169.8L141 169.8L141.8 169.0L141.8 167.8L142.8 166.0L142.8 164.8L142 164.0L119.8 164.0L119 164.8ZM213 159.0L211.2 159.2L204.5 164.0L204.5 164.8L209 171.2L212 170.8L218.5 167.5L218.8 166.8L216.5 163.2ZM200.8 148.0L195.2 151.2L194.5 152.0L194.5 152.8L198 156.2L200 159.5L202 161.2L202.8 161.2L208.5 157.8L209.8 155.8L206.5 152.0ZM189.8 138.0L186.2 140.2L186 142.0L189 146.5L192 149.2L192.8 149.2L197.5 146.5L198.2 145.8L198.2 145.0L192.5 139.0L191 138.0ZM111 133.8L111 155.0L112 156.5L115.8 159.8L143 159.8L145.8 157.8L149.8 159.8L158 159.8L159.5 158.8L165.2 153.0L166.2 153.0L167 154.0L165.5 156.0L165.5 156.5L166.5 156.5L167.8 155.2L169.5 154.5L172.8 152.0L172.8 150.8L171.8 149.2L165.5 143.0L164 145.5L162 147.0L149.2 146.8L146.8 144.0L146.8 133.8L146 133.0L137.2 133.2L137 144.0L136 145.5L134 147.0L121.2 146.8L118.8 144.0L118.5 133.2L111.8 133.0ZM182.8 125.0L180.2 126.2L179 128.0L180 129.8L180 131.0L182.2 136.5L184 137.8L188.5 135.5L188.8 134.8L184.8 127.0L184.5 125.2ZM196.2 119.8L196.2 120.5L202.2 126.8L205.8 128.8L210 128.8L211.8 129.8L214 129.8L215.8 128.8L220.8 128.5L219 127.0L216.8 127.0L215 126.0L213.8 126.0L204 121.0L200.8 121.0L199 120.0L197.5 120.0L196.8 119.5ZM170 113.0L169 113.8L169 116.0L170 117.8L170.2 119.5L171.8 120.8L172.8 120.0L172.8 117.8L171.8 116.0L171.5 114.2ZM185.5 107.5L185 107.5L183.2 109.2L182.8 110.5L181.2 112.2L181 114.0L179 117.8L179 122.8L179.5 123.2L182.5 121.8L183.8 120.0L183.8 112.8L184.8 111.0L184.8 109.5L185.5 108.5ZM191.2 106.8L190.5 108.8L193 111.8L192 113.8L192.2 115.5L194 117.2L197 116.8L199 117.5L199 116.8L195.8 113.5L194.5 111.2L192.8 109.2L192.2 107.8ZM174.5 95.2L173.8 95.0L172.2 96.2L169 102.8L169.2 104.5L170 104.8L171.5 103.5L174.8 97.0ZM92 87.0L91 87.8L91 93.0L92 94.8L92 98.0L93 99.8L93 103.0L94 104.8L94 109.0L95 110.8L95 114.0L96 115.8L96 119.0L97.2 121.5L99 123.2L100.2 125.5L102.8 128.2L103.2 129.5L104.2 130.2L105.8 127.8L103 124.5L101.8 122.2L100 120.5L98.8 118.0L98.8 115.8L97.8 114.0L97.8 109.8L96.8 108.0L96.8 104.8L95.8 103.0L95.8 99.8L94.8 98.0L94.8 93.8L93.8 92.0L93.8 88.8ZM190.5 86.5L193.2 92.5L194 93.2L196.5 92.5L198.2 91.0L201.5 89.5L202.2 88.8L201.8 88.0L200 87.0L194.8 87.0L193 86.0L191 86.0ZM91.5 73.5L91.2 74.5L92 75.8L92 77.0L97 86.8L97 88.0L103 99.8L103 101.0L108 110.8L108 112.0L110.2 116.5L111.5 117.8L111.8 112.8L110.8 111.0L110.8 98.8L109.8 97.0L109.8 92.8L110.2 92.0L112.8 90.8L116 90.8L117.8 89.8L121 89.8L122.8 88.8L126 88.8L126.5 88.5L126.5 87.2L122.8 87.0L118 85.0L115.8 85.0L114 84.0L112.8 84.0L109 82.0L107.8 82.0L97.2 76.8L95.5 75.2ZM209.8 57.2L207.8 57.0L206 58.0L203.8 58.0L201.2 59.2L200.5 60.0L201.2 63.5L202.5 63.5L206.2 59.8L209.2 58.0Z"/></svg>` },
  { id: 'op', nome: 'Ordem Paranormal', sub: 'Horror investigativo', icone: `<svg aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 500" fill="none"><path stroke="#2e1735" stroke-width="31.7" d="M377 284C377 286 376 293 375 296C375 299 372 306 370 309C363 320 361 324 354 334C352 337 347 344 346 345C344 348 339 353 335 356C333 357 326 362 323 365C321 367 317 371 313 373C309 375 305 378 303 379C306 377 310 374 312 371C316 367 327 353 332 347C333 346 338 340 340 338C340 338 341 337 340 336C340 336 339 334 339 333C339 332 340 329 341 328C341 326 344 323 344 322C344 321 344 320 344 320C344 320 341 325 340 326C340 327 337 329 336 331C328 341 325 346 319 356C316 361 313 366 311 368C307 371 299 377 287 385C282 388 273 393 273 394C282 391 293 387 298 385C300 384 308 380 311 378C315 376 319 374 323 371C326 369 332 365 335 362C339 359 344 355 345 353C345 352 346 351 347 350C348 349 353 346 353 346C353 345 349 346 349 346C349 345 354 343 356 342C354 343 349 346 349 346C348 346 362 332 363 332C363 331 363 331 363 331C358 337 344 349 338 355C335 357 329 362 327 364C322 367 318 370 316 371C307 376 298 383 290 386C285 389 280 391 279 391C278 392 278 392 277 392M172 336C172 336 172 336 172 336C173 338 177 341 178 341C178 341 175 339 173 338C171 337 162 327 162 327C162 327 165 336 167 340C168 344 170 351 171 354C170 352 169 347 168 341C166 337 163 328 163 327C162 325 160 320 159 319C159 320 162 327 164 331C165 332 167 335 168 337C169 338 171 340 173 340C173 341 174 340 174 339C175 339 175 338 175 338C174 339 177 345 180 350C183 354 188 361 189 363C189 365 190 367 191 368C193 370 209 381 211 383C212 384 212 384 212 384C211 384 208 384 208 384C207 384 206 384 207 385C208 386 218 392 221 393C224 394 226 395 228 394C229 394 229 394 229 394C229 394 219 391 216 390C215 389 212 387 211 387C209 386 196 383 195 382C193 382 189 380 188 379C187 379 186 377 185 376C185 376 184 372 182 370C181 369 179 367 177 365C176 365 172 362 171 361C171 361 168 357 167 357C167 356 167 355 167 355C168 355 168 355 169 355C169 356 175 364 176 365C179 367 183 370 186 372C188 372 188 372 189 372C189 371 188 369 187 367C186 366 180 360 177 356C174 354 168 347 167 346C164 344 158 341 157 341C157 342 157 342 157 343C158 344 165 352 168 355C171 359 172 362 173 362C172 362 170 361 169 360C164 355 157 345 150 338C148 336 143 328 141 326C138 322 137 321 136 319C138 321 147 337 152 344C153 345 154 348 155 349C156 351 158 353 159 355M159 355C159 355 159 355 159 355C157 355 152 348 150 344C147 340 145 335 144 332C142 329 139 323 137 320C136 319 132 309 131 307C130 306 127 297 126 293C125 288 124 285 124 284C125 288 125 292 126 296C127 299 133 315 136 322C137 325 139 329 142 334C143 337 147 343 149 346C152 351 154 355 156 357C158 358 163 362 163 363M156 352C156 352 157 353 158 354C159 355 165 363 167 365C167 365 169 367 169 367C170 368 173 370 173 370M202 205C202 205 202 203 202 203C202 203 199 194 198 191C198 189 198 180 198 178C199 176 201 168 203 166C204 163 208 157 210 154C213 151 218 144 219 143C220 142 222 140 224 139C225 138 231 136 234 135C236 134 247 131 249 130C250 130 257 131 261 133C267 134 271 136 274 137C275 138 284 146 285 147C288 150 291 154 292 157C293 159 296 166 298 169C300 175 301 183 301 184M292 153C292 153 292 153 293 153C293 154 296 160 298 165C300 171 301 175 301 179C302 182 302 190 302 193C301 197 299 202 299 204C298 205 298 206 298 207M296 166C297 168 299 176 299 179C300 185 300 193 299 194M299 198C299 198 299 199 299 199C299 199 298 199 298 198C298 198 298 198 298 198M209 159C209 159 209 159 209 158C209 158 218 151 218 150C218 149 217 150 209 155C208 156 206 156 206 157C205 157 205 157 205 156C205 156 208 152 210 151C212 149 215 146 217 145C219 145 222 145 224 145C225 145 226 145 226 144C227 144 228 143 228 143C230 142 236 139 238 139C240 138 243 138 245 138C247 138 252 139 257 140C259 141 270 143 271 144C273 145 279 148 280 149C281 149 282 150 283 150M265 143C266 143 268 144 269 144C271 144 276 147 279 149C280 151 288 157 290 159C292 161 294 163 296 166M329 138C328 138 326 131 325 130C324 129 322 127 321 124C319 122 318 120 317 119C314 117 307 110 307 110C307 110 292 101 285 98C280 96 273 94 271 93C270 93 250 91 244 91C241 92 234 93 229 94C224 96 217 98 214 99C212 100 206 104 203 105C201 107 194 113 192 115C187 119 181 126 180 128C180 128 179 130 178 130M211 96C209 98 205 102 203 104C200 107 195 112 192 114C185 122 180 128 178 129"/><path stroke="#a792b3" stroke-width="31.7" d="M418 48C418 49 418 50 418 51C418 55 417 77 418 81C418 83 419 98 419 98C419 99 417 102 416 103C413 107 412 109 410 114C406 120 400 134 396 141C395 143 395 143 394 144C394 143 394 141 394 140C394 138 397 129 398 125C400 119 406 105 407 99C408 95 410 89 411 85C414 78 415 72 415 72C413 79 408 94 406 100C404 103 399 113 399 113C395 121 387 146 385 154C383 160 381 163 380 167C378 170 375 177 375 179C374 182 374 184 375 186C376 193 379 206 380 206C380 206 381 203 381 202C383 197 388 180 390 173C393 166 400 148 401 145C402 141 405 134 406 130C407 126 413 114 414 111C415 109 415 108 416 106C413 112 408 128 406 133C405 136 402 143 400 146C398 151 395 157 393 160C392 161 391 163 391 163M441 101C441 100 441 100 441 100C441 100 439 103 438 105C437 107 436 109 436 110C436 116 436 127 436 131C436 132 436 134 436 135M472 122C471 124 470 125 469 127C468 129 464 136 463 139C461 142 457 148 455 151C453 155 450 160 448 164C447 166 444 174 443 176C443 179 445 191 447 205C448 212 450 227 450 235C450 235 451 258 451 265C451 271 451 275 451 275C451 274 451 255 451 247C451 238 452 223 452 215C453 205 455 192 456 184C456 181 457 173 458 169C458 164 459 161 461 155C462 151 465 143 466 141C469 130 468 127 468 127C467 128 462 146 459 154C456 162 449 178 449 181C449 182 449 184 449 186C449 188 450 198 451 201C451 204 452 206 452 207C452 206 459 182 460 178C462 164 465 150 465 150C464 153 460 169 459 177C458 186 456 201 454 206C453 209 453 216 453 219C453 220 454 225 453 226C453 229 453 233 453 233C453 229 453 223 454 219C456 208 461 180 462 173C463 170 464 163 465 159M428 171C427 169 427 166 427 165C427 162 426 152 426 149C426 147 426 134 426 132C425 139 421 151 419 157C418 160 410 179 407 186C399 204 392 222 389 229C387 233 385 240 385 243C385 243 386 243 386 242C388 241 393 234 394 232C396 229 399 223 401 220C403 217 406 209 407 206C409 203 415 184 417 178C419 175 422 169 423 166C424 164 426 163 427 162C426 164 422 171 420 175C417 181 413 191 412 194C411 196 410 198 409 200C407 203 404 208 402 211C400 215 399 219 397 224C396 226 394 234 393 238C392 241 391 249 390 251C390 252 387 260 387 260C393 247 409 208 410 203C412 197 416 191 416 190C411 203 409 208 404 219C402 222 401 227 399 232C398 235 395 243 394 246C393 253 391 265 391 267C391 268 393 279 393 279C394 288 393 295 393 295C393 295 392 275 391 264C390 258 390 255 389 254C389 253 389 262 389 267C389 271 390 278 390 281C391 286 392 291 392 292C391 283 388 274 387 270C386 268 384 263 383 262C384 263 387 270 389 274C391 278 393 284 394 288C394 288 394 294 394 296C393 297 391 305 390 308C388 312 386 318 384 321C382 326 374 342 370 348C365 358 353 375 352 376C354 372 357 368 360 364C365 357 374 344 378 338C387 325 401 306 405 301C407 298 414 286 415 283C415 284 407 304 404 310C400 319 393 333 390 338C385 345 372 363 372 363C376 360 379 357 383 353C394 343 410 326 414 322C417 319 424 313 426 312C428 310 433 303 434 302C434 301 435 299 435 297C435 294 435 289 434 284C433 276 431 261 430 253C430 245 428 226 428 223C428 219 429 211 429 209C430 203 432 197 432 196C432 199 431 217 431 225C431 241 432 268 432 272C432 276 431 282 430 285C429 289 426 295 424 298C422 303 419 307 415 311C414 313 412 315 411 316C409 318 407 319 405 319C404 320 403 320 402 320C402 320 404 317 405 316C408 312 411 307 413 304C416 297 421 285 424 276C425 272 428 263 428 261C429 259 430 253 430 250C430 248 429 247 429 247C428 247 428 247 427 248C425 250 422 257 420 260C416 269 405 299 403 302C401 307 399 310 398 311C398 309 399 307 399 306C403 298 410 281 412 277C415 269 421 251 423 247C424 245 427 238 428 236C428 233 429 228 429 228C428 229 419 246 416 253C412 260 405 275 401 283C399 288 397 291 395 293C396 291 406 273 409 265C412 258 419 243 423 236C428 227 428 224 428 223C426 228 419 242 415 250C412 258 406 272 403 280C402 283 399 289 398 292C396 297 395 298 395 299M351 318C351 319 351 319 351 319C351 319 352 316 353 314C354 313 359 304 360 302C362 299 364 293 366 290C368 285 370 282 373 277C376 272 378 268 379 264C379 260 380 258 380 257C378 263 371 278 370 280C367 285 365 287 363 292C362 295 359 302 358 304C358 305 355 310 354 311C354 312 350 323 350 324C350 324 350 324 350 324M371 214C371 215 371 215 371 215C371 216 365 237 362 245C361 249 353 268 351 272C349 276 346 282 344 285C340 292 335 296 334 297C336 296 341 291 343 288C346 285 358 268 361 264C365 257 373 247 373 246C374 244 374 241 374 239C373 236 372 229 370 224C368 219 367 216 366 210C366 206 365 197 364 194C364 194 364 193 364 193C363 194 358 204 357 206C354 210 352 215 349 217C347 220 342 227 340 228C338 230 331 234 327 236C325 237 316 239 312 240C308 241 303 242 298 242C292 243 286 244 282 245C280 246 274 250 272 252C269 254 265 260 264 264C262 267 260 274 259 277C259 279 259 282 259 283C259 285 260 288 261 290C262 291 264 293 266 293C267 294 270 294 272 294C275 294 281 292 285 290C288 288 294 284 296 282C299 280 303 275 305 273C307 269 311 263 313 260C315 257 317 252 317 251C317 250 317 249 316 249C316 249 313 250 312 251C310 252 305 256 301 259C296 264 285 276 281 282C275 290 267 302 264 307C262 310 260 315 260 316C260 316 260 317 261 318C262 319 264 320 266 320C269 321 277 321 279 321C281 320 308 316 310 315C311 315 311 315 311 315C313 315 316 314 318 313C319 312 322 310 323 309C326 306 331 299 332 298C334 295 336 289 337 285C338 282 339 273 339 269C339 265 339 257 338 257C338 256 337 256 337 256C336 256 335 257 333 259C330 262 319 279 314 286C312 289 307 295 304 298C302 301 296 306 293 309C291 311 291 312 290 315C289 316 284 323 281 325C279 329 275 334 272 338C272 339 271 341 271 342C271 343 273 343 275 342C278 342 282 340 286 337C290 335 296 332 299 330C303 328 307 325 309 323C310 322 312 320 312 319C310 320 289 327 281 330C274 332 264 335 262 336C257 337 251 338 248 338C245 338 237 337 234 336C231 336 222 333 218 332C216 332 213 330 212 329C210 328 203 323 201 322C199 320 193 318 190 317C191 318 192 319 195 321C198 323 204 326 206 329C213 335 218 338 219 339C217 338 214 337 213 337C211 336 205 331 201 327C198 324 195 322 192 318C191 316 189 314 187 313C186 312 186 312 185 311C185 311 187 316 187 316C186 316 184 316 182 315C181 314 174 306 173 305C171 302 166 296 165 295C164 293 160 285 159 282C158 281 156 273 154 269C153 265 149 256 149 256C147 253 147 247 147 242C147 238 147 229 147 225C147 221 148 214 148 214C148 214 155 218 160 220C163 221 170 224 174 225C177 226 184 227 188 227C191 228 199 227 201 227C205 226 210 224 213 223C216 222 225 219 226 218C228 216 235 210 236 208C237 207 239 204 240 203C240 202 242 197 242 196C243 194 244 186 244 185C245 184 246 184 247 184C248 184 250 185 252 186C254 187 258 191 260 194C261 196 266 204 266 204C266 204 267 205 268 204C268 204 270 201 271 200C273 197 274 196 274 194C274 192 273 182 273 182C272 181 271 177 271 176C270 175 268 173 266 173C264 172 262 170 260 169C258 168 251 165 249 165C248 165 244 165 243 166C241 167 238 169 236 170C234 172 232 173 231 175C230 176 228 179 228 180C228 181 225 191 225 193C225 196 225 205 225 207C225 211 224 216 223 220C223 223 221 230 219 234C218 237 214 243 212 246C210 249 206 255 203 257C201 258 199 260 197 260C196 261 192 262 190 261C188 261 186 260 185 259C184 257 182 256 182 255C181 255 178 253 176 252C175 251 174 251 173 251C172 251 172 252 173 253C174 256 184 268 189 276C191 278 208 296 209 298C211 300 213 302 214 302C218 305 223 307 226 308C228 309 231 310 233 310C235 310 238 310 240 310C242 309 244 308 246 308C247 307 248 305 249 304C250 303 251 301 251 300C251 299 252 291 251 288C251 286 250 283 250 281C249 279 248 277 248 276C247 275 246 274 245 274C244 273 241 273 240 273C238 273 235 273 234 274C232 275 228 278 227 278C227 278 226 275 226 274C227 271 229 263 231 260C232 258 237 249 239 246C241 241 244 237 246 236C247 235 248 235 248 235C249 235 249 238 248 239C248 241 245 245 242 248C238 252 236 254 236 254C237 254 240 252 241 252C244 251 260 237 266 233C267 232 271 228 271 228C272 227 275 225 276 224C277 223 281 222 283 222C285 222 291 223 297 224C298 224 302 225 303 226C303 226 304 229 306 231C306 231 307 232 307 233C308 233 310 234 311 234C314 234 325 233 330 232C332 231 335 230 335 230C335 230 335 230 335 229C333 229 328 229 325 229C323 230 319 231 319 232C319 232 318 234 317 234C317 235 313 237 310 237C306 238 297 240 292 241C286 242 278 244 276 246C274 246 273 247 273 248C273 249 274 251 275 252C276 253 281 255 283 255C286 256 291 257 293 258C296 258 300 258 302 258C305 257 308 256 310 256C314 254 322 250 325 248C329 246 336 243 339 242C340 242 341 242 343 242C343 242 344 242 345 242C346 241 348 238 349 236C351 230 355 215 355 212C355 211 356 206 355 204C355 202 354 200 353 199C353 199 350 196 349 196M391 336C390 337 389 339 389 341C389 341 372 360 370 362C370 363 367 366 365 367C364 368 359 374 357 377C355 380 352 384 350 390C348 394 344 402 344 403C342 406 339 410 336 413C332 418 324 428 321 431C322 430 323 429 325 427C326 426 335 418 335 418C342 414 349 410 350 410C348 412 344 417 341 420C337 423 331 426 328 428C326 429 320 434 318 436C318 436 315 438 313 439C312 439 307 442 307 442C309 442 316 437 317 436C319 435 324 430 327 427C329 425 334 418 336 416C336 415 336 414 337 413C337 413 336 412 335 412C334 412 328 414 323 416C319 418 304 426 303 426C301 426 299 426 298 427C298 427 305 425 309 423C311 422 319 418 321 416C323 415 330 410 334 407C337 404 342 400 342 400C340 400 336 402 332 406C329 408 322 413 319 416C314 419 310 421 307 424C306 424 298 428 297 428C294 429 287 432 285 433C281 434 278 435 275 437C295 431 307 427 311 426C314 425 315 425 316 425C316 425 314 429 314 429C315 429 316 430 316 430C316 430 316 432 316 432C316 432 317 433 318 434C320 434 322 434 324 433C328 432 333 431 338 429C343 428 352 424 358 423C359 422 361 421 362 420C364 418 369 412 370 410C371 409 376 400 378 398C380 395 385 389 387 385C390 381 392 379 394 375C396 371 398 368 401 364C408 357 411 352 412 351C407 356 398 364 390 371C388 374 382 380 380 381C380 381 378 383 377 383C376 383 375 383 375 382C374 381 371 375 371 374C370 373 369 373 369 373C368 374 364 383 362 386C361 390 357 398 356 402C354 406 354 408 354 409C355 409 356 408 357 407C359 405 362 400 365 395C368 389 371 383 371 382C370 382 369 383 368 386C365 389 360 396 359 398C358 399 356 402 355 402C354 403 349 405 348 406M375 387C375 387 377 384 377 384C376 387 366 403 362 410C360 414 357 418 355 420C352 423 350 425 348 426M346 204C346 205 346 205 346 205C346 206 345 203 344 202C344 201 343 189 342 188C342 187 340 179 340 175C338 170 337 166 335 161C336 163 338 171 339 175C340 179 341 183 342 189C342 191 343 196 343 196C343 197 344 200 345 201C345 201 346 201 346 201C347 200 347 197 347 196C347 193 347 186 346 183C345 175 343 164 341 161C340 156 338 155 338 155C338 156 341 160 344 166C348 171 350 174 352 176C354 178 359 182 361 183C360 182 353 173 352 171C352 171 348 167 348 167C349 167 351 168 352 170C354 171 357 174 358 175C359 176 360 179 361 179C360 179 354 174 351 172C350 171 343 163 342 162C341 161 340 161 340 161C339 160 337 155 337 154C337 154 338 152 339 151C339 151 339 148 339 146C339 145 339 142 339 142M337 156C337 156 337 156 337 156C335 155 330 149 329 149C329 149 325 148 323 146C319 144 314 141 310 139C309 139 308 138 307 138M302 132C302 132 302 132 302 132C302 133 308 137 311 140C313 142 316 144 316 145C316 145 311 140 309 138C305 135 304 134 304 134C306 135 312 137 315 138C316 139 317 140 318 140C318 141 320 144 321 144C321 144 322 144 322 144C323 144 324 145 324 146C324 145 319 135 319 135C318 134 316 132 315 130C313 128 311 127 310 126C310 126 308 124 307 124M311 125C311 125 311 125 310 125C310 124 308 122 307 121C305 120 302 118 298 115C296 114 294 113 293 113C292 112 289 111 288 110C286 110 284 109 283 108C282 108 280 107 277 106C275 105 273 105 272 104C274 105 275 105 277 105C279 106 286 110 288 111C290 112 292 113 294 114C295 114 296 116 297 116C298 117 300 119 300 120M172 150C172 150 172 150 172 150C172 149 194 136 195 135C196 133 198 133 198 133C198 133 198 133 198 133M179 146C179 146 177 146 177 146C178 144 179 143 179 141C180 139 186 130 187 130C188 128 189 127 191 126C198 121 208 113 213 110C217 107 220 106 223 105C224 105 232 102 234 102C237 101 260 102 260 102C261 102 265 102 267 102C271 103 273 103 274 103M339 147C339 146 338 145 338 144C338 144 337 140 337 138C336 136 332 128 331 126C330 123 328 121 321 111C319 109 316 106 312 102C310 100 298 92 298 92C296 91 281 83 276 82C273 81 260 77 256 77C254 77 248 78 244 78C235 80 213 87 209 89C207 90 199 94 196 96C190 101 183 106 182 108C180 110 179 111 177 113C176 114 175 117 174 118C173 119 171 120 171 121C171 121 171 123 171 123C171 123 169 126 169 126C168 127 168 133 168 133C167 133 166 133 166 133C165 133 163 137 163 139C162 140 162 143 162 143C161 143 161 143 160 143C160 144 161 149 162 149C162 149 166 150 167 150C167 150 167 150 168 150M172 148C171 149 171 149 171 150C171 150 169 151 168 153C167 154 165 157 165 157C165 157 162 169 162 171C161 174 161 182 160 185C160 189 159 197 158 199C157 200 156 201 156 201C155 200 155 196 155 190C155 185 155 180 155 176C156 172 157 166 158 163C158 162 159 161 159 160C159 160 155 165 153 169C149 175 139 192 136 196C135 198 135 198 134 199C134 198 145 181 149 175C151 171 159 154 160 154C158 158 156 161 155 165C154 169 152 176 151 179C150 183 148 188 147 190C145 193 141 199 140 200C138 203 135 205 134 206C136 205 142 202 145 200C150 196 155 191 156 190C146 195 138 198 129 202C118 207 116 207 115 207M82 48C82 50 82 50 82 51C82 55 82 66 82 67C82 68 81 75 80 81C79 93 78 98 78 100C78 102 82 108 83 112C90 125 100 144 104 151C106 157 112 171 115 178C117 185 124 202 125 204C125 206 127 208 128 209C129 211 130 211 130 211C131 209 131 203 131 200C130 197 129 190 127 186C124 177 122 173 121 173C121 174 123 177 124 178C124 179 126 181 127 182C128 183 130 184 132 184C134 184 136 183 137 182C140 179 144 177 145 175C146 174 146 173 146 173C145 173 139 178 135 180C132 183 129 185 128 185C133 183 148 173 151 170C147 172 131 186 130 186C130 186 130 186 129 186C126 180 123 172 119 160C117 154 112 142 108 132C107 129 105 123 103 120C100 115 98 111 97 107C96 104 88 82 88 81C88 80 87 76 87 75C86 72 84 66 83 63C83 71 83 89 83 92C83 96 84 102 85 105C86 108 89 114 91 118C96 127 102 139 105 146C108 153 114 167 116 174C118 177 120 184 122 188C122 191 124 198 125 201C124 200 121 193 119 190C116 182 111 168 108 161C106 154 100 141 97 134C94 127 89 119 88 117C88 119 93 134 97 143C100 151 106 167 107 172C112 190 118 208 120 215C122 221 124 233 125 235C125 234 122 227 121 221C119 214 116 200 113 190C111 181 108 168 107 161C106 157 105 150 104 146C103 141 102 138 102 137M152 320C152 320 152 321 152 321C152 320 150 318 149 316C148 315 145 307 144 306C144 306 144 305 143 305C143 305 154 326 154 326C154 326 149 316 148 315C147 314 141 305 140 302C138 299 134 291 134 290C134 290 132 282 131 278C131 277 128 269 127 266C126 261 125 256 125 253C125 251 126 240 126 238C126 229 123 208 123 207C123 208 123 228 123 237C123 242 123 247 124 251C125 256 125 257 126 257C126 257 127 255 127 253C128 248 130 235 130 225C131 216 131 200 130 198C130 198 130 218 130 226C130 230 131 237 131 241C132 248 134 256 134 258C134 258 131 257 129 257C128 258 125 258 124 259C124 259 131 260 131 260C127 260 117 258 116 258C115 258 112 258 109 258C109 257 110 254 110 252C110 249 110 244 109 241C108 236 102 224 102 224C104 224 114 225 116 225C119 225 120 225 120 225C120 224 118 224 117 223C115 223 112 222 110 222C107 222 104 223 104 223C105 223 108 223 109 223C111 223 115 222 116 222C118 221 120 220 122 219C119 223 116 227 115 231C114 234 112 241 111 245C111 247 111 251 111 252C111 254 111 256 112 257C112 257 113 257 114 257C115 257 116 255 117 253C118 251 119 245 119 242C119 240 119 238 119 236C119 235 118 233 117 232C116 232 115 232 114 232C112 233 105 240 104 240C103 240 102 240 102 240C101 239 100 237 99 234C99 232 98 225 97 221C96 217 95 213 93 208C91 203 88 196 87 192C85 189 81 180 81 179C82 180 84 182 85 183C86 185 94 203 96 209C108 234 109 235 109 235C109 233 107 228 105 223C102 216 93 199 91 196C90 193 87 186 86 182C84 178 82 173 82 172C81 173 82 174 82 175C83 176 86 181 88 186C92 193 99 209 100 212C101 216 103 226 103 227C102 222 101 218 99 213C96 206 92 195 89 186C87 178 82 161 80 157C80 155 78 151 77 149C77 149 77 149 77 148M74 123C74 125 71 157 71 157C71 159 71 161 72 163C72 165 80 183 84 190C87 197 94 210 97 216C98 218 100 220 100 220C100 219 99 215 99 213C98 209 97 203 96 199C95 197 91 189 90 187C89 184 87 179 86 174C85 168 84 163 83 160C81 156 80 153 80 149C80 147 79 144 78 143C78 142 76 135 76 135C76 135 76 142 76 146C77 160 80 176 80 177C80 177 81 178 81 179M62 134C62 134 62 134 62 134C62 131 62 126 63 122C63 120 63 114 63 110C64 110 64 110 64 110C65 108 58 98 57 97C57 97 58 97 58 97M30 120C30 120 30 120 30 120C30 121 31 123 32 124C34 129 35 132 38 136C46 149 57 167 58 169C57 169 57 170 56 174C54 177 53 182 52 187C51 192 49 210 48 218C48 225 46 240 46 247C46 251 47 258 47 260C47 260 48 261 48 261M54 171C54 171 54 170 54 170C55 175 55 180 55 184C56 190 54 207 54 214C53 225 51 256 51 258C50 261 50 265 49 269C48 271 49 276 49 277C49 276 49 256 49 247C48 239 47 224 47 217C46 207 45 195 44 188C43 184 38 160 38 157C37 152 37 142 37 141C37 143 39 150 40 153C42 157 45 164 47 168C49 173 57 186 57 187C58 186 56 181 54 177C51 170 44 155 42 151C39 147 35 139 34 137C34 137 34 136 34 136C34 138 36 142 38 147C42 154 50 171 51 173C54 177 56 179 57 180C57 179 52 171 50 167C48 164 44 156 43 154C41 151 37 144 34 141C31 136 29 132 29 130C29 130 29 129 29 129M30 126C30 127 31 127 31 128C31 131 32 139 32 143C33 151 36 167 37 174M105 287C105 287 105 287 105 286C105 286 90 255 86 248C83 242 76 228 74 223C71 214 69 207 68 203C67 202 68 199 68 197C68 195 68 195 68 194C68 198 67 218 66 226C66 229 65 236 64 239C64 244 63 247 63 253C63 256 63 263 63 267C63 271 62 279 61 283C61 286 58 297 59 298C59 299 59 300 60 301C60 301 70 311 72 312C73 314 80 319 83 321C86 323 91 327 93 330C98 334 107 346 112 351C114 354 120 362 120 362C120 363 127 372 128 373C129 375 134 382 136 384C137 386 139 387 140 388C141 388 144 388 145 388C146 388 148 387 150 387C150 387 151 387 151 388C155 394 159 400 159 400C158 398 148 382 144 375C140 369 131 356 126 349C124 347 120 342 120 342C121 344 133 361 138 368C140 371 144 377 146 379C149 384 153 393 153 394C151 391 147 386 145 382C141 375 131 357 131 356C129 354 123 346 122 344C120 342 119 339 119 339C120 339 128 346 130 349C132 351 142 365 143 367C141 366 138 361 135 357C129 346 123 338 120 332C114 321 105 300 104 300C104 300 106 304 106 305C106 305 107 306 107 307C108 307 109 307 109 306C109 305 111 295 111 293C112 290 115 281 115 280C117 276 119 267 119 266C120 265 120 265 120 265C120 265 116 273 115 274C112 279 110 288 109 294C109 290 109 270 108 266C108 260 107 256 106 252C105 249 103 242 102 239C103 245 107 262 109 271C112 281 113 286 112 287C112 287 109 289 109 290C108 291 107 292 107 293C106 293 105 293 104 293C104 293 103 292 102 292C101 290 97 284 95 280C92 273 85 257 82 252C77 242 74 237 71 233C72 236 81 253 83 257C86 262 95 283 96 287C97 288 99 296 100 300C103 310 103 314 103 314C102 314 99 309 98 306C94 297 84 269 82 265C81 263 77 256 75 253C73 250 71 250 71 250C70 250 70 255 70 260C71 268 72 288 72 295C72 298 72 302 72 303C73 302 74 298 75 297C75 295 77 288 78 284C78 280 78 274 78 270C77 264 73 253 72 251C71 250 70 249 70 249C69 250 68 252 67 254C66 256 65 264 65 268C65 272 65 279 66 283C66 286 68 295 69 298C70 299 70 299 71 300C72 299 73 299 73 298C73 297 74 295 75 294C75 294 76 294 76 294C77 295 104 330 114 343C117 347 120 350 120 350C119 348 117 343 115 339C111 334 101 321 97 315C91 308 82 299 77 294C73 291 73 290 73 289C73 289 76 290 77 291C80 294 84 297 87 302C94 309 102 318 110 325C114 329 117 332 118 335C121 337 124 343 124 344C122 343 122 343 121 342C119 340 116 334 114 330C112 326 110 320 108 316C107 312 101 291 101 289C101 289 101 289 101 289C103 289 104 290 106 291C108 293 111 299 112 301C113 303 118 316 121 327C122 332 124 335 125 337C125 336 126 336 125 335C125 331 118 309 117 306C116 304 112 295 111 292C111 291 111 289 111 288C111 286 110 284 109 282C108 280 107 279 106 278C106 278 105 279 105 279C104 280 98 288 97 290C96 291 93 294 92 295C90 296 87 298 86 299C85 299 82 300 80 300C80 300 76 300 75 300C75 300 76 301 76 301C79 305 95 321 96 323C98 325 103 332 105 334C107 337 116 355 117 355C117 355 117 355 117 355M299 358C298 359 295 362 294 362C292 364 276 375 269 380C268 381 265 382 264 383C262 384 260 386 259 386M275 377C275 377 275 377 275 377C276 378 284 373 287 370C290 368 293 365 297 361C302 356 308 347 310 345C311 343 312 341 312 341C311 342 299 354 292 361C286 367 272 378 269 380C266 383 263 384 263 384C263 384 270 380 272 378C279 373 282 370 282 369C281 369 276 373 272 376C267 381 260 388 259 389C263 386 266 383 271 380C278 375 284 371 285 370C280 375 266 386 263 388C261 389 258 390 257 390C260 389 265 387 269 384C271 384 279 378 280 378C276 381 260 392 257 393C256 393 255 394 255 394C254 396 255 399 255 399C256 399 255 396 255 395C254 394 253 391 251 390C249 387 244 383 240 380C237 378 232 373 229 371C226 369 221 366 220 364C219 364 219 363 219 363C220 364 225 369 228 372C230 375 234 379 238 383C239 385 241 386 242 387C243 387 246 388 247 388C249 388 251 388 252 388C254 387 259 383 262 380C270 373 272 369 273 368C273 368 271 368 268 369C264 370 257 371 253 372C250 373 242 374 238 374C236 374 235 374 235 374C235 373 241 372 246 371C250 370 272 367 276 367C281 366 285 364 288 364C284 364 263 367 258 367C254 368 245 368 244 368C239 368 234 367 230 365C229 365 228 364 227 364C242 364 262 365 262 365C257 365 237 366 234 365C230 365 224 365 221 364C218 362 212 359 209 358C206 356 201 352 199 350C199 349 197 346 197 346M193 345C193 346 193 346 193 347C193 347 198 354 201 357C204 360 209 366 211 368C212 369 215 371 216 372C217 373 224 379 226 381C228 382 235 385 236 386M364 356C360 360 358 363 355 365C353 367 348 371 343 373C340 376 334 379 331 380C330 380 328 380 328 380C328 380 328 380 327 380M390 281C390 281 389 283 389 283C389 284 389 290 388 295C387 299 385 309 385 311C384 313 382 321 380 324C379 327 376 332 375 334C374 335 374 335 373 336M388 276C388 277 388 278 388 279C388 279 386 301 384 308C384 311 381 318 380 320C379 323 376 329 374 332C372 336 369 341 368 343C366 345 363 350 359 354C357 357 352 362 351 364C351 364 345 371 342 373C342 373 333 380 333 381C331 382 314 392 308 395C303 397 288 402 281 404C277 405 269 406 268 406C267 406 244 405 240 405C236 404 230 404 228 403C224 403 218 402 215 400C210 398 190 389 178 384C173 381 169 379 165 376C160 373 156 371 154 369C153 368 141 355 136 349C133 346 131 343 129 339C120 324 116 315 116 313C122 327 132 345 133 346C133 346 137 351 140 355C142 358 146 362 147 363M87 350C87 351 88 351 88 351C91 353 95 358 97 361C99 364 104 368 106 371C109 373 113 376 118 379C121 380 127 386 130 387C133 390 137 392 137 393C136 392 131 386 128 383C123 379 119 375 118 375C118 376 118 377 119 379C121 383 124 389 125 392C127 396 129 402 130 407C131 409 132 412 132 414C132 414 131 414 131 414C130 413 128 411 127 410C125 407 120 401 118 398C115 394 113 391 110 386C108 383 104 377 103 374C102 373 101 370 100 369C101 372 104 376 107 380C124 401 127 404 128 405C128 404 127 401 127 400C126 396 123 389 121 387C119 384 115 379 113 377C114 378 117 387 118 389C119 390 131 415 132 416C132 417 134 420 135 421C136 421 143 424 148 425C152 426 159 428 162 429C165 429 171 432 174 433C176 434 184 437 187 438C187 439 190 441 191 441C193 441 194 442 195 442C190 439 177 429 170 425C164 420 149 408 146 405C145 404 143 400 142 400C141 397 139 392 139 392C140 402 140 414 142 420C141 415 140 410 139 407C138 404 135 397 134 395C132 391 131 389 130 389C130 390 131 393 132 394C134 397 138 403 140 406C142 409 146 414 149 417C152 420 157 425 159 426C159 426 160 426 160 426C160 426 161 426 161 426C161 424 159 418 157 414C156 410 153 403 151 399C149 396 146 391 145 389C145 391 149 397 152 401C154 404 159 411 160 413C163 416 169 421 170 422C171 423 171 423 171 423C171 422 168 415 166 412C165 409 156 396 153 393C154 394 157 396 157 397C158 397 163 404 166 406C167 407 169 409 170 411C172 413 174 415 175 416C177 418 184 422 188 424C188 424 193 426 195 427C196 428 200 430 200 430C202 431 207 432 207 432C211 432 222 436 223 436C222 436 218 433 214 431C210 429 204 426 201 425C197 423 190 419 187 417C182 414 178 411 176 411C175 411 174 410 173 410C174 411 176 413 178 414C180 415 181 417 182 418C182 420 184 435 184 435C185 434 186 434 186 433C188 429 189 428 189 428C189 428 184 431 184 431"/><path stroke="#2e1735" stroke-width="10.7" d="M81 41C82 43 85 50 87 57C98 87 100 92 105 104C108 112 113 127 117 138C129 172 131 177 132 177C133 178 135 176 136 174C138 172 143 167 147 162C151 158 155 154 155 153C155 151 161 134 164 128C174 108 189 93 210 84C215 81 222 78 226 77C235 75 256 74 266 76C304 82 336 110 346 147C347 154 348 155 358 165C363 171 368 176 368 176C369 176 371 171 373 165C380 146 392 115 398 99C401 91 405 80 407 75C409 69 411 62 413 58C419 41 420 38 421 38C422 38 423 51 426 82C427 100 427 99 419 120C417 126 413 137 410 145C408 153 404 162 403 165C395 185 388 208 388 211C388 214 389 217 391 215C391 215 395 204 410 161C417 144 419 138 423 128C424 124 426 120 426 120C426 119 426 118 427 117C429 116 430 119 431 142C432 152 433 161 433 161C433 162 432 169 429 176C428 179 423 193 418 206C413 220 407 238 403 246C398 261 395 274 397 276C398 276 399 275 400 273C402 266 420 215 426 202C428 194 431 186 432 185C432 183 433 182 433 182C435 182 435 185 437 203C437 212 439 233 441 249C442 265 444 284 444 291C444 291 445 303 445 303C445 303 410 338 410 338C391 357 376 373 375 374C375 375 379 376 381 375C382 374 388 368 395 362C415 346 423 340 423 341C424 341 411 362 405 370C404 372 399 380 394 389C378 414 372 422 370 424C365 428 348 437 341 439C319 444 295 450 294 449C294 448 297 445 302 441C310 434 312 431 308 432C300 435 263 443 261 443C260 443 261 441 265 439C268 437 277 432 286 427C294 422 303 417 306 415C321 407 335 398 335 397C335 395 337 391 344 382C346 379 347 377 347 377C347 376 344 378 340 381C324 393 307 402 287 407C277 410 275 410 251 410C227 410 227 410 214 406C193 401 176 392 159 378C155 375 151 373 151 373C151 375 154 378 161 388C163 391 165 395 166 396C166 398 176 405 204 421C224 433 240 443 239 443C238 443 231 442 224 440C199 434 190 432 190 432C189 433 196 439 203 445C203 445 208 449 208 449C208 449 203 448 203 448C198 448 178 443 160 438C155 437 148 435 144 433C141 431 136 428 134 426C131 425 128 422 127 420C121 411 80 346 79 344C78 342 78 341 78 341C79 341 89 349 100 359C113 369 122 376 123 375C124 375 125 375 126 375C127 375 111 358 91 338C91 338 55 302 55 302C55 302 55 296 55 296C57 283 59 252 61 240C63 206 65 186 66 184C67 181 68 182 82 221C88 238 94 255 96 259C97 263 99 269 101 273C102 276 104 280 104 280C105 281 105 278 105 275C105 268 106 269 85 213C80 197 73 180 71 174C71 174 67 163 67 163C67 163 69 144 69 144C71 116 72 114 73 117C74 118 77 126 80 134C83 142 86 151 87 153C88 155 90 162 92 168C109 214 110 217 112 218C112 218 113 217 114 215C114 211 114 209 101 175C92 152 86 134 82 122C80 116 77 109 76 106C75 103 74 98 74 95C74 89 79 38 79 38C79 38 80 39 81 41ZM62 97C62 97 69 109 69 109C69 109 67 132 67 132C65 153 65 156 63 155C63 154 54 90 54 86C54 82 55 83 62 97ZM445 99C444 106 442 122 440 135C439 148 437 159 437 159C437 159 436 155 435 151C435 147 434 136 433 127C432 118 432 109 432 108C432 107 435 102 438 97C441 92 443 88 443 87C443 87 444 86 445 85C447 83 447 86 445 99ZM36 127C42 137 48 148 51 153C53 158 56 163 58 165C63 174 63 174 59 211C56 245 54 274 53 285C52 295 51 300 50 296C50 295 49 289 48 282C45 263 36 197 33 169C24 109 24 106 26 108C26 108 31 117 36 127ZM476 108C476 110 472 140 469 163C467 179 464 199 463 208C453 277 451 298 450 298C449 299 448 293 446 266C444 250 442 223 441 206C441 206 438 175 438 175C438 175 444 163 444 163C454 145 458 139 466 123C471 115 475 108 475 108C476 108 476 108 476 108ZM224 455C224 457 223 459 220 458C218 457 218 454 219 453C221 451 223 453 224 455ZM283 455C283 459 279 460 278 457C277 454 279 452 281 452C282 452 283 454 283 455ZM243 458C245 460 244 463 241 463C240 463 238 462 238 462C237 460 239 457 241 457C241 457 242 457 243 458ZM264 460C264 463 264 463 262 463C260 463 258 463 258 462C257 460 259 458 262 458C264 458 264 458 264 460ZM234 85C210 90 191 103 177 124C173 130 168 140 168 142C168 145 171 143 174 138C185 120 204 106 225 99C232 97 236 96 250 96C265 96 268 97 276 99C297 106 317 120 327 138C328 140 330 142 332 143C335 145 334 141 330 132C319 110 300 95 275 87C265 84 245 83 234 85ZM242 105C224 107 205 115 194 127C189 131 191 132 199 128C202 127 205 126 206 126C209 126 209 126 206 129C204 131 201 135 200 137C197 141 194 144 186 148C172 156 171 157 168 170C166 178 166 182 166 192C166 198 166 203 166 203C165 203 163 202 160 199C157 197 156 196 156 197C160 203 166 207 177 208C186 210 194 209 206 206C226 201 242 188 246 174C247 171 248 169 250 169C251 169 252 169 252 171C252 179 265 193 279 201C300 212 328 212 341 202C346 199 351 190 351 185C351 180 349 182 348 188C347 192 346 194 342 198C340 201 337 203 337 203C336 203 335 200 335 190C335 177 334 170 331 161C329 156 323 151 311 146C306 143 304 141 301 137C299 134 296 131 295 130C291 126 295 125 303 128C307 130 310 130 310 130C311 129 307 125 300 120C283 108 263 103 242 105ZM264 125C284 130 302 148 307 169C310 180 306 205 302 206C301 207 299 207 298 206C295 205 295 204 295 192C295 179 295 178 292 171C286 159 271 148 256 145C238 142 217 154 208 172C206 178 206 180 206 191C206 199 205 204 204 205C204 205 202 206 200 206C198 206 197 205 195 199C192 190 193 172 196 163C206 135 234 119 264 125ZM151 184C151 185 152 187 152 188C153 189 153 189 153 186C153 184 153 182 152 182C152 182 151 183 151 184ZM141 210C139 219 139 251 141 261C145 277 154 294 164 306C171 314 172 313 166 305C160 297 156 289 152 272C147 253 144 238 144 219C144 211 144 205 143 205C143 205 142 207 141 210ZM357 223C357 243 356 251 351 272C348 285 346 290 339 301C332 311 337 308 344 296C354 283 359 268 362 251C364 237 362 209 358 205C358 205 357 213 357 223ZM134 267C134 268 134 269 134 268C134 267 134 265 134 265C134 264 134 265 134 267ZM364 278C359 291 356 297 350 306C345 315 333 327 323 335C319 339 318 340 320 339C320 339 323 339 323 339C323 339 320 343 320 343C315 353 305 365 297 373C289 381 272 392 266 395C261 397 263 398 269 398C288 395 312 386 329 373C349 360 368 334 376 310C382 295 382 293 380 283C379 278 378 273 378 273C377 272 376 276 375 280C371 296 363 312 352 327C344 337 343 335 347 321C348 317 351 311 352 308C358 297 362 289 365 279C367 274 368 269 368 269C368 269 366 273 364 278ZM121 280C120 288 120 290 122 298C126 314 134 332 145 347C152 355 167 370 177 376C194 388 218 396 237 398C237 398 247 398 247 398C247 398 238 394 238 394C218 384 204 373 190 354C180 340 180 338 191 345C211 358 235 363 262 361C282 360 303 352 314 343C316 341 314 342 305 346C298 350 288 354 281 355C270 358 267 359 250 359C233 359 230 358 220 355C182 345 154 320 139 282C136 276 135 273 135 275C136 283 144 300 151 310C154 315 159 329 159 334C159 338 157 336 149 326C138 311 130 295 125 276C125 273 124 271 123 271C123 271 122 275 121 280ZM178 319C180 321 181 322 181 322C182 322 181 321 179 319C178 318 176 317 176 317C176 317 177 318 178 319ZM187 327C189 328 196 332 202 335C225 347 251 350 275 344C288 341 300 336 307 332C312 328 310 328 304 332C296 336 279 341 267 342C252 344 232 343 220 339C214 338 204 334 197 330C186 325 184 324 187 327ZM133 379C134 380 136 380 137 380C138 380 138 380 136 379C133 378 131 378 133 379Z"/></svg>
` },
];

const escolhaRpg = (() => {
  const raiz = document.documentElement;
  const primeiraVez = () => raiz.classList.contains('sk-escolher');
  const EFEITOS = 'sk-inicio-efeitos', CONTA_VISTA = 'sk-conta-vista';
  let tela = null, palco = null, modo = null, voltarFoco = null, marcado = null, conta, cfg = null;

  function el(tag, attrs, ...filhos) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'text') e.textContent = v;
      else if (k === 'html') e.innerHTML = v;
      else if (k === 'onclick') e.addEventListener('click', v);
      else e.setAttribute(k, v);
    }
    e.append(...filhos.flat().filter((f) => f != null));
    return e;
  }
  const svg = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  const ler = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const pronto = (id) => !!SISTEMAS[id];
  const efeitosLigados = () => { const v = ler(EFEITOS); return v ? v === '1' : !matchMedia('(prefers-reduced-motion: reduce)').matches; };

  // ícones pequenos do desenho (contorno roxo)
  const IC_INFO = '<svg viewBox="116 739 13 13" aria-hidden="true" fill="none"><path d="M122.5 744.875V748M122.5 743V743.063M128.75 745.5A6.25 6.25 0 1 1 116.25 745.5A6.25 6.25 0 1 1 128.75 745.5Z" stroke="currentColor" stroke-width=".97" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const IC_MAIS = '<svg viewBox="776 632 13.6 12.6" aria-hidden="true" fill="none"><path d="M782.8 632.167V643.833M776.967 638H788.633" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>';
  const IC_OK = '<svg viewBox="0 0 15.6 15.6" aria-hidden="true"><circle cx="7.8" cy="7.8" r="7.8" fill="var(--ini-check)"/><path d="M4.26 7.8l2.13 2.13 4.96-4.96" fill="none" stroke="var(--ini-check-ink)" stroke-width="1.42" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const IC_GOOGLE = '<svg viewBox="1114.7 614.4 14.4 14.2" width="14.4" height="14.2" aria-hidden="true"><path d="M1129.08 621.642C1129.08 621.146 1129.01 620.65 1128.94 620.154H1122V622.988H1125.97C1125.88 623.435 1125.7 623.859 1125.45 624.236C1125.19 624.614 1124.86 624.936 1124.48 625.183V627.025H1126.89C1128.3 625.75 1129.08 623.838 1129.08 621.642Z" fill="#4285F4"/><path d="M1122 628.583C1123.98 628.583 1125.68 627.946 1126.89 626.812L1124.48 624.971C1123.84 625.396 1122.99 625.679 1122 625.679C1120.09 625.679 1118.46 624.404 1117.89 622.633H1115.41V624.546C1116.03 625.763 1116.97 626.785 1118.13 627.498C1119.3 628.21 1120.64 628.586 1122 628.583Z" fill="#34A853"/><path d="M1117.89 622.633C1117.69 621.892 1117.69 621.108 1117.89 620.367V618.454H1115.41C1114.96 619.406 1114.72 620.446 1114.72 621.5C1114.72 622.554 1114.96 623.594 1115.41 624.546L1117.89 622.633Z" fill="#FBBC05"/><path d="M1122 617.321C1123.06 617.321 1123.98 617.675 1124.69 618.383L1126.75 616.329C1125.47 615.104 1123.77 614.419 1122 614.417C1120.64 614.414 1119.3 614.79 1118.13 615.502C1116.97 616.215 1116.03 617.237 1115.41 618.454L1117.89 620.367C1118.46 618.596 1120.09 617.321 1122 617.321Z" fill="#EA4335"/></svg>';
  const IC_X = '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M2 2l10 10M12 2L2 12" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';

  // ---------- conta: o que o fb.js sabe (e, até ele chegar, a última vista neste aparelho) ----------
  try { conta = JSON.parse(ler(CONTA_VISTA) || 'null'); } catch { conta = null; }
  let semConta = false;
  (window.__fbPronto || Promise.resolve(null)).then((a) => {
    semConta = !a;
    conta = a ? window.__cmConta || null : null;
    if (tela && !tela.hidden) pintarConta();
  });

  // ---------- montagem ----------
  function cartao(c) {
    const b = el('button', { type: 'button', class: `ini-card ${c.id} sk-rpg-cartao`, 'data-rpg': c.id, 'aria-pressed': 'false',
      'aria-label': `${c.nome}, ${c.sub}${pronto(c.id) ? '' : ' (chegando em breve)'}`, onclick: () => marcar(c.id) },
    el('span', { class: 'ini-card-ic', html: c.icone }), el('span', { class: 'ini-card-nome', text: c.nome }),
    el('span', { class: 'ini-card-sub', text: c.sub }), el('span', { class: 'ini-card-ok', html: IC_OK }));
    b.addEventListener('dblclick', () => { if (pronto(c.id)) comecar(); });
    return b;
  }

  function montar() {
    if (tela) return;
    palco = el('div', { class: 'ini-palco' },
      ['lema', 'sist', 'conta', 'pe', 'bora'].map((f) => el('div', { class: `ini-folha ${f}`, 'aria-hidden': 'true' })), // os papéis, embaixo do desenho
      el('h1', { class: 'ini-sr', id: 'sk-rpg-tit', text: 'Sketcher, seu hub de RPG' }),
      el('p', { class: 'ini-sr', text: 'Organize sua campanha, reúna seu grupo e jogue sem limites.' }),
      el('button', { type: 'button', class: 'ini-engrenagem', 'aria-label': 'Configurações', title: 'Configurações', 'aria-expanded': 'false', 'aria-controls': 'ini-config', onclick: () => alternarConfig() }),
      el('section', { class: 'ini-sist', 'aria-labelledby': 'ini-sist-tit' },
        el('h2', { class: 'ini-sr', id: 'ini-sist-tit', text: 'Escolha seu sistema' }),
        el('div', { class: 'ini-cards' }, CARDS_INICIO.map(cartao),
          el('div', { class: 'ini-card breve', role: 'note', 'aria-label': 'Em breve: novos mundos' },
            el('span', { class: 'ini-card-ic', html: IC_MAIS }), el('span', { class: 'ini-card-nome', text: 'Em breve' }), el('span', { class: 'ini-card-sub', text: 'Novos mundos' }))),
        el('p', { class: 'ini-dica', role: 'status', 'aria-live': 'polite', html: IC_INFO }, el('span', { class: 'ini-dica-txt' })),
        el('button', { type: 'button', class: 'ini-bt roxo ini-comecar', text: 'Começar', onclick: () => comecar() })),
      el('section', { class: 'ini-conta', 'aria-labelledby': 'ini-conta-tit' }),
      el('button', { type: 'button', class: 'ini-bora', 'aria-label': 'Bora jogar? Começar', title: 'Começar', onclick: () => comecar() }),
      el('div', { class: 'ini-config', id: 'ini-config', role: 'dialog', 'aria-labelledby': 'ini-config-tit', hidden: '' }));
    const pagina = el('div', { class: 'ini-pagina' });
    tela = el('div', { id: 'sk-rpg', class: 'sk-rpg ini', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'sk-rpg-tit', tabindex: '-1', hidden: '' }, pagina);
    for (const c of ['c1', 'c2', 'c3', 'c4']) { const s = svg(`<svg class="ini-canto" aria-hidden="true" focusable="false" viewBox="14 15 58 56" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M18 54C20.6667 36.6667 26.3333 29.6667 35 33C40.3333 37.6667 39 40.6667 31 42C25.6667 40.6667 25 36.3333 29 29C33.6667 24.3333 42 21 54 19M21 67C22.3333 50.3333 27 40.3333 35 37M38 28C41.3333 24.6667 51.3333 22 68 20M20 32C20 24.6667 24.3333 20.3333 33 19" stroke-width="0.8" stroke="#C99665"></path><path opacity="0.35" d="M31 29C41.6667 31.6667 45.6667 37.3333 43 46C36.3333 40 32.3333 34.3333 31 29Z" fill="#C99665" stroke-width="0.8" stroke="#C99665"></path></svg>`); s.classList.add(c); pagina.append(s); }
    pagina.append(palco);
    cfg = palco.querySelector('.ini-config');
    // Tab não sai da tela enquanto ela está aberta (com as configurações abertas, fica nelas)
    tela.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab') return;
      const caixa = cfg && !cfg.hidden ? cfg : tela;
      const fs = [...caixa.querySelectorAll('button:not([disabled]),a[href],input')].filter((x) => x.getClientRects().length);
      const i = fs.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); fs[fs.length - 1].focus(); }
      else if (!e.shiftKey && i === fs.length - 1) { e.preventDefault(); fs[0].focus(); }
    });
    document.body.append(tela);
    new ResizeObserver(() => ajustar()).observe(tela);
  }

  // a arte de outro tamanho (girou o celular, mudou a janela) só é baixada quando precisa
  const ARTE = window.__skArte, baixando = {};
  function baixarArte(m) {
    if (baixando[m]) return;
    baixando[m] = true;
    const s = el('script', { src: ARTE.arquivos[m] });
    const fim = () => { baixando[m] = false; s.remove(); if (ARTE.svg[m]) ajustar(); };
    s.onload = s.onerror = fim;
    document.head.append(s);
  }
  addEventListener('online', () => ajustar()); // ficou sem a arte por falta de internet: tenta de novo

  // escolhe a composição (computador, tablet ou celular) e o zoom pra caber na tela
  function ajustar() {
    if (!tela || tela.hidden) return;
    const vw = tela.clientWidth, vh = tela.clientHeight;
    const ideal = vw >= 1100 ? 'pc' : vw >= 600 ? 'tab' : 'cel';
    if (!ARTE.svg[ideal]) baixarArte(ideal);
    // enquanto a arte certa não chega (ou sem internet), fica a composição da que já tem, inteira e ajustada na tela
    const m = [ideal, modo, ...Object.keys(ARTE_INICIO)].find((x) => ARTE.svg[x]) || ideal;
    const { W, H } = ARTE_INICIO[m];
    // celular: ocupa a largura; maiores: cabe na largura e, sobrando altura, cresce até caber em pé
    const z = m === 'cel' ? vw / W : Math.min(vw / W, Math.max(vh / H, 1));
    if (m !== modo || (ARTE.svg[m] && !palco.querySelector('.ini-arte'))) {
      modo = m;
      tela.dataset.modo = m;
      const pagina = tela.querySelector('.ini-pagina');
      pagina.querySelector('.ini-moldura')?.remove();
      pagina.prepend(svg(ARTE_INICIO[m].moldura));
      palco.querySelector('.ini-arte')?.remove();
      if (ARTE.svg[m]) palco.prepend(svg(ARTE.svg[m]));
    }
    tela.style.setProperty('--ini-z', String(Math.round(z * 10000) / 10000));
    tela.querySelector('.ini-pagina').style.height = Math.max(vh, Math.ceil(H * z)) + 'px';
  }

  // ---------- sistemas ----------
  function marcar(id, quieto) {
    marcado = id;
    for (const b of tela.querySelectorAll('button.ini-card')) {
      const on = b.dataset.rpg === id;
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
    }
    const c = CARDS_INICIO.find((x) => x.id === id);
    const dica = tela.querySelector('.ini-dica'), txt = dica.querySelector('.ini-dica-txt');
    const bt = tela.querySelector('.ini-comecar');
    dica.classList.remove('aviso', 'pisca');
    if (!c) { txt.textContent = 'Escolha um sistema para começar.'; bt.setAttribute('aria-disabled', 'true'); return; }
    if (!pronto(id)) {
      txt.textContent = `${c.nome}: em breve no Sketcher.`;
      dica.classList.add('aviso'); bt.setAttribute('aria-disabled', 'true');
    } else {
      txt.textContent = id === SISTEMA.id && !primeiraVez() ? `Você já está no ${c.nome}.` : `${c.nome} escolhido.`;
      bt.removeAttribute('aria-disabled');
    }
    if (!quieto) tela.querySelector(`button.ini-card[data-rpg="${id}"]`)?.focus({ preventScroll: true });
  }

  function comecar() {
    if (!marcado || !pronto(marcado)) {
      const dica = tela.querySelector('.ini-dica');
      dica.classList.remove('pisca'); void dica.offsetWidth; dica.classList.add('pisca');
      (tela.querySelector('button.ini-card.on') || tela.querySelector('button.ini-card')).focus({ preventScroll: true });
      return;
    }
    escolher(marcado);
  }

  // ---------- conta ----------
  function pintarConta() {
    const sec = tela.querySelector('.ini-conta');
    const tit = el('h2', { class: 'ini-sr', id: 'ini-conta-tit', text: 'Bem-vindo ao Sketcher!' });
    if (semConta) { sec.replaceChildren(tit, el('p', { class: 'ini-conta-msg', text: 'A conta não está disponível neste endereço. A ficha funciona normalmente neste aparelho.' })); return; }
    if (conta) {
      const ini = (conta.nome || conta.email || '?').trim().charAt(0).toUpperCase();
      const av = el('span', { class: 'ini-avatar', 'aria-hidden': 'true' }, conta.foto ? el('img', { src: conta.foto, alt: '', referrerpolicy: 'no-referrer' }) : ini);
      sec.replaceChildren(tit,
        el('div', { class: 'ini-perfil' }, av, el('div', { class: 'ini-perfil-txt' }, el('b', { text: conta.nome || 'Sua conta' }), el('small', { text: conta.email || '' }))),
        el('p', { class: 'ini-conta-nota', text: 'Suas sessões te esperam depois de Começar.' }),
        el('button', { type: 'button', class: 'ini-bt claro', text: 'Sair da conta', onclick: () => sair() }));
      return;
    }
    const google = el('button', { type: 'button', class: 'ini-bt claro ini-google', html: IC_GOOGLE, onclick: () => entrarGoogle() }, 'Entrar com Google');
    sec.replaceChildren(tit, google, el('div', { class: 'ini-ou', text: 'ou' }),
      el('button', { type: 'button', class: 'ini-bt roxo', text: 'Criar conta', onclick: () => contaEmail.abrir('criar') }),
      el('p', { class: 'ini-ja' }, 'Já tem uma conta?', el('button', { type: 'button', class: 'ini-link', text: 'Entrar', onclick: () => contaEmail.abrir('entrar') })));
  }
  // o __cmLogin já existe antes do Firebase chegar (scripts/cabeca/firebase.js): ele carrega e entra
  function entrarGoogle() { if (window.__cmLogin) window.__cmLogin(); }
  async function sair() {
    if (!(await confirmar('Sair da conta neste aparelho? A ficha continua aqui.', 'Sair'))) return;
    if (window.__cmLogout) window.__cmLogout();
  }

  // ---------- configurações (engrenagem) ----------
  function pintarConfig() {
    const lig = efeitosLigados();
    const x = el('button', { type: 'button', class: 'ini-x', 'aria-label': 'Fechar', title: 'Fechar (Esc)', html: IC_X, onclick: () => alternarConfig(false) });
    const contaG = conta
      ? [el('p', { text: `Conectado como ${conta.nome || conta.email || 'você'}.` }), el('button', { type: 'button', class: 'ini-bt claro', text: 'Sair da conta', onclick: () => sair() })]
      : semConta ? [el('p', { text: 'A conta não está disponível neste endereço.' })]
        : [el('p', { text: 'Você está navegando como visitante.' }), el('button', { type: 'button', class: 'ini-bt roxo', text: 'Entrar na conta', onclick: () => { alternarConfig(false); contaEmail.abrir('entrar'); } })];
    cfg.replaceChildren(x, el('span', { class: 'ini-rot', text: 'Preferências gerais' }), el('h2', { class: 'ini-tit', id: 'ini-config-tit', text: 'Configurações' }),
      el('p', { class: 'ini-txt', text: 'Personalize a aparência da tela inicial e gerencie sua conta.' }),
      el('div', { class: 'ini-grupo' }, el('span', { class: 'ini-rot', text: 'Aparência' }),
        el('button', { type: 'button', class: 'ini-bt claro ini-efeitos', 'aria-pressed': String(lig), text: `Efeitos arcanos: ${lig ? 'ligados' : 'desligados'}`,
          onclick: () => { try { localStorage.setItem(EFEITOS, lig ? '0' : '1'); } catch { /* ok */ } aplicarEfeitos(); pintarConfig(); cfg.querySelector('.ini-efeitos').focus(); } })),
      el('div', { class: 'ini-grupo' }, el('span', { class: 'ini-rot', text: 'Conta' }), ...contaG));
  }
  function alternarConfig(abrir) {
    const bt = tela.querySelector('.ini-engrenagem');
    const abre = abrir === undefined ? cfg.hidden : abrir;
    if (abre) { pintarConfig(); cfg.hidden = false; bt.setAttribute('aria-expanded', 'true'); cfg.querySelector('.ini-efeitos').focus({ preventScroll: true }); }
    else if (!cfg.hidden) { cfg.hidden = true; bt.setAttribute('aria-expanded', 'false'); bt.focus({ preventScroll: true }); }
  }
  const aplicarEfeitos = () => tela.classList.toggle('efeitos', efeitosLigados());

  // ---------- abrir e fechar ----------
  function barraDoCelular(c, aberta) { const m = document.querySelector('meta[name="theme-color"]'); if (m && c) m.content = c; document.documentElement.classList.toggle('ini-aberta', !!aberta); }
  function abrir() {
    montar();
    if (typeof openMenu === 'function') openMenu(false);
    if (tela.hidden) voltarFoco = document.activeElement;
    cfg.hidden = true; tela.querySelector('.ini-engrenagem').setAttribute('aria-expanded', 'false');
    tela.hidden = false;
    barraDoCelular('#24132B', true); // a barra de cima do celular no roxo do fundo, não na cor do site
    modo = null; ajustar();
    aplicarEfeitos();
    pintarConta();
    // já deixa marcado o RPG aberto (quem volta só toca em Começar); primeira vez de todas, nada marcado
    const ultimo = primeiraVez() ? ler('sk-sistema') : SISTEMA.id;
    marcar(ultimo && pronto(ultimo) ? ultimo : null, true);
    tela.scrollTop = 0;
    (marcado ? tela.querySelector('.ini-comecar') : tela).focus({ preventScroll: true });
  }

  // na primeira visita não tem pra onde voltar: só fecha escolhendo
  function fechar() {
    if (!tela || tela.hidden || primeiraVez()) return false;
    tela.hidden = true;
    barraDoCelular(typeof corDaFicha === 'function' ? corDaFicha() : null);
    const v = voltarFoco; voltarFoco = null;
    if (v && v.isConnected && v.getClientRects().length && !v.closest('#menu:not(.open)')) v.focus({ preventScroll: true });
    return true;
  }

  function escolher(id) {
    if (id !== SISTEMA.id) { trocarSistema(id); return; }
    // o RPG que já está carregado: só anota a escolha e segue
    try { localStorage.setItem('sk-sistema', id); } catch { /* sem armazenamento */ }
    raiz.classList.remove('sk-escolher');
    fechar();
    // depois do RPG vem sempre a entrada da Comunidade (sessões; irEntrada em comunidade/painel.js), de onde quer que a
    // pessoa tenha aberto esta tela. Fechar com o Esc ou o voltar, sem escolher, continua onde ela estava
    dispatchEvent(new Event('sk-rpg-escolhido'));
  }

  aoEsc(90, () => {
    if (!tela || tela.hidden) return false;
    if (!cfg.hidden) { alternarConfig(false); return true; }
    fechar();
    return true; // na primeira visita o Esc não passa pra trás da tela
  });
  // clicar fora das configurações fecha
  document.addEventListener('pointerdown', (e) => {
    if (cfg && !cfg.hidden && !cfg.contains(e.target) && !e.target.closest('.ini-engrenagem')) alternarConfig(false);
  });

  for (const b of document.querySelectorAll('#btn-rpg')) b.addEventListener('click', abrir);
  // os Termos abrem por cima desta tela; aceitos, o foco volta pra ela (Começar, se já tem RPG marcado)
  addEventListener('sk-termos-aceito', () => { if (tela && !tela.hidden) (marcado ? tela.querySelector('.ini-comecar') : tela).focus({ preventScroll: true }); });
  if (primeiraVez()) abrir();
  return { abrir, fechar, aberta: () => !!tela && !tela.hidden };
})();
function abrirEscolhaRpg() { escolhaRpg.abrir(); }
// ---------- Termos de Uso e Política de Privacidade: aceite obrigatório ----------
// Na primeira visita (e quando a versão dos termos muda) uma tela cobre o site até a pessoa marcar que leu e
// aceita. O aceite fica neste navegador (sk-termos) e, com a conta, no documento usuarios/{uid} (fb.js), pra
// valer de comprovante. As páginas são termos.html e privacidade.html (src/publico). Mudou o texto de um
// jeito relevante? Suba TERMOS_VERSAO junto com a versão escrita na página que mudou (todo mundo aceita de novo).
const TERMOS_VERSAO = '2026-12-22';
const TERMOS_KEY = 'sk-termos';
const termosAceitos = () => {
  try { const t = JSON.parse(localStorage.getItem(TERMOS_KEY) || 'null'); return t && t.v === TERMOS_VERSAO ? t : null; } catch { return null; }
};

const telaTermos = (() => {
  let tela = null;
  function abrir() {
    if (tela || termosAceitos()) return;
    const el = (tag, attrs, ...filhos) => {
      const e = document.createElement(tag);
      for (const [k, v] of Object.entries(attrs || {})) {
        if (k === 'text') e.textContent = v; else if (k === 'onclick') e.addEventListener('click', v); else e.setAttribute(k, v);
      }
      e.append(...filhos.filter((f) => f != null));
      return e;
    };
    const marca = el('input', { type: 'checkbox', id: 'sk-termos-ok' });
    const ok = el('button', { type: 'button', class: 'ini-bt roxo sk-termos-ir', disabled: '' }, 'Aceitar e continuar');
    marca.addEventListener('change', () => { ok.disabled = !marca.checked; });
    ok.addEventListener('click', aceitar);
    const link = (href, txt) => el('a', { href, target: '_blank', rel: 'noopener' }, txt);
    // visual da marca Sketcher (o mesmo das janelas da conta por e-mail: escolha-rpg.css), não o do Cyberpunk
    tela = el('div', { id: 'sk-termos', class: 'ini-janela-fundo sk-termos', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'sk-termos-tit' },
      el('div', { class: 'ini-janela sk-termos-caixa' },
        el('span', { class: 'ini-rot' }, 'Antes de começar'),
        el('h2', { class: 'ini-tit', id: 'sk-termos-tit' }, 'Termos e privacidade'),
        el('p', { class: 'ini-txt sk-termos-oi' }, 'O Sketcher é não oficial e, atualmente, gratuito. Para utilizá-lo, leia e aceite as condições abaixo:'),
        el('ul', { class: 'sk-termos-lista' },
          el('li', null, 'A ficha, as anotações e os livros em PDF são armazenados somente neste aparelho. Recomenda-se o uso do backup disponível no menu.'),
          el('li', null, 'A Comunidade utiliza a sua conta Google. O conteúdo publicado em uma sessão fica visível aos participantes dela.'),
          el('li', null, 'É proibido publicar conteúdo ilícito, discurso de ódio, assédio, dados pessoais de terceiros ou livros sem autorização para compartilhá-los.'),
          el('li', null, 'O uso é permitido a partir de 13 anos; menores de 18 anos precisam de autorização do responsável legal.')),
        el('p', { class: 'sk-termos-links' }, 'Documentos completos: ', link('termos.html', 'Termos de Uso'), ' e ', link('privacidade.html', 'Política de Privacidade'), '.'),
        el('label', { class: 'sk-termos-marca', for: 'sk-termos-ok' }, marca,
          el('span', null, 'Li e aceito os Termos de Uso e a Política de Privacidade e declaro ter 13 anos ou mais (ou utilizar o serviço com autorização do meu responsável legal).')),
        ok));
    tela.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); return; }
      if (e.key !== 'Tab') return;
      const f = [...tela.querySelectorAll('a, input, button:not([disabled])')];
      const i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
    }, true);
    document.documentElement.classList.add('sk-termos-aberto');
    document.body.append(tela);
    setTimeout(() => marca.focus(), 30);
  }
  function aceitar() {
    const t = { v: TERMOS_VERSAO, ts: Date.now() };
    try { localStorage.setItem(TERMOS_KEY, JSON.stringify(t)); } catch { /* navegador sem armazenamento: vale só nesta visita */ }
    if (window.__cmRegistrarTermos) window.__cmRegistrarTermos(t);
    tela.remove(); tela = null;
    document.documentElement.classList.remove('sk-termos-aberto');
    dispatchEvent(new Event('sk-termos-aceito'));
  }
  return { abrir };
})();
// os Termos são a primeira coisa que a pessoa vê: abrem por cima de tudo (inclusive da tela inicial de escolher o RPG)
telaTermos.abrir();
/* ================= backup completo (tudo o que a pessoa fez neste navegador, menos os PDFs) ================= */
// Um formato só pra tudo: o arquivo baixado, o que vai pro Google Drive e o que a ficha rápida do mestre salva
// ({ app: 'cpr-ficha', versao, sistema, salvoEm, ficha, notas?, quadro?, tema?, livros?, grupos?, redes?, guardadas? }).
// livros são as páginas salvas e grupos os grupos delas; redes, as Arquiteturas NET; guardadas, as da página Fichas.
// Carregar é tudo ou nada: o arquivo é lido e limpo inteiro antes, a pessoa confirma, e se uma gravação falhar no meio
// (armazenamento cheio) o que estava antes volta. A ficha e o quadro do arquivo entram no lugar dos daqui; o resto se
// junta ao que já tem, sem apagar nada nem repetir o que é igual (juntar*).

const nomeDaFicha = (f) => String((f && f.NOME) || '').trim();
const nomeArquivo = (sis, ficha, resto = 'completa') => {
  const nome = (nomeDaFicha(ficha) || 'personagem').replace(/[\\/:*?"<>|]+/g, '-').slice(0, 60);
  return `ficha-${sis === 'cpr' ? '' : sis + '-'}${nome}-${resto}.json`;
};
const lerLocal = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };

const GUARDADAS_KEY = 'sk-fichas-guardadas-v1'; // comunidade/fichas-guardadas.js
// o backup de um sistema; o aberto agora sai da tela (pega o que ainda não foi salvo), os outros do navegador
function montarBackup(sis = SISTEMA.id) {
  const aberto = sis === SISTEMA.id;
  return {
    app: 'cpr-ficha',
    versao: 1,
    sistema: sis,
    salvoEm: new Date().toISOString(),
    ficha: aberto ? (window.__fichaRemota ? window.__fichaLocal() : collect()) : (lerLocal(chaveDe(sis, 'ficha')) || {}),
    notas: aberto && window.__notesData ? window.__notesData() : lerLocal(chaveDe(sis, 'notas')),
    quadro: aberto && window.__boardData ? window.__boardData() : lerLocal(chaveDe(sis, 'quadro')),
    tema: localStorage.getItem(THEME_KEY) || null,
    livros: aberto && window.__livrosData ? window.__livrosData() : lerLocal(chaveDe(sis, 'livros')),
    grupos: lerLocal(chaveDe(sis, 'livros') + '-grupos'),
    redes: lerLocal(chaveDe(sis, 'net-arquiteturas')),
    guardadas: lerLocal(GUARDADAS_KEY)
  };
}
// só a ficha (a ficha rápida do mestre: player, NPC ou monstro)
const backupSoFicha = (dados, sis = SISTEMA.id) => ({ app: 'cpr-ficha', versao: 1, sistema: sis, salvoEm: new Date().toISOString(), ficha: dados || {} });

function baixarArquivo(nome, obj) {
  const blob = new Blob([JSON.stringify(obj)], { type: 'application/json' });
  const a = el('a');
  a.href = URL.createObjectURL(blob);
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
// uma ficha guardada da página Fichas está aberta (comunidade/fichas-guardadas.js), solta ou como a padrão do mestre numa
// sessão. O backup do menu ☰ leva tudo do mesmo jeito (ela vai na lista das guardadas); só um arquivo com uma ficha sozinha
// entra nela
const comGuardada = () => ['cm-guardada', 'cm-padrao'].some((c) => document.body.classList.contains(c));
function salvarBackup(sis = SISTEMA.id) {
  try {
    if (comGuardada()) save(); // o que acabou de ser digitado na guardada entra na lista
    const b = montarBackup(sis);
    baixarArquivo(nomeArquivo(sis, b.ficha), b);
    status.textContent = 'Backup completo salvo: fichas, anotações, quadro e páginas salvas dos livros';
  } catch (e) {
    console.error(e);
    status.textContent = 'Deu ruim ao gerar o backup — tenta de novo';
  }
}

// ----- ler e limpar um arquivo que veio de fora -----
const ehObjeto = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
function limparFicha(f) {
  const out = {};
  for (const [k, v] of Object.entries(f)) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
    if (k === '__img') { if (imagemDentro(v)) out[k] = v; continue; }
    if (v === null || ['string', 'number', 'boolean'].includes(typeof v)) out[k] = v;
    else if (typeof v === 'object') out[k] = JSON.parse(JSON.stringify(v)); // dado da ficha (vai pra campos, nunca vira HTML)
  }
  return out;
}
function limparNotas(n) {
  if (!ehObjeto(n) || !Array.isArray(n.pages) || !n.pages.length) return null;
  const pages = n.pages.filter(ehObjeto).slice(0, 500).map((p) => ({
    title: String(p.title || '').slice(0, 200),
    html: limparHtml(String(p.html || '')),
    imgs: (Array.isArray(p.imgs) ? p.imgs : []).filter((im) => ehObjeto(im) && imagemDentro(im.src))
      .map((im) => ({ ...im, x: +im.x || 0, y: +im.y || 0, w: +im.w || 0 }))
  }));
  return pages.length ? { cur: Math.min(n.cur | 0, pages.length - 1), pages } : null;
}
const itemOk = (it) => ehObjeto(it) && (it.t !== 'img' || imagemDentro(it.src)) && (it.src === undefined || imagemDentro(it.src));
function limparQuadro(q) {
  if (!ehObjeto(q)) return null;
  if (q.v === 2 && ehObjeto(q.tiles)) {
    const tiles = {};
    for (const [k, v] of Object.entries(q.tiles)) if (/^-?\d+,-?\d+$/.test(k) && imagemDentro(v)) tiles[k] = v;
    return { v: 2, fundo: String(q.fundo || 'grade').slice(0, 30), lim: ehObjeto(q.lim) ? q.lim : undefined, tiles,
      items: Array.isArray(q.items) ? q.items.filter(itemOk) : [], links: Array.isArray(q.links) ? q.links.filter(ehObjeto) : [] };
  }
  if (Array.isArray(q.pages) && q.pages.length) {
    // quadro de páginas (backup antigo): vira áreas lado a lado quando o quadro abrir
    const pages = q.pages.filter(ehObjeto).map((p) => ({ ...p, items: Array.isArray(p.items) ? p.items.filter(itemOk) : [] }));
    return { cur: q.cur | 0, pages };
  }
  return null;
}
const objetoLimpo = (x) => JSON.parse(JSON.stringify(x, (k, v) => (k === '__proto__' || k === 'constructor' || k === 'prototype' ? undefined : typeof v === 'string' ? v.slice(0, 20000) : v)));
const idOk = (id) => typeof id === 'string' && /^[\w-]{1,60}$/.test(id);
const limparGrupos = (l) => (Array.isArray(l) ? l.filter((g) => ehObjeto(g) && typeof g.nome === 'string' && g.nome.trim()).slice(0, 200)
  .map((g) => ({ nome: g.nome.slice(0, 40), h: Math.min(359, Math.max(0, +g.h || 0)) })) : null);
function limparRedes(l) {
  if (!Array.isArray(l)) return null;
  const andares = (x) => Array.isArray(x) && x.every((a) => ehObjeto(a) && idOk(a.id));
  return l.filter((a) => ehObjeto(a) && idOk(a.id) && andares(a.principal) && (a.ramos === undefined || (Array.isArray(a.ramos) && a.ramos.every((r) => ehObjeto(r) && andares(r.andares))))
    && (a.ligacoes === undefined || (Array.isArray(a.ligacoes) && a.ligacoes.every(ehObjeto)))).slice(0, 300).map(objetoLimpo);
}
function limparGuardadas(l) {
  if (!Array.isArray(l)) return null;
  return l.filter((x) => ehObjeto(x) && idOk(x.id) && SISTEMAS[x.sistema] && ehObjeto(x.dados)).slice(0, 500).map((x) => ({
    id: x.id, sistema: x.sistema, salvoEm: String(x.salvoEm || '').slice(0, 40), dados: limparFicha(x.dados),
    ...(Array.isArray(x.padraoEm) ? { padraoEm: x.padraoEm.filter((s) => typeof s === 'string').slice(0, 200) } : {}), ...(x.padrao === true ? { padrao: true } : {})
  }));
}
// texto do arquivo -> backup pronto pra gravar (ou erro com a frase pra pessoa)
function lerBackup(texto) {
  let d;
  try { d = JSON.parse(texto); } catch { throw new Error('Esse arquivo não é uma ficha do Sketcher.'); }
  if (!ehObjeto(d) || d.app !== 'cpr-ficha' || !ehObjeto(d.ficha)) throw new Error('Esse arquivo não é uma ficha do Sketcher.');
  // o backup volta pro sistema de onde saiu (os de antes do Sketcher são do Cyberpunk RED)
  const sis = SISTEMAS[d.sistema] ? d.sistema : 'cpr';
  return {
    sistema: sis,
    ficha: limparFicha(d.ficha),
    notas: limparNotas(d.notas),
    quadro: limparQuadro(d.quadro),
    tema: typeof d.tema === 'string' && /^#[0-9a-f]{3,8}$|^[a-z-]{1,30}$/i.test(d.tema) ? d.tema : null,
    livros: Array.isArray(d.livros) ? d.livros.filter(ehObjeto) : null,
    grupos: limparGrupos(d.grupos),
    redes: limparRedes(d.redes),
    guardadas: limparGuardadas(d.guardadas),
    soFicha: !['notas', 'quadro', 'livros', 'redes', 'guardadas'].some((k) => d[k])
  };
}

// ----- juntar o que veio com o que já tem aqui: o daqui fica como está, o igual não repete, o resto entra depois -----
const comConteudo = (f) => ehObjeto(f) && Object.entries(f).some(([k, v]) => k !== '__layout' && v !== '' && v !== false && v != null);
const quadroCheio = (q) => ehObjeto(q) && (Array.isArray(q.pages) ? q.pages.some((p) => ehObjeto(p) && Object.values(p).some((v) => (Array.isArray(v) ? v.length : typeof v === 'string' && v.startsWith('data:'))))
  : !!((q.items || []).length || Object.keys(q.tiles || {}).length));
const paginaCheia = (p) => !!(p.title || p.imgs.length || p.html.replace(/<[^>]*>|&nbsp;|\s/g, ''));
const outroId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
// lista de coisas com id; igual(a, b) diz se já tem. Id repetido com conteúdo diferente entra com id novo
function juntarLista(aqui, vem, igual) {
  const l = Array.isArray(aqui) ? aqui.filter(ehObjeto) : [];
  for (const x of vem) if (!l.some((y) => igual(y, x))) l.push(l.some((y) => y.id === x.id) ? { ...x, id: outroId() } : x);
  return l;
}
function juntarNotas(aqui, vem) {
  const la = limparNotas(aqui); // limpas do mesmo jeito que as do arquivo, pra comparar
  const minhas = la ? la.pages.map((p, i) => ({ p: aqui.pages.filter(ehObjeto)[i], c: p })).filter(({ c }) => paginaCheia(c)) : [];
  if (!minhas.length) return vem;
  // o texto conta, a formatação não: o editor arruma as linhas (e o texto colado de outro site) ao abrir, e a mesma página voltaria repetida
  const igual = (p) => JSON.stringify([p.title.trim(), notaLimpa(p.html).replace(/<(br|\/?div|\/?p|\/?li)\b[^>]*>/gi, ' ').replace(/<[^>]*>/g, '').replace(/&nbsp;|\s+/g, ' ').trim(), p.imgs.map((i) => i.src)]);
  const tenho = new Set(minhas.map(({ c }) => igual(c)));
  const novas = vem.pages.filter((p) => paginaCheia(p) && !tenho.has(igual(p)));
  return { cur: novas.length ? minhas.length : 0, pages: [...minhas.map(({ p }) => p), ...novas] };
}
// a mesma página do mesmo livro só entra de novo se a nota for outra; nota ou vínculo que faltava aqui é completado
function juntarPaginas(aqui, vem) {
  const l = Array.isArray(aqui) ? aqui.filter(ehObjeto) : [];
  const falta = [];
  for (const m of vem) {
    const ja = l.find((x) => x.book === m.book && x.page === m.page && (!x.note || !m.note || x.note === m.note));
    if (!ja) { falta.push(m); continue; }
    if (!ja.note && m.note) ja.note = m.note;
    if (!ja.grupo && m.grupo) ja.grupo = m.grupo;
    if (!ja.link && m.link) { ja.link = m.link; ja.linkLabel = m.linkLabel; }
  }
  return juntarLista(l, falta, () => false);
}
function juntarGuardadas(aqui, vem) {
  const l = juntarLista(aqui, vem, (a, b) => a.sistema === b.sistema && JSON.stringify(a.dados) === JSON.stringify(b.dados));
  const usadas = new Set(); // cada sessão tem uma ficha padrão só: a daqui vale
  for (const x of l) if (x.padraoEm) { x.padraoEm = x.padraoEm.filter((s) => !usadas.has(s) && usadas.add(s)); if (!x.padraoEm.length) delete x.padraoEm; }
  return l;
}

// grava tudo ou nada (se uma gravação falha, o que estava antes volta)
function gravarBackup(b) {
  const chave = (nome) => chaveDe(b.sistema, nome);
  const aqui = (nome) => lerLocal(chave(nome));
  const novos = [];
  // num backup completo, ficha ou quadro em branco não entra por cima do que tem alguma coisa
  if (b.soFicha || comConteudo(b.ficha) || !comConteudo(aqui('ficha'))) novos.push([chave('ficha'), JSON.stringify(b.ficha)]);
  if (b.quadro && (quadroCheio(b.quadro) || !quadroCheio(aqui('quadro')))) novos.push([chave('quadro'), JSON.stringify(b.quadro)]);
  if (b.notas) novos.push([chave('notas'), JSON.stringify(juntarNotas(aqui('notas'), b.notas))]);
  if (b.livros) novos.push([chave('livros'), JSON.stringify(juntarPaginas(aqui('livros'), b.livros))]);
  if (b.grupos) {
    const g = lerLocal(chave('livros') + '-grupos') || [];
    novos.push([chave('livros') + '-grupos', JSON.stringify([...g, ...b.grupos.filter((x) => !g.some((y) => y.nome === x.nome))])]);
  }
  const semTs = (a) => JSON.stringify({ ...a, id: 0, ts: 0 });
  if (b.redes) novos.push([chave('net-arquiteturas'), JSON.stringify(juntarLista(aqui('net-arquiteturas'), b.redes, (x, y) => semTs(x) === semTs(y)))]);
  if (b.guardadas) novos.push([GUARDADAS_KEY, JSON.stringify(juntarGuardadas(lerLocal(GUARDADAS_KEY), b.guardadas))]);
  if (b.tema) novos.push([THEME_KEY, b.tema]);
  const antes = novos.map(([k]) => [k, localStorage.getItem(k)]);
  try {
    for (const [k, v] of novos) localStorage.setItem(k, v);
  } catch (e) {
    for (const [k, v] of antes) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* ok */ } }
    throw new Error('Não coube no armazenamento deste navegador. Nada foi trocado.');
  }
}
// pergunta antes de trocar a ficha ou o quadro que já existe neste aparelho
async function confirmarTroca(b) {
  const atual = lerLocal(chaveDe(b.sistema, 'ficha'));
  const nomeAtual = nomeDaFicha(atual) || 'sem nome', nomeNovo = nomeDaFicha(b.ficha) || 'sem nome', rpg = SISTEMAS[b.sistema].nome;
  const trocaFicha = comConteudo(atual) && (b.soFicha || comConteudo(b.ficha));
  const trocaQuadro = quadroCheio(b.quadro) && quadroCheio(lerLocal(chaveDe(b.sistema, 'quadro')));
  if (!trocaFicha && !trocaQuadro) return true;
  const fim = b.soFicha ? '' : ' O resto do arquivo se junta ao que você já tem aqui.';
  if (!trocaFicha) return confirmar(`Trocar o quadro de ${rpg} deste aparelho pelo do arquivo? O atual sai daqui, então salve um backup antes se quiser guardar.${fim}`, 'Trocar', 'Cancelar');
  return confirmar(`Trocar a ficha${trocaQuadro ? ' e o quadro' : ''} de ${rpg} deste aparelho (${nomeAtual}) ${trocaQuadro ? 'pelos' : 'pela'} do arquivo (${nomeNovo})? ${trocaQuadro ? 'Os atuais saem daqui, então salve um backup' : 'A atual sai daqui, então baixe ela'} antes se quiser guardar.${fim}`, 'Trocar', 'Cancelar');
}
// texto do arquivo -> confirma -> grava -> reabre. Devolve true se trocou
// depois de gravar, nada da tela salva por cima até recarregar (persistencia.js olha window.__gravandoBackup)
async function aplicarBackupTexto(texto, aviso = (t) => { status.textContent = t; }) {
  let b;
  try { b = lerBackup(texto); } catch (e) { aviso(e.message); return false; }
  if (comGuardada() && b.soFicha) return trocarGuardada(b, aviso);
  // o que está na tela e ainda não foi gravado também conta na hora de juntar
  if (b.sistema === SISTEMA.id && !b.soFicha) for (const f of ['__notesData', '__boardData']) if (window[f]) window[f]();
  if (!(await confirmarTroca(b))) return false;
  if (window.__fichaRemota) window.__fichaRemota.sair();
  clearTimeout(saveTimer); saveTimer = null;
  try { gravarBackup(b); } catch (e) { aviso(e.message); return false; }
  window.__gravandoBackup = true;
  if (b.sistema !== SISTEMA.id) {
    aviso(`Ficha do ${SISTEMAS[b.sistema].nome} carregada — abrindo o ${SISTEMAS[b.sistema].nome}…`);
    setTimeout(() => trocarSistema(b.sistema), 500);
    return true;
  }
  aviso('Ficha carregada — reabrindo…');
  try { sessionStorage.setItem('sk-pular-rpg', '1'); } catch { /* ok */ }
  setTimeout(() => location.reload(), 500);
  return true;
}
// com uma ficha guardada aberta, um arquivo que é só uma ficha troca a dela
async function trocarGuardada(b, aviso) {
  if (b.sistema !== SISTEMA.id) { aviso(`Esse arquivo é de ${SISTEMAS[b.sistema].nome}. Abra ele pela página Fichas.`); return false; }
  const atual = collect();
  const nomeAtual = nomeDaFicha(atual) || 'sem nome', nomeNovo = nomeDaFicha(b.ficha) || 'sem nome';
  if (Object.values(atual).some((v) => v !== '' && v !== false && v != null)
    && !(await confirmar(`Trocar esta ficha guardada (${nomeAtual}) pela do arquivo (${nomeNovo})? Só esta cópia muda; a ficha das suas sessões fica igual.`, 'Trocar', 'Cancelar'))) return false;
  clearTimeout(saveTimer); saveTimer = null;
  window.__fichaAplicar(b.ficha);
  save();
  aviso(`Ficha guardada trocada pela do arquivo (${nomeNovo}).`);
  return true;
}
const LIMITE_ARQUIVO = 30 * 1024 * 1024;
function carregarBackup(file, aviso = (t) => { status.textContent = t; }) {
  if (file.size > LIMITE_ARQUIVO) { aviso('Arquivo grande demais pra ser uma ficha.'); return; }
  const rd = new FileReader();
  rd.onload = () => aplicarBackupTexto(String(rd.result), aviso);
  rd.readAsText(file);
}
// escolher um arquivo do aparelho e carregar
function escolherArquivo(aviso) {
  const i = el('input'); i.type = 'file'; i.accept = '.json,application/json';
  i.addEventListener('change', () => { const f = i.files && i.files[0]; if (f) carregarBackup(f, aviso); });
  i.click();
}

// só o texto de um arquivo escolhido no aparelho (a página Fichas guarda como ficha nova, sem trocar nada)
function escolherTexto(aviso = (t) => { status.textContent = t; }) {
  return new Promise((ok) => {
    const i = el('input'); i.type = 'file'; i.accept = '.json,application/json';
    i.addEventListener('change', () => {
      const f = i.files && i.files[0];
      if (!f) { ok(null); return; }
      if (f.size > LIMITE_ARQUIVO) { aviso('Arquivo grande demais pra ser uma ficha.'); ok(null); return; }
      const rd = new FileReader();
      rd.onload = () => ok(String(rd.result));
      rd.onerror = () => { aviso('Não deu pra ler esse arquivo.'); ok(null); };
      rd.readAsText(f);
    });
    i.click();
  });
}

// ----- Google Drive (nucleo/drive.js) -----
async function salvarNoDrive(sis = SISTEMA.id, aviso = (t) => { status.textContent = t; }) {
  if (comGuardada()) save();
  const b = montarBackup(sis);
  return enviarProDrive(nomeArquivo(sis, b.ficha), b, aviso);
}
async function enviarProDrive(nome, obj, aviso) {
  try {
    aviso('Abrindo o Google Drive…');
    const r = await driveSketcher.salvar(nome, obj);
    if (r) aviso(`Salvo no seu Google Drive, na pasta Sketcher: ${r.nome}`);
    else aviso('');
    return r;
  } catch (e) { aviso(e.message || 'Não deu pra salvar no Drive.'); return null; }
}
async function textoDoDrive(aviso = (t) => { status.textContent = t; }) {
  try { return await driveSketcher.abrir(); } catch (e) { aviso(e.message || 'Não deu pra abrir o Drive.'); return null; }
}
async function carregarDoDrive(aviso = (t) => { status.textContent = t; }) {
  try {
    const texto = await driveSketcher.abrir();
    if (texto != null) return aplicarBackupTexto(texto, aviso);
  } catch (e) { aviso(e.message || 'Não deu pra abrir o Drive.'); }
  return false;
}
window.__backup = { montarBackup, backupSoFicha, nomeArquivo, nomeDaFicha, baixarArquivo, salvarBackup, lerBackup, aplicarBackupTexto, escolherArquivo, escolherTexto, textoDoDrive, salvarNoDrive, enviarProDrive, carregarDoDrive, lerLocal };
/* ================= Google Drive: salvar e abrir fichas no Drive da própria pessoa ================= */
// Nada passa pelo Sketcher: o navegador fala direto com o Google. Permissão "drive.file": o site só enxerga os arquivos
// que ele mesmo criou (a pasta Sketcher e o que vai nela) e os que a pessoa escolher na janela do Drive (Google Picker).
// Configuração no firebase-config.js: driveClientId (cliente OAuth "Aplicativo da Web"), e opcionais driveApiKey
// (padrão: a apiKey do Firebase, com a Google Picker API liberada) e driveAppId (padrão: o número do projeto,
// messagingSenderId). Sem driveClientId os botões avisam que o Drive ainda não foi ligado. Passo a passo: docs/FIREBASE.md.
// Os scripts do Google só são baixados quando a pessoa encosta num botão do Drive (preparar()).
const driveSketcher = (() => {
  const cfg = () => window.FIREBASE_CONFIG || {};
  const ESCOPO = 'https://www.googleapis.com/auth/drive.file';
  const PASTA = 'Sketcher', PASTA_KEY = 'sk-drive-pasta';
  const API = 'https://www.googleapis.com/drive/v3', UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
  const LIMITE = 30 * 1024 * 1024;
  let token = null, expira = 0, cliente = null, espera = null;
  const scripts = {};

  const configurado = () => !!cfg().driveClientId;
  const naoLigado = () => new Error('O Google Drive ainda não foi ligado no Sketcher.');
  function script(src) {
    return scripts[src] || (scripts[src] = new Promise((ok, erro) => {
      const s = document.createElement('script');
      s.src = src; s.async = true; s.onload = ok;
      s.onerror = () => { delete scripts[src]; s.remove(); erro(new Error('Não deu pra falar com o Google. Confira a internet e tente de novo.')); };
      document.head.append(s);
    }));
  }
  let pronto = null;
  function preparar() {
    if (!configurado()) return Promise.resolve();
    if (!pronto) {
      pronto = Promise.all([
        script('https://accounts.google.com/gsi/client'),
        script('https://apis.google.com/js/api.js').then(() => new Promise((ok) => window.gapi.load('picker', ok)))
      ]).catch((e) => { pronto = null; throw e; });
    }
    return pronto;
  }

  // ----- permissão (janela do Google; a primeira vez pergunta, depois só confirma) -----
  function pedirToken() {
    if (token && Date.now() < expira - 60000) return Promise.resolve(token);
    return new Promise((ok, erro) => {
      espera = { ok, erro };
      if (!cliente) {
        cliente = window.google.accounts.oauth2.initTokenClient({
          client_id: cfg().driveClientId, scope: ESCOPO,
          callback: (r) => {
            const e = espera; espera = null; if (!e) return;
            if (r.error || !window.google.accounts.oauth2.hasGrantedAllScopes(r, ESCOPO)) {
              e.erro(new Error(r.error === 'access_denied' || !r.error ? 'Sem a sua permissão o Sketcher não consegue usar o Drive.' : 'O Google recusou o acesso ao Drive.'));
              return;
            }
            token = r.access_token; expira = Date.now() + (+r.expires_in || 3600) * 1000; e.ok(token);
          },
          error_callback: (x) => {
            const e = espera; espera = null; if (!e) return;
            if (x && x.type === 'popup_closed') { e.ok(null); return; } // fechou a janela: desistiu
            e.erro(new Error(x && x.type === 'popup_failed_to_open' ? 'O navegador bloqueou a janela do Google. Toque de novo.' : 'Não deu pra abrir a janela do Google.'));
          }
        });
      }
      cliente.requestAccessToken({ prompt: '' });
    });
  }
  async function api(url, opcoes = {}) {
    const r = await fetch(url, { ...opcoes, headers: { ...(opcoes.headers || {}), Authorization: 'Bearer ' + token } });
    if (r.status === 401) { token = null; throw new Error('A permissão do Drive venceu. Tente de novo.'); }
    if (!r.ok) throw new Error(r.status === 403 ? 'O Google não deixou mexer nesse arquivo.' : r.status === 404 ? 'O arquivo não está mais no Drive.' : 'O Drive não respondeu. Tente de novo.');
    return r;
  }
  const aspas = (t) => String(t).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  const buscar = async (q) => (await (await api(`${API}/files?q=${encodeURIComponent(q)}&fields=files(id,name)&spaces=drive&pageSize=10`)).json()).files || [];

  // a pasta Sketcher no Meu Drive (criada pelo site na primeira vez)
  async function pasta() {
    let id = null;
    try { id = localStorage.getItem(PASTA_KEY); } catch { /* ok */ }
    if (id) {
      try { const f = await (await api(`${API}/files/${encodeURIComponent(id)}?fields=id,trashed`)).json(); if (f && !f.trashed) return id; } catch { /* sumiu: procura ou cria */ }
    }
    const achou = await buscar(`name='${PASTA}' and mimeType='application/vnd.google-apps.folder' and trashed=false`);
    if (achou.length) id = achou[0].id;
    else {
      const r = await api(`${API}/files?fields=id`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: PASTA, mimeType: 'application/vnd.google-apps.folder' }) });
      id = (await r.json()).id;
    }
    try { localStorage.setItem(PASTA_KEY, id); } catch { /* ok */ }
    return id;
  }

  // grava o arquivo na pasta Sketcher; se já tem um com o mesmo nome lá, atualiza ele (não cria cópia)
  async function salvar(nome, obj) {
    if (!configurado()) throw naoLigado();
    await preparar();
    if (!(await pedirToken())) return null;
    const dir = await pasta();
    const [velho] = await buscar(`name='${aspas(nome)}' and '${aspas(dir)}' in parents and trashed=false`);
    const meta = velho ? { name: nome } : { name: nome, mimeType: 'application/json', parents: [dir] };
    const corpo = new FormData();
    corpo.append('metadata', new Blob([JSON.stringify(meta)], { type: 'application/json' }));
    corpo.append('file', new Blob([JSON.stringify(obj)], { type: 'application/json' }));
    const url = velho ? `${UPLOAD}/files/${encodeURIComponent(velho.id)}?uploadType=multipart&fields=id,name,webViewLink`
      : `${UPLOAD}/files?uploadType=multipart&fields=id,name,webViewLink`;
    const f = await (await api(url, { method: velho ? 'PATCH' : 'POST', body: corpo })).json();
    return { id: f.id, nome: f.name || nome, link: f.webViewLink || '' };
  }

  // abre a janela do Drive pra pessoa escolher um .json e devolve o texto dele (null se desistiu)
  async function abrir() {
    if (!configurado()) throw naoLigado();
    await preparar();
    if (!(await pedirToken())) return null;
    const P = window.google.picker;
    const id = await new Promise((ok) => {
      const vista = new P.DocsView(P.ViewId.DOCS).setMimeTypes('application/json').setIncludeFolders(true).setMode(P.DocsViewMode.LIST);
      const janela = new P.PickerBuilder()
        .setAppId(String(cfg().driveAppId || cfg().messagingSenderId || ''))
        .setOAuthToken(token)
        .setDeveloperKey(cfg().driveApiKey || cfg().apiKey)
        .setLocale('pt-BR')
        .setTitle('Escolha a ficha (.json)')
        .addView(vista)
        .setCallback((d) => {
          if (d.action === P.Action.PICKED) ok(d.docs && d.docs[0] && d.docs[0].id);
          else if (d.action === P.Action.CANCEL) ok(null);
        })
        .build();
      janela.setVisible(true);
      // a janela do Google tem z-index baixo: passa por cima da Comunidade e do menu (estilo na própria janela)
      const subir = () => document.querySelectorAll('.picker-dialog-bg, .picker-dialog').forEach((e) => { e.style.zIndex = e.classList.contains('picker-dialog') ? '2147483001' : '2147483000'; });
      subir(); setTimeout(subir, 50); setTimeout(subir, 400);
    });
    if (!id) return null;
    const meta = await (await api(`${API}/files/${encodeURIComponent(id)}?fields=size,name`)).json();
    if (+meta.size > LIMITE) throw new Error('Esse arquivo é grande demais pra ser uma ficha.');
    return (await api(`${API}/files/${encodeURIComponent(id)}?alt=media`)).text();
  }

  return { configurado, preparar, salvar, abrir };
})();
window.__drive = driveSketcher;
// botão do Drive: encostar já começa a baixar o Google (a janela de permissão precisa abrir logo depois do toque)
const prepararDrive = (b) => { const p = () => { driveSketcher.preparar().catch(() => {}); }; b.addEventListener('pointerdown', p); b.addEventListener('focus', p); return b; };
/* ================= retrato ================= */
function setupPortrait() {
  const box = $('#portrait'), file = $('#portrait-file'), img = $('#portrait-img');
  if (!box) return; // ficha sem retrato
  const open = () => file.click();
  box.addEventListener('click', open);
  box.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
  file.addEventListener('change', () => {
    const f = file.files && file.files[0];
    if (!f) return;
    const rd = new FileReader();
    rd.onload = () => {
      const im = new Image();
      im.onload = () => {
        const max = 900; const k = Math.min(1, max / Math.max(im.width, im.height));
        if (k < 1) {
          const cv = document.createElement('canvas');
          cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k);
          cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
          img.src = cv.toDataURL('image/jpeg', 0.85);
        } else img.src = rd.result;
        box.classList.add('hasimg');
        scheduleSave();
      };
      im.src = rd.result;
    };
    rd.readAsDataURL(f);
  });
}

/* ================= celular deitado: a ficha inteira cabe na tela + editor grande do campo tocado ================= */
let landOn = false;
let qeField = null;
const coarseQ = window.matchMedia('(pointer: coarse)');
// o aparelho está deitado? (pela orientação do aparelho, não da área da página — o teclado não engana)
function deviceLandscape() {
  const t = screen.orientation && screen.orientation.type;
  if (t) return t.startsWith('landscape');
  if (typeof window.orientation === 'number') return Math.abs(window.orientation) === 90;
  return window.innerWidth > window.innerHeight;
}
// celular deitado = tela de toque, lado menor do aparelho com até 600px, e aparelho na horizontal
function phoneLandscape() {
  return (coarseQ.matches || navigator.maxTouchPoints > 0) && Math.min(screen.width, screen.height) <= 600 && deviceLandscape();
}
const wantLand = () => phoneLandscape();
function updateLayout() {
  const l = wantLand();
  if (l) setMob(false); else setMob(wantMob());
  setLand(l);
  applyScale();
}
function setLand(on) {
  if (on === landOn) return;
  landOn = on;
  document.body.classList.toggle('land', on);
  if (!on) closeQedit();
  applyScale();
}

// editor grande: o campo tocado na ficha é editado numa caixa no topo da tela
const QE_SEL = '.pdflayer .fx input:not([type=checkbox]), .pdflayer .fx textarea';
function qeList() { return [...qeField.closest('.pdflayer').querySelectorAll(QE_SEL)]; }
function openQedit(f) {
  if (qeField) qeField.closest('.fx')?.classList.remove('qe-on');
  qeField = f;
  const host = f.closest('.fx');
  host.classList.add('qe-on');
  const box = $('#qe-box');
  box.innerHTML = '';
  const ctl = f.tagName === 'TEXTAREA' ? el('textarea') : el('input');
  if (ctl.tagName === 'INPUT') {
    ctl.type = f.type === 'number' ? 'number' : 'text';
    if (f.type === 'number') ctl.inputMode = 'numeric';
    ctl.enterKeyHint = 'next';
  }
  ctl.value = f.value;
  ctl.setAttribute('aria-label', host.dataset.label || f.dataset.f);
  ctl.addEventListener('input', () => {
    f.value = ctl.value;
    f.dispatchEvent(new Event('input', { bubbles: true })); // salva e recalcula como se digitasse na ficha
  });
  ctl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && ctl.tagName === 'INPUT') { e.preventDefault(); qeMove(1); }
    else if (e.key === 'Escape') { e.preventDefault(); closeQedit(); }
  });
  box.append(ctl);
  $('#qe-lbl').textContent = host.dataset.label || f.dataset.f;
  $('#qedit').classList.add('open');
  document.body.classList.add('qe-open'); // a ficha desce pra nada ficar escondido atrás do editor
  ctl.focus({ preventScroll: true });
  const r = host.getBoundingClientRect(); // o campo fica visível logo abaixo do editor
  if (r.top < 84 || r.bottom > window.innerHeight) window.scrollBy(0, r.top - 90);
  if (ctl.tagName === 'INPUT') { try { ctl.select(); } catch { /* número não seleciona em alguns aparelhos */ } }
}
function qeMove(d) {
  const list = qeList();
  const n = list[list.indexOf(qeField) + d];
  if (n) openQedit(n); else closeQedit();
}
function closeQedit() {
  if (qeField) qeField.closest('.fx')?.classList.remove('qe-on');
  qeField = null;
  $('#qedit').classList.remove('open');
  document.body.classList.remove('qe-open');
  $('#qe-box').innerHTML = '';
}
document.addEventListener('focusin', (e) => {
  if (!landOn || $('#linkbar').classList.contains('open')) return;
  const f = e.target;
  if (f.matches && f.matches(QE_SEL)) openQedit(f);
});
document.addEventListener('pointerdown', (e) => {
  if (!qeField || e.target.closest('#qedit') || e.target.closest('.pdflayer .fx')) return;
  closeQedit(); // tocar fora fecha o editor
});
$('#qe-prev').addEventListener('click', () => qeMove(-1));
$('#qe-next').addEventListener('click', () => qeMove(1));
$('#qe-ok').addEventListener('click', closeQedit);

/* ================= abrir e fechar as seções do menu ☰ (RPG, Páginas, Comunidade, Ficha) =================
   dobrar(cab, corpo, fechar, animar) troca o estado na hora (classe e aria do cabeçalho) e, com animar, faz o
   glitch só durante a troca:
   - abrindo: o cabeçalho pisca, o corpo "carrega" aos trancos (altura em degraus, tremido, com uma linha de
     varredura na borda de baixo) e cada item entra tremendo, com o nome se decifrando de símbolos até o texto;
   - fechando: os nomes viram símbolos, os itens saem tremendo pro lado e o corpo desaba aos trancos.
   Sem animação no celular deitado (as seções ficam sempre abertas) e pra quem pede menos movimento.
   O texto mexido é sempre o mesmo nó: no fim (ou se a pessoa clicar de novo no meio) ele volta ao original. */
const DOBRA_SIMB = '01<>/\\|[]{}#%&$*+=_?!^~';
const DOBRA_ABRE = 420, DOBRA_FECHA = 300;
const dobraSimbolo = () => DOBRA_SIMB[Math.floor(Math.random() * DOBRA_SIMB.length)];

// os textos que se embaralham: nomes dos itens e do cabeçalho (os contadores e ícones ficam quietos)
function dobraTextos(cab, corpo) {
  const out = [];
  const pegar = (raiz, i) => {
    const w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      if (!n.textContent.trim() || n.parentElement.closest('.cm-n, .chev, .gl-fx, [aria-hidden="true"]')) continue;
      out.push({ n, t: n.textContent, i });
    }
  };
  pegar(cab, -1);
  [...corpo.querySelectorAll(':scope > .m-item')].filter((it) => !it.hidden).forEach((it, i) => pegar(it, i));
  return out;
}
function dobraRestaurar(corpo) {
  cancelAnimationFrame(corpo._dobraR);
  (corpo._dobraTx || []).forEach((x) => { if (x.n.textContent !== x.t) x.n.textContent = x.t; });
  corpo._dobraTx = null;
}
// abrindo: cada nome se decifra da esquerda pra direita (um atrás do outro); fechando: as letras viram símbolos
function dobraEmbaralhar(cab, corpo, abrindo) {
  const tx = corpo._dobraTx = dobraTextos(cab, corpo);
  const ini = performance.now();
  let ultimo = 0;
  const passo = (agora) => {
    if (corpo._dobraTx !== tx) return;
    if (agora - ultimo < 40) { corpo._dobraR = requestAnimationFrame(passo); return; } // trancos, não liso
    ultimo = agora;
    let falta = false;
    for (const x of tx) {
      const atraso = x.i < 0 ? 0 : (abrindo ? 60 + x.i * 45 : x.i * 20);
      const dur = x.i < 0 ? 200 : (abrindo ? 300 : 200);
      const p = Math.min(1, Math.max(0, (agora - ini - atraso) / dur));
      if (abrindo ? p < 1 : true) falta = true;
      const len = x.t.length;
      let s = '';
      for (let k = 0; k < len; k++) {
        const c = x.t[k];
        if (c === ' ') { s += c; continue; }
        const certo = abrindo ? k < Math.floor(p * len) : (x.i < 0 ? p >= 1 || Math.random() > p : Math.random() > p);
        s += certo ? c : dobraSimbolo();
      }
      if (x.i < 0 && !abrindo && p >= 1) s = x.t; // o cabeçalho continua com o nome
      x.n.textContent = s;
    }
    if (falta && agora - ini < (abrindo ? 1400 : DOBRA_FECHA)) corpo._dobraR = requestAnimationFrame(passo);
    else if (abrindo) dobraRestaurar(corpo);
  };
  corpo._dobraR = requestAnimationFrame(passo);
}

function dobrar(cab, corpo, fechar, animar = true) {
  cab.classList.toggle('closed', fechar);
  cab.setAttribute('aria-expanded', String(!fechar));
  clearTimeout(corpo._dobraT);
  dobraRestaurar(corpo);
  corpo.classList.remove('fx-abre', 'fx-fecha');
  cab.classList.remove('fx-cab');
  const mexer = animar && !!cab.getClientRects().length && !document.body.classList.contains('land')
    && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!fechar) {
    corpo.classList.remove('closed');
    if (!mexer) return;
    const itens = [...corpo.querySelectorAll(':scope > .m-item')].filter((it) => !it.hidden);
    itens.forEach((it, i) => it.style.setProperty('--i', i));
    corpo.style.setProperty('--fh', corpo.offsetHeight + 'px'); // a altura aberta (com a borda)
    void cab.offsetWidth; // recomeça a piscada se clicar de novo no meio
    corpo.classList.add('fx-abre'); cab.classList.add('fx-cab');
    dobraEmbaralhar(cab, corpo, true);
    corpo._dobraT = setTimeout(() => { corpo.classList.remove('fx-abre'); cab.classList.remove('fx-cab'); dobraRestaurar(corpo); },
      Math.max(DOBRA_ABRE, 60 + itens.length * 45 + 320));
  } else {
    if (!mexer) { corpo.classList.add('closed'); return; }
    [...corpo.querySelectorAll(':scope > .m-item')].filter((it) => !it.hidden).forEach((it, i) => it.style.setProperty('--i', i));
    corpo.style.setProperty('--fh', corpo.offsetHeight + 'px');
    void cab.offsetWidth;
    corpo.classList.add('fx-fecha'); cab.classList.add('fx-cab');
    dobraEmbaralhar(cab, corpo, false);
    corpo._dobraT = setTimeout(() => { corpo.classList.remove('fx-fecha'); cab.classList.remove('fx-cab'); dobraRestaurar(corpo); corpo.classList.add('closed'); }, DOBRA_FECHA);
  }
}
/* ================= boot ================= */
const fichaSalva = lerSalvo();
montarFicha(fichaSalva);
rotularAbas();
setMob(wantMob());
setLand(wantLand());
lerCampos();

load(fichaSalva);
recalc();

document.addEventListener('input', (e) => {
  if (!e.target.matches('[data-f]')) return;
  scheduleSave();
  if (FICHA.gatilhoCalculo && e.target.matches(FICHA.gatilhoCalculo)) recalc();
});
document.addEventListener('change', (e) => {
  if (e.target.matches('input[type=checkbox][data-f]')) scheduleSave();
});

// menu
$('#btn-menu').addEventListener('click', () => openMenu(true));
$('#btn-menu-close').addEventListener('click', () => openMenu(false));
$('#backdrop').addEventListener('click', () => openMenu(false));
aoEsc(40, () => { if (!$('#menu').classList.contains('open')) return false; openMenu(false); return true; });

// seções recolhíveis do menu
const FOLD_KEY = 'cpr-menu-fold';
let folds = {};
try { folds = JSON.parse(localStorage.getItem(FOLD_KEY) || '{}'); } catch { /* ok */ }
document.querySelectorAll('.m-sec.fold').forEach(h => {
  const body = document.getElementById(h.dataset.fold);
  dobrar(h, body, !!folds[h.dataset.fold], false);
  h.addEventListener('click', () => {
    const c = !h.classList.contains('closed'); // o cabeçalho muda na hora; o corpo pode estar no meio da animação
    dobrar(h, body, c);
    folds[h.dataset.fold] = c;
    try { localStorage.setItem(FOLD_KEY, JSON.stringify(folds)); } catch { /* ok */ }
  });
});

// abas (dentro do menu)
document.querySelectorAll('.tab').forEach((t, i) => t.addEventListener('click', () => { showPage(i); openMenu(false); }));

// zoom (lupa flutuante)
$('#zoom-fab').addEventListener('click', (e) => {
  e.stopPropagation();
  $('#zoom-pop').classList.toggle('open');
});
document.addEventListener('click', (e) => {
  if (!e.target.closest('#zoom-pop') && !e.target.closest('#zoom-fab')) $('#zoom-pop').classList.remove('open');
});
aoEsc(50, () => { const z = $('#zoom-pop'); if (!z.classList.contains('open')) return false; z.classList.remove('open'); return true; });

$('#z-in').addEventListener('click', () => {
  if (zoomMode === 'fit') { const vw = document.documentElement.clientWidth - 16; zoomVal = Math.min(vw, 1920) / 1920; }
  zoomMode = 'manual'; zoomVal = Math.min(ZMAX, zoomVal * 1.15); applyScale();
});
$('#z-out').addEventListener('click', () => {
  if (zoomMode === 'fit') { const vw = document.documentElement.clientWidth - 16; zoomVal = Math.min(vw, 1920) / 1920; }
  zoomMode = 'manual'; zoomVal = Math.max(ZMIN, zoomVal / 1.15); applyScale();
});
$('#z-fit').addEventListener('click', () => { zoomMode = 'fit'; applyScale(); sequencia.rolarPara(sequencia.atual()); });
window.addEventListener('resize', updateLayout);
// ao girar o aparelho, confere de novo (alguns celulares avisam antes de terminar de girar)
const aoGirar = () => { updateLayout(); setTimeout(updateLayout, 350); };
window.addEventListener('orientationchange', aoGirar);
if (screen.orientation && screen.orientation.addEventListener) screen.orientation.addEventListener('change', aoGirar);
// imprimir sempre usa o desenho do PDF, mesmo no celular
let mobBeforePrint = false;
window.addEventListener('beforeprint', () => { mobBeforePrint = mobOn; if (mobOn) setMob(false); });
window.addEventListener('afterprint', () => { if (mobBeforePrint) setMob(true); });

// ações
$('#btn-savebak').addEventListener('click', () => { openMenu(false); salvarBackup(); });
$('#btn-loadbak').addEventListener('click', () => $('#backup-file').click());
$('#backup-file').addEventListener('change', (e) => {
  const f = e.target.files && e.target.files[0];
  if (f) { openMenu(false); carregarBackup(f); }
  e.target.value = '';
});
prepararDrive($('#btn-drive-salvar')).addEventListener('click', () => { openMenu(false); salvarNoDrive(); });
prepararDrive($('#btn-drive-abrir')).addEventListener('click', () => { openMenu(false); carregarDoDrive(); });
$('#btn-clear').addEventListener('click', async () => {
  if (comGuardada()) { // uma ficha guardada (ou a padrão do mestre): limpa só ela
    const nome = nomeDaFicha(collect());
    if (!(await confirmar(`Limpar a ficha ${nome ? `“${nome}”` : 'aberta'}? Tudo o que está escrito nela some, e isso não tem volta. Suas outras fichas não mudam.`, 'Limpar'))) return;
    if (!comGuardada()) return;
    window.__fichaAplicar({});
    save();
    openMenu(false);
    status.textContent = 'Ficha limpa — comece de novo';
    return;
  }
  if (window.__fichaRemota) return; // o botão some enquanto o mestre edita a ficha de um player
  if (!(await confirmar('Apagar TODA a ficha salva neste navegador? Isso não tem volta.'))) return;
  localStorage.removeItem(KEY);
  savedExtra = {};
  for (const f of fields) { if (f.type === 'checkbox') f.checked = false; else f.value = ''; }
  const img = $('#portrait-img');
  if (img) { img.removeAttribute('src'); $('#portrait').classList.remove('hasimg'); }
  if (window.__clearBoard) window.__clearBoard();
  if (window.__clearNotes) window.__clearNotes();
  recalc();
  openMenu(false);
  status.textContent = 'Ficha limpa — comece de novo';
});

setupPortrait();
showPage(0);


// ---------- voltar do celular e do navegador: anda pra trás dentro do Sketcher ----------
// O site é uma página só; sem isto, o voltar do aparelho (botão, gesto, seta do navegador) saía do site. Agora cada passo
// que a pessoa dá — trocar de tela (tela inicial, entrada, sessões, sala e as abas dela, páginas da ficha) ou abrir algo
// por cima (menu ☰, Criação rápida, janelas, painéis) — vira uma entrada no histórico do navegador, e o voltar desfaz o
// último: fecha o que está por cima (como o Esc) ou volta pra tela anterior. Do primeiro passo pra trás, sai do site.
// Só entra no histórico o que a pessoa fez (toque ou tecla): o Chrome pula as entradas criadas sem isso.
// O que mudou sozinho (sessão carregando, volta do login) atualiza a entrada atual em vez de criar outra. Rolar de uma
// página da ficha pra outra também: rolar não é um passo. Cada entrada de página guarda o ponto dela em que a pessoa estava.

(() => {
  // o que conta como "algo por cima" (fecha com o Esc); a Criação rápida e as janelas da conta também
  const CAMADAS = ['#menu.open', '#sk-cria:not([hidden])', '#sk-conta-email:not([hidden])', '#ini-config:not([hidden])', '.cfm-bg',
    '.jn-bg', '.cm-modal-fundo', '#bkmodal.open', 'body.reading #lvdrawer.aberta', '#zoom-pop.open', '.cm-sino-painel:not([hidden])',
    '.cm-fx-menu', '.cm-fx-barra'];
  const visivel = (e) => !!e && e.getClientRects().length > 0;
  const camadas = () => CAMADAS.reduce((n, s) => n + [...document.querySelectorAll(s)].filter(visivel).length, 0);
  const bloqueado = () => visivel(document.getElementById('sk-termos')); // os Termos não saem com o voltar

  // onde a pessoa está: tela inicial, Comunidade (entrada, sessões, sala e aba) ou a página da ficha
  function lugar() {
    if (typeof escolhaRpg !== 'undefined' && escolhaRpg.aberta()) return 'inicio';
    const c = window.__comuLugar && window.__comuLugar.atual();
    if (c) return c;
    const i = [...document.querySelectorAll('.sheet')].findIndex((x) => x.classList.contains('active'));
    return 'pag:' + Math.max(0, i);
  }
  function irPara(l, f) {
    if (l === lugar()) return;
    if (l === 'inicio') { abrirEscolhaRpg(); return; }
    if (typeof escolhaRpg !== 'undefined' && escolhaRpg.aberta()) escolhaRpg.fechar();
    if (l.startsWith('pag:')) {
      if (window.__comuLugar) window.__comuLugar.ir(null);
      const i = +l.slice(4);
      if (typeof showPage === 'function' && document.querySelectorAll('.sheet')[i]) showPage(i, f);
      return;
    }
    if (window.__comuLugar) window.__comuLugar.ir(l);
  }

  // ---------- histórico: cada entrada guarda o lugar e quantas camadas estavam abertas ----------
  // (a página rola em pé agora: quem cuida da posição é a sequência, não o navegador)
  try { history.scrollRestoration = 'manual'; } catch { /* ok */ }
  const passos = {};
  const ehPagina = (l) => l.startsWith('pag:');
  const ponto = () => { const p = sequencia.posicao(); return p ? p.f : undefined; };
  let atual = 0, proximo = 1, navegando = false, ultimoGesto = 0;
  const agora = () => ({ l: lugar(), n: camadas() });
  const igual = (a, b) => a && b && a.l === b.l && a.n === b.n;
  const comGesto = () => (navigator.userActivation ? navigator.userActivation.isActive : false) || Date.now() - ultimoGesto < 2500;

  function registrar() {
    if (navegando || bloqueado()) return;
    const s = agora(), ant = passos[atual];
    if (igual(s, ant)) return;
    // fechou o que estava aberto sem usar o voltar: só atualiza (a entrada anterior continua servindo)
    if (ant && s.l === ant.l && s.n < ant.n) { passos[atual] = s; return; }
    if (ant && ehPagina(ant.l) && !ehPagina(s.l)) ant.f = ponto(); // foi pra Comunidade: a ficha continua onde estava, por baixo
    if (ant && comGesto()) {
      atual = proximo++;
      passos[atual] = s;
      try { history.pushState({ sk: atual }, ''); } catch { /* sem histórico */ }
    } else {
      passos[atual] = s;
      try { history.replaceState({ ...(history.state || {}), sk: atual }, ''); } catch { /* ok */ }
    }
  }

  // fecha o de cima com um Esc de mentira; devolve se algo mudou na página
  function fecharUmaCamada() {
    const obs = new MutationObserver(() => {});
    obs.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'hidden', 'style'] });
    const alvo = document.activeElement && document.activeElement !== document.body ? document.activeElement : document;
    alvo.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
    const mudou = obs.takeRecords().length > 0;
    obs.disconnect();
    return mudou;
  }

  addEventListener('popstate', (e) => {
    const id = e.state && typeof e.state.sk === 'number' ? e.state.sk : 0;
    const alvo = passos[id] || passos[0];
    if (!alvo) return;
    const antes = agora(), anterior = atual;
    atual = id;
    if (bloqueado()) return;
    navegando = true;
    try {
      // primeiro fecha o que estiver por cima a mais; depois troca de tela
      for (let k = 0; k < 8 && camadas() > alvo.n; k++) if (!fecharUmaCamada()) break;
      if (lugar() !== alvo.l) irPara(alvo.l, alvo.f);
    } finally {
      setTimeout(() => {
        navegando = false;
        const depois = agora();
        passos[atual] = depois;
        // nada mudou (o que essa entrada fazia já tinha sido desfeito por outro caminho): anda mais um pra trás
        if (igual(depois, antes) && id > 0 && id < anterior) history.back();
      }, 80);
    }
  });

  // gesto da pessoa: anota a hora e confere o passo logo depois do que o clique/tecla fizer
  const depoisDoGesto = () => { ultimoGesto = Date.now(); setTimeout(registrar, 60); setTimeout(registrar, 400); };
  addEventListener('click', depoisDoGesto, true);
  addEventListener('keyup', depoisDoGesto, true);
  addEventListener('sk:trocando-pagina', (e) => {
    const l = lugar(), p = passos[atual];
    if (!ehPagina(l) || !p || p.l !== l) return;
    if (!e.detail.rolando) { p.f = ponto(); return; }
    // rolou pra outra página: a entrada de agora (e as de antes que eram o mesmo lugar) passam a ser ela
    for (let k = atual; k >= 0 && passos[k] && passos[k].l === l; k--) passos[k] = { l: 'pag:' + e.detail.pagina, n: passos[k].n };
  });
  addEventListener('sk:pagina', () => setTimeout(registrar, 0));
  addEventListener('cm-fechou', () => setTimeout(registrar, 0));
  setInterval(registrar, 700); // o que muda sozinho (sessão chegando, login) atualiza a entrada atual

  // começo: a entrada de agora é a 0
  setTimeout(() => {
    passos[0] = agora();
    try { history.replaceState({ ...(history.state || {}), sk: 0 }, ''); } catch { /* ok */ }
  }, 0);
  window.__voltar = { lugar, passos: () => ({ atual, passos: { ...passos } }) };
})();
/* ================= quadro livre (história): a mesa tática, que cresce conforme anda =================
   Sem páginas: é um quadro só, feito de pedaços de QT × QT pontos (como os chunks do Minecraft). Começa com a área
   de antes (2 × 1 pedaços) e, quando a tela chega perto da borda (arrastando com a Mão, com dois dedos, rolando ou
   afastando o zoom), ganha pedaços daquele lado. Desenhar ou arrastar uma coisa perto da borda também gera. Só os
   pedaços desenhados têm canvas e vão pro armazenamento (WebP; onde não tem, PNG): o resto é fundo.
   Coordenadas: tudo é guardado em pontos do mundo (x, y podem ser negativos). #board tem o tamanho dos pedaços
   gerados e, dentro, #qd-mundo é deslocado pra que o ponto (0, 0) do mundo caia no lugar certo; pedaços, linhas de
   link e coisas soltas ficam no mundo. O canvas de efeitos (laser, laço) cobre só a tela e desenha convertendo.
   Ferramentas: Caneta, Borracha, Laço (contorna: o desenho de dentro vira um pedaço solto e as coisas de dentro vão
   junto; arrasta, Apagar, Duplicar, Cor, OK), Link (toca numa coisa e noutra: uma linha de dados liga as duas),
   Ping (alvo numerado), Laser (some sozinho), Mão, Nota, Texto, Imagem, Desfazer/Refazer (Ctrl+Z / Ctrl+Y).
   Formato salvo (v 2): { v, fundo, lim: {x0,y0,x1,y1} (pedaços gerados), tiles: {"cx,cy": imagem}, items, links }.
   As páginas de antes ({cur, pages}) viram áreas lado a lado (a página i começa em x = i × 2·QT), com o título num
   texto em cima; o desenho em JPEG sobre branco das páginas bem antigas perde o branco. */
const BOARD_KEY = chaveLocal('quadro');
const BOARD_OLD = SISTEMA.id === 'cpr' ? 'cpr-quadro-v1' : null; // quadro da versão bem antiga (só do CPR)
const QT = 1024; // lado de um pedaço do quadro, em pontos
const QD_FUNDOS = [['grade', 'Grade tática'], ['relevo', 'Mapa de relevo'], ['hex', 'Hexágonos'], ['circuito', 'Circuito'], ['branco', 'Papel branco']];
const QD_CORES = [['ficha', 'Cor da ficha'], ['#4de1ff', 'Ciano'], ['#7cff6b', 'Verde'], ['#ffd23f', 'Amarelo'], ['#ffffff', 'Branco'], ['#111111', 'Preto']];
const QD_TRACOS = [[3, 'fino'], [6, 'médio'], [12, 'grosso'], [22, 'marcador']];
const QD_MAX = 64; // no máximo 64 × 64 pedaços

function setupBoard() {
  const board = $('#board');
  if (!board) return;
  const $$ = (q) => [...document.querySelectorAll(q)];
  const mundo = $('#qd-mundo'), area = $('#qd-area'), palco = $('#qd-palco'), tela = $('#qd-tela'), svgLinks = $('#qd-links');
  const fx = $('#board-fx'), fxc = fx.getContext('2d'), mira = $('#qd-mira');
  let tool = 'caneta', corEsc = 'ficha', espessura = 6, drawing = false, last = null;
  let saveT = null, topZ = 10, rendered = false, emUso = false;
  const desfazer = [], refazer = [];
  const cor = () => (corEsc === 'ficha' ? corDaFicha() : corEsc);
  const novoId = () => `q${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const vazio = () => ({ v: 2, fundo: 'grade', lim: { x0: 0, y0: 0, x1: 1, y1: 0 }, tiles: {}, items: [], links: [] });

  // ---------- os dados (formato novo, ou as páginas de antes, que viram áreas na primeira exibição) ----------
  let dado = vazio(), antigas = null;
  try {
    let d = JSON.parse(localStorage.getItem(BOARD_KEY) || 'null');
    if (!d) {
      const old = BOARD_OLD && JSON.parse(localStorage.getItem(BOARD_OLD) || 'null');
      if (old) { d = { cur: 0, pages: [old] }; localStorage.removeItem(BOARD_OLD); }
    }
    if (d && d.v === 2) dado = { ...vazio(), ...d, lim: { ...vazio().lim, ...(d.lim || {}) }, tiles: d.tiles || {}, items: d.items || [], links: d.links || [] };
    else if (d && Array.isArray(d.pages) && d.pages.length) antigas = d.pages;
  } catch { /* corrompido — começa do zero */ }
  let lim = { ...dado.lim };

  // ---------- os pedaços ----------
  const tiles = new Map(); // "cx,cy" → { c, x (contexto) }
  const sujos = new Set(); // pedaços mudados desde o último salvar
  const chave = (cx, cy) => `${cx},${cy}`;
  function tile(cx, cy, criar) {
    const kk = chave(cx, cy);
    let t = tiles.get(kk);
    if (t || !criar) return t;
    garantir(cx, cy);
    const c = el('canvas', 'qd-tile');
    c.width = QT; c.height = QT;
    Object.assign(c.style, { left: `${cx * QT}px`, top: `${cy * QT}px` });
    mundo.insertBefore(c, mundo.firstChild);
    t = { c, x: c.getContext('2d') };
    tiles.set(kk, t);
    return t;
  }
  // os pedaços que um retângulo do mundo toca (criar: gera os que faltam)
  function cadaTile(x0, y0, x1, y1, criar, fn) {
    for (let cy = Math.floor(y0 / QT); cy <= Math.floor(y1 / QT); cy++) {
      for (let cx = Math.floor(x0 / QT); cx <= Math.floor(x1 / QT); cx++) {
        const t = tile(cx, cy, criar);
        if (!t) continue;
        tocar(cx, cy);
        t.x.save(); t.x.translate(-cx * QT, -cy * QT);
        fn(t.x);
        t.x.restore();
      }
    }
  }
  // um pedaço que vai mudar: guarda como estava (pro desfazer) e marca pra salvar
  function tocar(cx, cy) {
    const kk = chave(cx, cy), op = desfazer[desfazer.length - 1];
    if (op && op.aberta && !op.tiles.has(kk)) op.tiles.set(kk, copia(kk));
    sujos.add(kk);
  }
  function copia(kk) {
    const t = tiles.get(kk);
    if (!t) return null;
    const c = document.createElement('canvas'); c.width = QT; c.height = QT;
    c.getContext('2d').drawImage(t.c, 0, 0);
    return c;
  }
  const temTinta = (t) => {
    const p = t.x.getImageData(0, 0, QT, QT).data;
    for (let i = 3; i < p.length; i += 32) if (p[i] > 4) return true;
    return false;
  };

  // ---------- o tamanho do quadro (os pedaços gerados) ----------
  let W = 0, H = 0, k = 1;
  function layout() {
    W = (lim.x1 - lim.x0 + 1) * QT; H = (lim.y1 - lim.y0 + 1) * QT;
    Object.assign(board.style, { width: `${W}px`, height: `${H}px`, backgroundPosition: `${-lim.x0 * QT}px ${-lim.y0 * QT}px`, transform: `scale(${k})` });
    Object.assign(mundo.style, { left: `${-lim.x0 * QT}px`, top: `${-lim.y0 * QT}px` });
    Object.assign(svgLinks.style, { left: `${lim.x0 * QT}px`, top: `${lim.y0 * QT}px`, width: `${W}px`, height: `${H}px` });
    svgLinks.setAttribute('viewBox', `${lim.x0 * QT} ${lim.y0 * QT} ${W} ${H}`);
    area.style.width = `${Math.round(W * k)}px`;
    area.style.height = `${Math.round(H * k)}px`;
  }
  // gera os pedaços até (cx, cy); se cresceu pra esquerda ou pra cima, a tela não pula
  function garantir(cx, cy) {
    const n = { x0: Math.min(lim.x0, cx), y0: Math.min(lim.y0, cy), x1: Math.max(lim.x1, cx), y1: Math.max(lim.y1, cy) };
    if (n.x1 - n.x0 >= QD_MAX || n.y1 - n.y0 >= QD_MAX) return false;
    if (n.x0 === lim.x0 && n.y0 === lim.y0 && n.x1 === lim.x1 && n.y1 === lim.y1) return false;
    const dx = (lim.x0 - n.x0) * QT * k, dy = (lim.y0 - n.y0) * QT * k;
    lim = n; layout();
    if (dx) palco.scrollLeft += dx;
    if (dy) palco.scrollTop += dy;
    return true;
  }
  // a tela perto da borda: gera mais pedaços daquele lado (e sempre sobra espaço pra rolar)
  function crescer() {
    if (!rendered || !palco.clientWidth) return;
    const mx = palco.clientWidth * 0.35, my = palco.clientHeight * 0.35;
    for (let i = 0; i < 12; i++) {
      let mudou = false;
      if (palco.scrollLeft < mx) mudou = garantir(lim.x0 - 1, lim.y0) || mudou;
      if (palco.scrollLeft + palco.clientWidth > palco.scrollWidth - mx) mudou = garantir(lim.x1 + 1, lim.y0) || mudou;
      if (palco.scrollTop < my) mudou = garantir(lim.x0, lim.y0 - 1) || mudou;
      if (palco.scrollTop + palco.clientHeight > palco.scrollHeight - my) mudou = garantir(lim.x0, lim.y1 + 1) || mudou;
      if (!mudou) break;
    }
  }
  palco.addEventListener('scroll', () => { crescer(); fxPedir(); });

  // ---------- coordenadas ----------
  const escala = () => board.getBoundingClientRect().width / W || 1; // pontos da tela por ponto do mundo
  const escalaPalco = () => { const r = palco.getBoundingClientRect(); return palco.offsetWidth ? r.width / palco.offsetWidth : 1; };
  const noMundo = (e) => {
    const r = board.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (W / r.width) + lim.x0 * QT, y: (e.clientY - r.top) * (H / r.height) + lim.y0 * QT };
  };
  // ponto do mundo → ponto do palco (CSS), pro canvas de efeitos
  const naTela = (p) => ({ x: area.offsetLeft + (p.x - lim.x0 * QT) * k - palco.scrollLeft, y: area.offsetTop + (p.y - lim.y0 * QT) * k - palco.scrollTop });
  // o meio do que está na tela, em pontos do mundo (onde nasce a nota, o texto, a imagem)
  const meioDaVista = () => ({
    x: (palco.scrollLeft + palco.clientWidth / 2 - area.offsetLeft) / k + lim.x0 * QT,
    y: (palco.scrollTop + palco.clientHeight / 2 - area.offsetTop) / k + lim.y0 * QT,
  });

  // ---------- salvar ----------
  const scheduleBoardSave = () => { clearTimeout(saveT); saveT = setTimeout(saveBoard, 600); };
  function itensAgora() {
    return [...mundo.querySelectorAll('.bimg')].map((w) => {
      const base = { id: w.dataset.id, x: parseFloat(w.style.left), y: parseFloat(w.style.top), w: parseFloat(w.style.width) };
      if (w.classList.contains('bping')) return { t: 'ping', n: w.dataset.n, ...base };
      if (w.classList.contains('btxt')) {
        const o = { t: 'txt', text: w.querySelector('.bedit').innerText, color: w.querySelector('.bedit').style.color || '', ...base };
        if (w.classList.contains('nota')) o.nota = true;
        return o;
      }
      return { t: 'img', src: w.querySelector('img').src, ...base };
    });
  }
  function snapshot() {
    if (!rendered) return; // nunca exibido: o que está salvo ainda é a verdade
    const items = itensAgora(), ids = new Set(items.map((i) => i.id));
    // a seleção do laço entra no que é salvo, sem soltar ela da tela
    const tirar = sel && sel.c ? colarPorUmInstante() : null;
    for (const kk of sujos) {
      const t = tiles.get(kk);
      if (t && temTinta(t)) dado.tiles[kk] = t.c.toDataURL('image/webp', 0.92);
      else delete dado.tiles[kk];
    }
    if (tirar) tirar(); else sujos.clear();
    dado.items = items;
    dado.links = dado.links.filter((l) => ids.has(l.a) && ids.has(l.b));
    dado.lim = { ...lim };
  }
  function persist() {
    if (window.__gravandoBackup) return; // um arquivo acabou de ser carregado: a página vai recarregar com ele
    try {
      localStorage.setItem(BOARD_KEY, JSON.stringify(antigas && !rendered ? { cur: 0, pages: antigas } : dado));
      scheduleSave(); // atualiza o status "salvo às…"
      avisoCheio('o quadro', null);
    } catch (e) { status.textContent = 'Quadro grande demais pro armazenamento do navegador'; avisoCheio('o quadro', e, persist); }
  }
  function saveBoard() { snapshot(); persist(); }

  // ---------- desfazer / refazer: só os pedaços que mudaram, as coisas e os links ----------
  function guardar() {
    if (!rendered) return;
    const op = desfazer[desfazer.length - 1];
    if (op) op.aberta = false;
    desfazer.push({ aberta: true, tiles: new Map(), items: itensAgora(), links: JSON.parse(JSON.stringify(dado.links)) });
    if (desfazer.length > 20) desfazer.shift();
    refazer.length = 0;
    botoesHistoria();
  }
  // volta pro estado da op e devolve a op do estado de agora (pra ir e voltar)
  function aplicar(op) {
    op.aberta = false;
    const volta = { aberta: false, tiles: new Map(), items: itensAgora(), links: JSON.parse(JSON.stringify(dado.links)) };
    for (const [kk, c] of op.tiles) {
      volta.tiles.set(kk, copia(kk));
      const [cx, cy] = kk.split(',').map(Number);
      const t = c ? tile(cx, cy, true) : tiles.get(kk);
      if (t) { t.x.clearRect(0, 0, QT, QT); if (c) t.x.drawImage(c, 0, 0); }
      sujos.add(kk);
    }
    mundo.querySelectorAll('.bimg').forEach((w) => w.remove());
    dado.links = op.links;
    for (const it of op.items) addItem(it);
    desenharLinks();
    scheduleBoardSave();
    return volta;
  }
  function botoesHistoria() { $('#bt-undo').disabled = !desfazer.length; $('#bt-redo').disabled = !refazer.length; }
  $('#bt-undo').addEventListener('click', () => {
    soltarSelecao(true);
    const op = desfazer.pop();
    if (!op) return;
    refazer.push(aplicar(op)); botoesHistoria();
  });
  $('#bt-redo').addEventListener('click', () => {
    soltarSelecao(true);
    const op = refazer.pop();
    if (!op) return;
    desfazer.push(aplicar(op)); botoesHistoria();
  });
  // atalhos (só com o quadro na tela e fora de campo de texto, que tem o próprio desfazer)
  document.addEventListener('keydown', (e) => {
    if (!emUso || !document.body.classList.contains('on-board') || e.defaultPrevented) return;
    const alvo = e.target;
    if (alvo && (alvo.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(alvo.tagName))) return;
    const ctrl = e.ctrlKey || e.metaKey, tecla = e.key.toLowerCase();
    if (ctrl && tecla === 'z' && !e.shiftKey) { e.preventDefault(); $('#bt-undo').click(); }
    else if (ctrl && (tecla === 'y' || (tecla === 'z' && e.shiftKey))) { e.preventDefault(); $('#bt-redo').click(); }
    else if (sel && (e.key === 'Delete' || e.key === 'Backspace')) { e.preventDefault(); apagarSelecao(); }
  });

  // ---------- montar na primeira exibição ----------
  const carregar = (src) => new Promise((ok) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src; });
  async function montar() {
    layout();
    board.dataset.fundo = dado.fundo || 'grade';
    $('#qd-fundo').value = board.dataset.fundo;
    for (const it of dado.items) addItem(it);
    await Promise.all(Object.entries(dado.tiles).map(async ([kk, src]) => {
      const im = await carregar(src);
      if (!im) return;
      const [cx, cy] = kk.split(',').map(Number);
      tile(cx, cy, true).x.drawImage(im, 0, 0);
    }));
    sujos.clear();
    if (antigas) await migrar();
    desenharLinks();
  }
  // as páginas de antes: lado a lado, cada uma em 2 × 1 pedaços, com o título num texto em cima
  async function migrar() {
    const pags = antigas;
    antigas = null;
    dado.fundo = pags[0].fundo || 'branco';
    board.dataset.fundo = dado.fundo; $('#qd-fundo').value = dado.fundo;
    for (let i = 0; i < pags.length; i++) {
      const pg = pags[i], ox = i * 2 * QT;
      garantir(2 * i + 1, 0);
      if (pg.draw) {
        const im = await carregar(pg.draw);
        if (im) {
          const c = document.createElement('canvas'); c.width = 1860; c.height = 840;
          const x = c.getContext('2d'); x.drawImage(im, 0, 0, 1860, 840);
          if (/^data:image\/jpe?g/.test(pg.draw)) semBranco(x);
          cadaTile(ox, 0, ox + 1859, 839, true, (t) => t.drawImage(c, ox, 0));
        }
      }
      for (const it of (pg.items || [])) addItem({ ...it, id: it.id || novoId(), x: (+it.x || 0) + ox, y: +it.y || 0 });
      if (pg.title) addItem({ t: 'txt', id: novoId(), text: pg.title, x: ox + 10, y: -110, w: 900 });
      dado.links.push(...(pg.links || []));
    }
    saveBoard();
  }
  // desenho antigo (JPEG sobre branco): o branco vira transparente
  function semBranco(x) {
    const d = x.getImageData(0, 0, 1860, 840), p = d.data;
    for (let i = 0; i < p.length; i += 4) {
      const m = Math.min(p[i], p[i + 1], p[i + 2]);
      if (m > 200) p[i + 3] = Math.round(255 * Math.max(0, (245 - m) / 45));
    }
    x.putImageData(d, 0, 0);
  }
  function addItem(it) {
    if (!it.id) it.id = novoId();
    if (it.t === 'txt') addText(it);
    else if (it.t === 'ping') addPing(it);
    else addImage(it.src, it);
  }

  // ---------- fundo, zoom, tela cheia ----------
  $('#qd-fundo').replaceChildren(...QD_FUNDOS.map(([v, n]) => { const o = el('option', '', n); o.value = v; return o; }));
  $('#qd-fundo').value = dado.fundo || 'grade';
  board.dataset.fundo = dado.fundo || 'grade';
  $('#qd-fundo').addEventListener('change', (e) => { dado.fundo = e.target.value; board.dataset.fundo = e.target.value; persist(); });
  // o que tem no quadro (pedaços desenhados e coisas), em pontos do mundo; nada: a área do começo
  function conteudo() {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const junta = (a, b, c, d) => { x0 = Math.min(x0, a); y0 = Math.min(y0, b); x1 = Math.max(x1, c); y1 = Math.max(y1, d); };
    for (const [kk] of tiles) if (dado.tiles[kk] || sujos.has(kk)) { const [cx, cy] = kk.split(',').map(Number); junta(cx * QT, cy * QT, (cx + 1) * QT, (cy + 1) * QT); }
    for (const w of mundo.querySelectorAll('.bimg')) { const x = parseFloat(w.style.left), y = parseFloat(w.style.top); junta(x, y, x + w.offsetWidth, y + w.offsetHeight); }
    return x0 === Infinity ? null : { x0, y0, x1, y1 };
  }
  function zoom(novo, cx, cy) {
    const antes = k;
    k = Math.max(0.08, Math.min(3, novo));
    // o ponto (cx, cy) do palco fica no lugar
    const px = cx == null ? palco.clientWidth / 2 : cx, py = cy == null ? palco.clientHeight / 2 : cy;
    const lx = (palco.scrollLeft + px - area.offsetLeft) / antes, ly = (palco.scrollTop + py - area.offsetTop) / antes;
    layout();
    palco.scrollLeft = lx * k - px + area.offsetLeft;
    palco.scrollTop = ly * k - py + area.offsetTop;
    crescer();
    $('#qd-encaixar').textContent = `${Math.round(k * 100)}%`;
    $('#qd-encaixar').setAttribute('aria-label', `Mostrar tudo o que tem no quadro (zoom ${Math.round(k * 100)}%)`);
    fxPedir();
  }
  // olha pra um ponto do mundo (no meio da tela)
  function olhar(x, y) {
    palco.scrollLeft = area.offsetLeft + (x - lim.x0 * QT) * k - palco.clientWidth / 2;
    palco.scrollTop = area.offsetTop + (y - lim.y0 * QT) * k - palco.clientHeight / 2;
    crescer();
  }
  // mostrar tudo o que tem no quadro; vazio: a área do começo (no celular em pé, ela enche a altura)
  function encaixar() {
    if (!palco.clientWidth) return;
    const c = conteudo();
    if (!c) {
      const emPe = document.body.classList.contains('mob') || palco.clientHeight > palco.clientWidth;
      zoom(emPe ? palco.clientHeight / QT : Math.min(palco.clientWidth / (2 * QT), palco.clientHeight / QT));
      if (emPe) { palco.scrollLeft = area.offsetLeft - lim.x0 * QT * k; palco.scrollTop = area.offsetTop - lim.y0 * QT * k; crescer(); } else olhar(QT, QT / 2);
      return;
    }
    zoom(Math.min(palco.clientWidth / (c.x1 - c.x0), palco.clientHeight / (c.y1 - c.y0)) * 0.92);
    olhar((c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2);
  }
  if (window.ResizeObserver) new ResizeObserver(() => { tamanhoFx(); crescer(); fxPedir(); }).observe(palco);
  $('#qd-mais').addEventListener('click', () => zoom(k * 1.25));
  $('#qd-menos').addEventListener('click', () => zoom(k / 1.25));
  $('#qd-encaixar').addEventListener('click', encaixar);
  palco.addEventListener('wheel', (e) => {
    if (!e.ctrlKey) return;
    e.preventDefault();
    const r = palco.getBoundingClientRect(), s = escalaPalco();
    zoom(k * (e.deltaY < 0 ? 1.12 : 1 / 1.12), (e.clientX - r.left) / s, (e.clientY - r.top) / s);
  }, { passive: false });
  function cheia(on) {
    document.body.classList.toggle('qd-cheio', on);
    $('#qd-cheia').setAttribute('aria-pressed', String(on));
    requestAnimationFrame(() => { tamanhoFx(); crescer(); fxPedir(); });
  }
  $('#qd-cheia').addEventListener('click', () => cheia(!document.body.classList.contains('qd-cheio')));
  aoEsc(45, () => {
    if (sel) { soltarSelecao(); return true; }
    if (document.body.classList.contains('qd-cheio')) { cheia(false); return true; }
    return false;
  });
  // a moldura de HUD (a mesma da criação): a de trás pinta o painel, a da frente as linhas por cima
  setTimeout(() => {
    if (!window.__criacaoHud) return;
    window.__criacaoHud.moldura(tela).svg.classList.add('qd-hud-fundo');
    window.__criacaoHud.moldura(tela);
  }, 0);

  // ---------- em repouso: quem chega rolando as páginas passa direto ----------
  // O quadro é infinito e desenha com o dedo: sem isto, a rolagem da ficha ficaria presa nele e riscaria a tela. Chegando
  // pela rolagem, uma capa transparente deixa a página rolar; tocar nela (ou numa ferramenta), ou abrir pelo menu, põe o
  // quadro em uso. Saindo da página ele volta ao repouso.
  const capa = el('button', 'qd-capa');
  capa.type = 'button';
  capa.append(el('span', '', `${matchMedia('(pointer: coarse)').matches ? 'Toque' : 'Clique'} pra usar o quadro`));
  tela.append(capa);
  function usar(on) { emUso = on; capa.hidden = on; }
  capa.addEventListener('wheel', (e) => { if (e.ctrlKey) { e.preventDefault(); usar(true); } }, { passive: false }); // zoom: quer usar
  tela.closest('.sheet').addEventListener('click', () => usar(true));
  addEventListener('sk:pagina', (e) => { if (e.detail.pagina !== PAGINA_QUADRO) usar(false); else if (!e.detail.rolando) usar(true); });
  // nas páginas separadas não tem por onde passar rolando: no Quadro, ele está em uso
  addEventListener('sk:modo-paginas', (e) => { if (!e.detail.rolar && document.body.classList.contains('on-board')) { usar(true); window.__boardShow(); } });
  usar(document.body.classList.contains('on-board'));

  // ---------- ferramentas ----------
  function setTool(t) {
    if (t !== 'laco') soltarSelecao();
    tool = t; linkDe = null; marcarLink();
    board.dataset.tool = t;
    $$('#qd-dock .qd-t').forEach((b) => { const on = b.dataset.tool === t; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
  }
  $$('#qd-dock .qd-t').forEach((b) => b.addEventListener('click', () => setTool(b.dataset.tool)));
  $('#qd-maisbt').addEventListener('click', () => {
    const d = $('#qd-dock'), on = !d.classList.contains('aberto');
    d.classList.toggle('aberto', on);
    $('#qd-maisbt').setAttribute('aria-expanded', String(on));
  });
  $('#qd-cores').replaceChildren(...QD_CORES.map(([v, n]) => {
    const b = el('button', `qd-cor${v === corEsc ? ' on' : ''}`);
    b.type = 'button'; b.title = n; b.setAttribute('aria-label', n); b.dataset.cor = v;
    b.style.setProperty('--c', v === 'ficha' ? 'var(--red)' : v);
    b.addEventListener('click', () => escolherCor(v));
    return b;
  }), (() => {
    const l = el('label', 'qd-cor qd-outra'); l.title = 'Outra cor';
    const i = el('input'); i.type = 'color'; i.value = '#ff3b4e'; i.setAttribute('aria-label', 'Outra cor');
    i.addEventListener('input', () => { l.style.setProperty('--c', i.value); escolherCor(i.value); });
    l.append(i);
    return l;
  })());
  function escolherCor(v) {
    corEsc = v;
    $$('#qd-cores .qd-cor').forEach((b) => b.classList.toggle('on', b.dataset.cor === v || (b.classList.contains('qd-outra') && !QD_CORES.some(([c]) => c === v))));
    if (sel && sel.c) pintarSelecao();
    else if (tool !== 'caneta') setTool('caneta');
  }
  $('#bt-traco').addEventListener('click', () => {
    const i = (QD_TRACOS.findIndex((t) => t[0] === espessura) + 1) % QD_TRACOS.length;
    espessura = QD_TRACOS[i][0];
    $('#bt-traco').textContent = `Traço: ${QD_TRACOS[i][1]}`;
  });
  $('#bt-clear').addEventListener('click', async () => {
    if (!(await confirmar('Limpar o quadro inteiro (desenhos, notas, pings, textos e imagens)?'))) return;
    soltarSelecao(true, true);
    guardar();
    for (const [kk, t] of tiles) { const [cx, cy] = kk.split(',').map(Number); tocar(cx, cy); t.x.clearRect(0, 0, QT, QT); }
    mundo.querySelectorAll('.bimg').forEach((w) => w.remove());
    dado.links = [];
    desenharLinks();
    saveBoard();
  });
  // nota e texto nascem no meio do que está na tela
  $('#bt-nota').addEventListener('click', () => { guardar(); const m = meioDaVista(); addText({ nova: true, x: m.x - 150, y: m.y - 60 }, { nota: true }); scheduleBoardSave(); });
  $('#bt-text').addEventListener('click', () => { guardar(); const m = meioDaVista(); addText({ nova: true, x: m.x - 230, y: m.y - 30 }); scheduleBoardSave(); });

  // ---------- desenhar ----------
  function tracar(a, b) {
    const borracha = tool === 'borracha', largura = borracha ? Math.max(30, espessura * 3) : espessura, r = largura / 2 + 2;
    cadaTile(Math.min(a.x, b.x) - r, Math.min(a.y, b.y) - r, Math.max(a.x, b.x) + r, Math.max(a.y, b.y) + r, !borracha, (c) => {
      c.lineCap = 'round'; c.lineJoin = 'round'; c.lineWidth = largura;
      c.globalCompositeOperation = borracha ? 'destination-out' : 'source-over';
      c.strokeStyle = borracha ? '#000' : cor();
      c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
    });
  }

  // ---------- efeitos (laser, laço): o canvas cobre só a tela ----------
  const lasers = [];
  let laco = null, fxRaf = 0;
  function tamanhoFx() {
    const d = devicePixelRatio || 1;
    Object.assign(fx.style, { left: `${palco.offsetLeft}px`, top: `${palco.offsetTop}px`, width: `${palco.clientWidth}px`, height: `${palco.clientHeight}px` });
    fx.width = Math.max(1, Math.round(palco.clientWidth * d)); fx.height = Math.max(1, Math.round(palco.clientHeight * d));
  }
  function fxPedir() { if (!fxRaf) fxRaf = requestAnimationFrame(fxQuadro); }
  function linhaFx(pts, fechar) {
    pts.forEach((q, i) => { const s = naTela(q); if (i) fxc.lineTo(s.x, s.y); else fxc.moveTo(s.x, s.y); });
    if (fechar) fxc.closePath();
  }
  function fxQuadro() {
    fxRaf = 0;
    const agora = performance.now(), d = devicePixelRatio || 1;
    fxc.setTransform(d, 0, 0, d, 0, 0);
    fxc.clearRect(0, 0, fx.width, fx.height);
    for (let i = lasers.length - 1; i >= 0; i--) {
      const l = lasers[i], a = l.fim ? 1 - (agora - l.fim) / 1500 : 1;
      if (a <= 0) { lasers.splice(i, 1); continue; }
      if (l.p.length < 2) continue;
      fxc.save();
      fxc.globalAlpha = a; fxc.lineCap = 'round'; fxc.lineJoin = 'round';
      fxc.shadowColor = '#7cff6b'; fxc.shadowBlur = 16; fxc.strokeStyle = '#7cff6b'; fxc.lineWidth = Math.max(3, 8 * k);
      fxc.beginPath(); linhaFx(l.p); fxc.stroke();
      fxc.shadowBlur = 0; fxc.strokeStyle = '#fff'; fxc.lineWidth = Math.max(1.2, 2.5 * k); fxc.stroke();
      fxc.restore();
    }
    if (laco && laco.length > 1) {
      fxc.save();
      fxc.setLineDash([10, 8]); fxc.lineDashOffset = -agora / 25;
      fxc.strokeStyle = '#4de1ff'; fxc.lineWidth = 2.5; fxc.fillStyle = 'rgba(77,225,255,.08)';
      fxc.beginPath(); linhaFx(laco, true); fxc.fill(); fxc.stroke();
      fxc.restore();
    }
    if (lasers.length || laco) fxPedir();
  }

  // ---------- laço: o desenho de dentro vira um pedaço solto; as coisas de dentro vão junto ----------
  let sel = null; // { el, c (canvas do pedaço ou null), x, y (onde o pedaço está no mundo), coisas, bx, by }
  const dentroDe = (p, poly) => {
    let d = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i], b = poly[j];
      if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) d = !d;
    }
    return d;
  };
  const centro = (w) => ({ x: parseFloat(w.style.left) + w.offsetWidth / 2, y: parseFloat(w.style.top) + w.offsetHeight / 2 });
  const caminho = (c, poly, dx = 0, dy = 0) => { c.beginPath(); poly.forEach((p, i) => (i ? c.lineTo(p.x - dx, p.y - dy) : c.moveTo(p.x - dx, p.y - dy))); c.closePath(); };
  function fecharLaco(poly) {
    const xs = poly.map((p) => p.x), ys = poly.map((p) => p.y);
    const x0 = Math.floor(Math.min(...xs)), y0 = Math.floor(Math.min(...ys)), x1 = Math.ceil(Math.max(...xs)), y1 = Math.ceil(Math.max(...ys));
    const coisas = [...mundo.querySelectorAll('.bimg')].filter((w) => dentroDe(centro(w), poly));
    if ((x1 - x0 < 4 || y1 - y0 < 4) && !coisas.length) return;
    guardar();
    // copia o desenho de dentro do contorno (de todos os pedaços que ele toca) e apaga do quadro
    let c = null;
    if (x1 - x0 >= 4 && y1 - y0 >= 4 && (x1 - x0) * (y1 - y0) < 6e7) {
      c = document.createElement('canvas'); c.width = x1 - x0; c.height = y1 - y0;
      const x = c.getContext('2d');
      x.save(); caminho(x, poly, x0, y0); x.clip();
      for (let cy = Math.floor(y0 / QT); cy <= Math.floor(y1 / QT); cy++) for (let cx = Math.floor(x0 / QT); cx <= Math.floor(x1 / QT); cx++) {
        const t = tiles.get(chave(cx, cy));
        if (t) x.drawImage(t.c, cx * QT - x0, cy * QT - y0);
      }
      x.restore();
      const px = x.getImageData(0, 0, c.width, c.height).data;
      let tem = false;
      for (let i = 3; i < px.length; i += 16) if (px[i] > 8) { tem = true; break; }
      if (tem) cadaTile(x0, y0, x1, y1, false, (t) => { t.globalCompositeOperation = 'destination-out'; caminho(t, poly); t.fill(); });
      else c = null;
    }
    if (!c && !coisas.length) { desfazer.pop(); botoesHistoria(); return; }
    // a caixa da seleção abraça o pedaço e as coisas
    let bx0 = c ? x0 : 1e9, by0 = c ? y0 : 1e9, bx1 = c ? x1 : -1e9, by1 = c ? y1 : -1e9;
    for (const w of coisas) {
      const l = parseFloat(w.style.left), t = parseFloat(w.style.top);
      bx0 = Math.min(bx0, l); by0 = Math.min(by0, t); bx1 = Math.max(bx1, l + w.offsetWidth); by1 = Math.max(by1, t + w.offsetHeight);
      w.classList.add('qd-marcado');
    }
    const caixa = el('div', 'qd-sel');
    Object.assign(caixa.style, { left: `${bx0 - 8}px`, top: `${by0 - 8}px`, width: `${bx1 - bx0 + 16}px`, height: `${by1 - by0 + 16}px` });
    if (c) { c.className = 'qd-sel-px'; Object.assign(c.style, { left: `${x0 - bx0 + 8}px`, top: `${y0 - by0 + 8}px` }); caixa.append(c); }
    const n = (c ? 1 : 0) + coisas.length;
    const acoes = el('div', 'qd-sel-acoes');
    acoes.append(el('span', 'qd-sel-n', `SELEÇÃO · ${n} ${n === 1 ? 'ITEM' : 'ITENS'}`));
    [['Apagar', apagarSelecao], ['Duplicar', duplicarSelecao], ['Cor', pintarSelecao], ['OK', () => soltarSelecao()]].forEach(([t, f]) => {
      const b = el('button', 'qd-bt qd-mini', t); b.type = 'button';
      b.addEventListener('pointerdown', (e) => e.stopPropagation());
      b.addEventListener('click', (e) => { e.stopPropagation(); f(); });
      acoes.append(b);
    });
    caixa.append(acoes);
    mundo.append(caixa);
    sel = { el: caixa, c, x: x0, y: y0, coisas, bx: bx0 - 8, by: by0 - 8 };
    caixa.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      e.preventDefault(); e.stopPropagation();
      const s = escala(), sx = e.clientX, sy = e.clientY, ox = sel.bx, oy = sel.by, oc = { x: sel.x, y: sel.y };
      const orig = sel.coisas.map((w) => [w, parseFloat(w.style.left), parseFloat(w.style.top)]);
      caixa.setPointerCapture(e.pointerId);
      const mv = (ev) => {
        const dx = (ev.clientX - sx) / s, dy = (ev.clientY - sy) / s;
        sel.bx = ox + dx; sel.by = oy + dy; sel.x = oc.x + dx; sel.y = oc.y + dy;
        caixa.style.left = `${sel.bx}px`; caixa.style.top = `${sel.by}px`;
        for (const [w, l, t] of orig) { w.style.left = `${l + dx}px`; w.style.top = `${t + dy}px`; }
        desenharLinks();
      };
      const up = () => { caixa.removeEventListener('pointermove', mv); caixa.removeEventListener('pointerup', up); caixa.removeEventListener('pointercancel', up); scheduleBoardSave(); };
      caixa.addEventListener('pointermove', mv); caixa.addEventListener('pointerup', up); caixa.addEventListener('pointercancel', up);
    });
  }
  const colar = (c, x, y) => cadaTile(x, y, x + c.width - 1, y + c.height - 1, true, (t) => { t.globalCompositeOperation = 'source-over'; t.drawImage(c, x, y); });
  // pra salvar com a seleção no lugar sem soltar ela: cola, e devolve o que desfaz a colagem
  function colarPorUmInstante() {
    const x = Math.round(sel.x), y = Math.round(sel.y), antes = new Map();
    for (let cy = Math.floor(y / QT); cy <= Math.floor((y + sel.c.height - 1) / QT); cy++) for (let cx = Math.floor(x / QT); cx <= Math.floor((x + sel.c.width - 1) / QT); cx++) {
      const kk = chave(cx, cy); antes.set(kk, copia(kk)); sujos.add(kk);
    }
    for (const [kk] of antes) { const [cx, cy] = kk.split(',').map(Number); tile(cx, cy, true).x.drawImage(sel.c, x - cx * QT, y - cy * QT); }
    return () => {
      for (const [kk, c] of antes) { const t = tiles.get(kk); if (!t) continue; t.x.clearRect(0, 0, QT, QT); if (c) t.x.drawImage(c, 0, 0); }
      sujos.clear(); for (const [kk] of antes) sujos.add(kk);
    };
  }
  // solta o pedaço de volta no desenho (descartar: some com ele)
  function soltarSelecao(semSalvar, descartar) {
    if (!sel) return;
    if (sel.c && !descartar) colar(sel.c, Math.round(sel.x), Math.round(sel.y));
    sel.coisas.forEach((w) => w.classList.remove('qd-marcado'));
    sel.el.remove();
    sel = null;
    if (!semSalvar) scheduleBoardSave();
  }
  function apagarSelecao() {
    if (!sel) return;
    sel.coisas.forEach((w) => w.remove());
    soltarSelecao(false, true);
    desenharLinks();
  }
  function duplicarSelecao() {
    if (!sel) return;
    if (sel.c) colar(sel.c, Math.round(sel.x), Math.round(sel.y));
    const mapa = {}, agora = itensAgora();
    sel.coisas = sel.coisas.map((w) => {
      const it = agora.find((i) => i.id === w.dataset.id);
      w.classList.remove('qd-marcado');
      const novo = { ...it, id: novoId() };
      mapa[it.id] = novo.id;
      addItem(novo);
      const n = mundo.querySelector(`.bimg[data-id="${novo.id}"]`);
      n.classList.add('qd-marcado');
      return n;
    });
    dado.links.filter((l) => mapa[l.a] && mapa[l.b]).forEach((l) => dado.links.push({ a: mapa[l.a], b: mapa[l.b] }));
    const d = 30; // a cópia fica selecionada, um pouco pro lado
    sel.x += d; sel.y += d; sel.bx += d; sel.by += d;
    sel.el.style.left = `${sel.bx}px`; sel.el.style.top = `${sel.by}px`;
    sel.coisas.forEach((w) => { w.style.left = `${parseFloat(w.style.left) + d}px`; w.style.top = `${parseFloat(w.style.top) + d}px`; });
    desenharLinks();
    scheduleBoardSave();
  }
  function pintarSelecao() {
    if (!sel || !sel.c) return;
    const x = sel.c.getContext('2d');
    x.save(); x.globalCompositeOperation = 'source-atop'; x.fillStyle = cor(); x.fillRect(0, 0, sel.c.width, sel.c.height); x.restore();
    scheduleBoardSave();
  }

  // ---------- link: uma linha de dados entre duas coisas ----------
  let linkDe = null;
  function marcarLink() { mundo.querySelectorAll('.qd-de').forEach((w) => w.classList.remove('qd-de')); if (linkDe) linkDe.classList.add('qd-de'); }
  board.addEventListener('pointerdown', (e) => {
    if (tool !== 'link') return;
    const w = e.target.closest('.bimg');
    e.preventDefault(); e.stopPropagation();
    if (!w || e.target.closest('.bdel')) { linkDe = null; marcarLink(); return; }
    if (!linkDe || linkDe === w) { linkDe = linkDe === w ? null : w; marcarLink(); return; }
    const a = linkDe.dataset.id, b = w.dataset.id;
    if (!dado.links.some((l) => (l.a === a && l.b === b) || (l.a === b && l.b === a))) { guardar(); dado.links.push({ a, b }); scheduleBoardSave(); }
    linkDe = null; marcarLink(); desenharLinks();
  }, true);
  let linksRaf = 0;
  function desenharLinks() {
    if (linksRaf) return;
    linksRaf = requestAnimationFrame(() => {
      linksRaf = 0;
      const partes = [];
      dado.links.forEach((l, i) => {
        const a = mundo.querySelector(`.bimg[data-id="${l.a}"]`), b = mundo.querySelector(`.bimg[data-id="${l.b}"]`);
        if (!a || !b) return;
        const p = centro(a), q = centro(b), mx = (p.x + q.x) / 2 + (q.y - p.y) * 0.15, my = (p.y + q.y) / 2 - (q.x - p.x) * 0.15;
        const d = `M${p.x.toFixed(1)} ${p.y.toFixed(1)} Q${mx.toFixed(1)} ${my.toFixed(1)} ${q.x.toFixed(1)} ${q.y.toFixed(1)}`;
        partes.push(`<path class="qd-lk" d="${d}"/><circle class="qd-lk-luz" r="6"><animateMotion dur="${(2 + (i % 3) * 0.4).toFixed(1)}s" repeatCount="indefinite" path="${d}"/></circle>`);
      });
      svgLinks.innerHTML = partes.join('');
    });
  }

  // ---------- andar pela tela: a Mão, dois dedos (também dão zoom) ----------
  function rolar(dx, dy) { palco.scrollLeft += dx; palco.scrollTop += dy; crescer(); }
  const dedos = new Map();
  let gesto = null;
  palco.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (dedos.size === 2) {
      // o segundo dedo cancela o traço que o primeiro começou
      laco = null; fxPedir();
      if (drawing && tool !== 'laser') { drawing = false; $('#bt-undo').click(); refazer.length = 0; botoesHistoria(); }
      drawing = false;
      const [a, b] = [...dedos.values()];
      gesto = { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
    }
  }, true);
  window.addEventListener('pointermove', (e) => {
    if (!dedos.has(e.pointerId)) return;
    dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!gesto || dedos.size < 2) return;
    const [a, b] = [...dedos.values()], r = palco.getBoundingClientRect(), s = escalaPalco();
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, d = Math.hypot(a.x - b.x, a.y - b.y);
    rolar(-(mx - gesto.mx) / s, -(my - gesto.my) / s);
    if (gesto.d > 0 && Math.abs(d / gesto.d - 1) > 0.01) zoom(k * (d / gesto.d), (mx - r.left) / s, (my - r.top) / s);
    gesto.d = d; gesto.mx = mx; gesto.my = my;
  });
  const tiraDedo = (e) => { dedos.delete(e.pointerId); if (dedos.size < 2) gesto = null; };
  window.addEventListener('pointerup', tiraDedo);
  window.addEventListener('pointercancel', tiraDedo);

  // ---------- no quadro: cada ferramenta ----------
  const noFundo = (e) => !e.target.closest('.bimg, .qd-sel');
  board.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (gesto || tool === 'link' || !noFundo(e)) return;
    const p = noMundo(e);
    if (tool === 'mao') {
      let sx = e.clientX, sy = e.clientY;
      const s = escalaPalco();
      board.setPointerCapture(e.pointerId);
      const mv = (ev) => { rolar(-(ev.clientX - sx) / s, -(ev.clientY - sy) / s); sx = ev.clientX; sy = ev.clientY; };
      const up = () => { board.removeEventListener('pointermove', mv); board.removeEventListener('pointerup', up); board.removeEventListener('pointercancel', up); };
      board.addEventListener('pointermove', mv); board.addEventListener('pointerup', up); board.addEventListener('pointercancel', up);
      return;
    }
    if (sel) soltarSelecao();
    if (tool === 'ping') { guardar(); addPing({ x: p.x - 20, y: p.y - 20 }); scheduleBoardSave(); return; }
    board.setPointerCapture(e.pointerId);
    if (tool === 'laco') { laco = [p]; fxPedir(); return; }
    if (tool === 'laser') { lasers.push({ p: [p], fim: 0 }); drawing = true; fxPedir(); return; }
    guardar();
    drawing = true; last = p;
    tracar(p, { x: p.x + 0.01, y: p.y + 0.01 }); // ponto único
  });
  board.addEventListener('pointermove', (e) => {
    const p = noMundo(e);
    if (e.pointerType === 'mouse') { mira.hidden = false; mira.style.left = `${p.x}px`; mira.style.top = `${p.y}px`; mira.textContent = `X${Math.round(p.x)} Y${Math.round(p.y)}`; }
    if (laco) { laco.push(p); fxPedir(); return; }
    if (!drawing) return;
    if (tool === 'laser') { lasers[lasers.length - 1].p.push(p); fxPedir(); return; }
    tracar(last, p);
    last = p;
  });
  board.addEventListener('pointerleave', () => { mira.hidden = true; });
  const endStroke = () => {
    if (laco) { const poly = laco; laco = null; fxPedir(); if (poly.length > 2) fecharLaco(poly); return; }
    if (!drawing) return;
    drawing = false;
    if (tool === 'laser') { lasers[lasers.length - 1].fim = performance.now(); fxPedir(); return; }
    scheduleBoardSave();
  };
  board.addEventListener('pointerup', endStroke);
  board.addEventListener('pointercancel', endStroke);

  // ---------- imagens, textos, notas e pings soltos ----------
  $('#bt-img').addEventListener('click', () => $('#board-file').click());
  $('#board-file').addEventListener('change', (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    const rd = new FileReader();
    rd.onload = () => {
      const im = new Image();
      im.onload = () => {
        const max = 700; const kk = Math.min(1, max / Math.max(im.width, im.height));
        let src = rd.result;
        if (kk < 1) {
          const c2 = document.createElement('canvas');
          c2.width = Math.round(im.width * kk); c2.height = Math.round(im.height * kk);
          c2.getContext('2d').drawImage(im, 0, 0, c2.width, c2.height);
          src = c2.toDataURL('image/jpeg', 0.82);
        }
        guardar();
        const m = meioDaVista();
        addImage(src, { x: m.x - 260, y: m.y - 200 });
        scheduleBoardSave();
      };
      im.src = rd.result;
    };
    rd.readAsDataURL(f);
  });

  function base(w, pos, larg) {
    w.dataset.id = (pos && pos.id) || novoId();
    const x = pos && pos.x != null ? +pos.x : 100, y = pos && pos.y != null ? +pos.y : 100;
    w.style.left = `${x}px`; w.style.top = `${y}px`;
    if (larg) w.style.width = `${pos && pos.w ? pos.w : larg}px`;
    mundo.append(w);
    garantir(Math.floor(x / QT), Math.floor(y / QT)); // a coisa nasce dentro do quadro gerado
  }
  function apagar(w) { w.remove(); desenharLinks(); scheduleBoardSave(); }
  function addImage(src, pos) {
    const w = el('div', 'bimg');
    const im = el('img'); im.src = src; im.alt = 'Imagem do quadro'; im.draggable = false;
    const del = el('button', 'bdel', '<i class="ic ic-remover" aria-hidden="true"></i>'); del.type = 'button'; del.title = 'Remover imagem';
    const rsz = el('span', 'brsz');
    w.append(im, del, rsz);
    base(w, pos, 520);
    del.addEventListener('click', () => { guardar(); apagar(w); });
    w.addEventListener('pointerdown', (e) => { if (e.target === del || e.target === rsz) return; startDrag(e, w, w); });
    rsz.addEventListener('pointerdown', (e) => e.stopImmediatePropagation(), true);
    resizify(rsz, w);
    im.addEventListener('load', desenharLinks);
  }
  function addPing(pos) {
    const n = String((pos && pos.n) || '').replace(/[^\w-]/g, '').slice(0, 12) || String([...mundo.querySelectorAll('.bping')].length + 1).padStart(2, '0');
    const w = el('div', 'bimg bping', `<i class="qd-ping-alvo" aria-hidden="true"></i><b>PING ${n}</b>`);
    w.dataset.n = n;
    w.setAttribute('aria-label', `Ping ${n}`);
    const del = el('button', 'bdel', '<i class="ic ic-remover" aria-hidden="true"></i>'); del.type = 'button'; del.title = 'Remover ping';
    w.append(del);
    base(w, pos);
    del.addEventListener('click', () => { guardar(); apagar(w); });
    w.addEventListener('pointerdown', (e) => { if (e.target === del) return; startDrag(e, w, w); });
  }
  function startDrag(e, w, captureEl) {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (tool === 'link') return;
    e.preventDefault();
    w.classList.add('moving');
    w.style.zIndex = ++topZ;
    const s = escala();
    const sx = e.clientX, sy = e.clientY, ox = parseFloat(w.style.left), oy = parseFloat(w.style.top);
    captureEl.setPointerCapture(e.pointerId);
    let mexeu = false;
    const mv = (ev) => {
      if (!mexeu) { mexeu = true; guardar(); }
      const x = ox + (ev.clientX - sx) / s, y = oy + (ev.clientY - sy) / s;
      w.style.left = `${x}px`; w.style.top = `${y}px`;
      garantir(Math.floor(x / QT), Math.floor(y / QT));
      desenharLinks();
    };
    const up = () => {
      w.classList.remove('moving');
      captureEl.removeEventListener('pointermove', mv);
      captureEl.removeEventListener('pointerup', up);
      captureEl.removeEventListener('pointercancel', up);
      if (mexeu) scheduleBoardSave();
    };
    captureEl.addEventListener('pointermove', mv);
    captureEl.addEventListener('pointerup', up);
    captureEl.addEventListener('pointercancel', up);
  }
  function dragify(handle, w) { handle.addEventListener('pointerdown', (e) => startDrag(e, w, handle)); }
  function resizify(rsz, w) {
    rsz.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      w.classList.add('moving');
      const s = escala();
      const sx = e.clientX, ow = parseFloat(w.style.width);
      rsz.setPointerCapture(e.pointerId);
      const mv = (ev) => { w.style.width = `${Math.max(120, ow + (ev.clientX - sx) / s)}px`; desenharLinks(); };
      const up = () => {
        w.classList.remove('moving');
        rsz.removeEventListener('pointermove', mv);
        rsz.removeEventListener('pointerup', up);
        rsz.removeEventListener('pointercancel', up);
        scheduleBoardSave();
      };
      rsz.addEventListener('pointermove', mv);
      rsz.addEventListener('pointerup', up);
      rsz.addEventListener('pointercancel', up);
    });
  }
  // o título da nota vai até o primeiro Enter, em quantas linhas couber. É só tinta por cima (CSS.highlights): o texto, o
  // desfazer do teclado e o que é salvo não mudam. Navegador sem isso pinta a primeira linha da tela (quadro.css)
  const titulos = window.Highlight && CSS.highlights ? new Highlight() : null;
  if (titulos) CSS.highlights.set('qd-titulo', titulos);
  function tituloDaNota(edit) {
    const r = document.createRange(), nos = document.createTreeWalker(edit, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    r.setStart(edit, 0);
    let bloco = null, tem = false;
    for (let n = nos.nextNode(); n; n = nos.nextNode()) {
      if (bloco && !bloco.contains(n)) break;
      if (n.nodeType === 3) {
        const i = n.data.indexOf('\n');
        if (i >= 0) { r.setEnd(n, i); break; }
        if (n.data) { r.setEnd(n, n.data.length); tem = true; }
      } else if (n.tagName === 'BR') break;
      else if (!getComputedStyle(n).display.startsWith('inline')) { if (tem) break; bloco = n; }
    }
    return r;
  }
  let pintaTit = 0;
  function pintarTitulos() {
    if (!titulos || pintaTit) return;
    pintaTit = requestAnimationFrame(() => {
      pintaTit = 0; titulos.clear();
      mundo.querySelectorAll('.btxt.nota .bedit').forEach((e) => titulos.add(tituloDaNota(e)));
    });
  }
  // texto solto e nota (painel de holograma: título em cima, a linha de baixo em ciano)
  function addText(pos, opts) {
    const w = el('div', 'bimg btxt');
    const nova = !!(pos && pos.nova), ehNota = !!((pos && pos.nota) || (opts && opts.nota));
    if (ehNota) w.classList.add('nota');
    const grip = el('span', 'bgrip', '<i class="ic ic-arrastar" aria-hidden="true"></i>');
    const edit = el('div', 'bedit');
    edit.contentEditable = 'true';
    edit.setAttribute('aria-label', ehNota ? 'Nota do quadro' : 'Bloco de texto do quadro');
    edit.innerText = !nova ? (pos.text || '') : (ehNota ? 'PISTA\nSetor 07' : 'Escreve aqui…');
    if (!nova && pos.color && !ehNota) edit.style.color = pos.color;
    else if (nova && !ehNota) edit.style.color = cor();
    const del = el('button', 'bdel', '<i class="ic ic-remover" aria-hidden="true"></i>'); del.type = 'button'; del.title = ehNota ? 'Remover nota' : 'Remover texto';
    const rsz = el('span', 'brsz');
    w.append(grip, edit, del, rsz);
    base(w, nova ? { x: pos.x, y: pos.y } : pos, ehNota ? 300 : 460);
    del.addEventListener('click', () => { guardar(); apagar(w); });
    edit.addEventListener('input', () => { scheduleBoardSave(); desenharLinks(); if (ehNota) pintarTitulos(); });
    edit.addEventListener('keydown', (e) => { e.stopPropagation(); });
    edit.addEventListener('pointerdown', () => { w.style.zIndex = ++topZ; });
    dragify(grip, w);
    resizify(rsz, w);
    if (ehNota) pintarTitulos();
    if (nova) { // texto novo: já entra em edição (foco imediato, senão a barra de espaço re-dispara o botão)
      edit.focus({ preventScroll: true });
      document.getSelection()?.selectAllChildren(edit);
    }
  }

  // ---------- pro resto do site (impressão, backup, começar do zero) e pros testes ----------
  window.__clearBoard = () => {
    if (sel) soltarSelecao(true, true);
    dado = vazio(); antigas = null; lim = { ...dado.lim };
    localStorage.removeItem(BOARD_KEY);
    for (const [, t] of tiles) t.c.remove();
    tiles.clear(); sujos.clear();
    mundo.querySelectorAll('.bimg').forEach((w) => w.remove());
    board.dataset.fundo = 'grade'; $('#qd-fundo').value = 'grade';
    desfazer.length = 0; refazer.length = 0; botoesHistoria();
    if (rendered) { layout(); encaixar(); desenharLinks(); }
  };
  // a impressão: o quadro todo numa folha (ou as páginas de antes, se ele nunca foi aberto)
  window.__boardPages = () => {
    if (antigas && !rendered) return antigas;
    snapshot();
    return [{ mundo: true, T: QT, fundo: dado.fundo, tiles: { ...dado.tiles }, items: dado.items, links: dado.links }];
  };
  window.__boardData = () => { snapshot(); persist(); return antigas && !rendered ? { cur: 0, pages: antigas } : JSON.parse(JSON.stringify(dado)); };
  window.__quadroTeste = {
    pixel: (x, y) => { const t = tiles.get(chave(Math.floor(x / QT), Math.floor(y / QT))); return t ? [...t.x.getImageData(((x % QT) + QT) % QT, ((y % QT) + QT) % QT, 1, 1).data] : [0, 0, 0, 0]; },
    naTela: (x, y) => { const r = board.getBoundingClientRect(); return [r.left + (x - lim.x0 * QT) * (r.width / W), r.top + (y - lim.y0 * QT) * (r.height / H)]; },
    lim: () => ({ ...lim }), k: () => k, escala, pedacos: () => [...tiles.keys()], olhar,
  };

  // o quadro fica numa página oculta: monta na primeira exibição e mostra tudo o que tem
  window.__boardShow = async () => {
    const primeira = !rendered;
    if (primeira) { rendered = true; await montar(); }
    requestAnimationFrame(() => { tamanhoFx(); if (primeira) encaixar(); else crescer(); fxPedir(); });
  };
}

setupBoard();
/* ================= janelas dentro da página + modelos do dossiê ================= */
function janela(titulo, corpo) {
  const bg = el('div', 'jn-bg');
  const box = el('div', 'jn'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', titulo);
  const hd = el('div', 'jn-hd'); hd.append(el('span', '', titulo));
  const x = el('button', '', '<i class="ic ic-fechar" aria-hidden="true"></i>'); x.type = 'button'; x.setAttribute('aria-label', 'Fechar');
  hd.append(x);
  const bd = el('div', 'jn-bd'); bd.append(corpo);
  box.append(hd, bd); bg.append(box);
  const tecla = (e) => { if (e.key === 'Escape') { e.stopPropagation(); fechar(); } };
  function fechar() { soltar(); bg.remove(); document.removeEventListener('keydown', tecla, true); }
  x.addEventListener('click', fechar);
  bg.addEventListener('click', (e) => { if (e.target === bg) fechar(); });
  document.addEventListener('keydown', tecla, true);
  document.body.append(bg);
  const soltar = prenderFoco(bg, box);
  return { fechar, bd };
}
const hojeBR = () => new Date().toLocaleDateString('pt-BR');
const MODELOS = [
  { tipo: 'livre', nome: 'Página em branco', desc: 'Só o papel, sem estrutura', titulo: () => '', html: () => '' },
  { tipo: 'sessao', nome: 'Diário de sessão', desc: 'O que rolou na mesa: grana, XP e ganchos',
    titulo: () => `Sessão ${hojeBR()}`,
    campos: ['Data', 'Onde a gente parou', 'O que aconteceu', 'Eddies ganhos / gastos', 'XP ganho', 'Gente nova', 'Pontas soltas pra próxima'] },
  { tipo: 'gig', nome: 'Gig (trabalho)', desc: 'Contrato do fixer: alvo, pagamento e o que deu errado',
    titulo: () => 'Gig — ',
    campos: ['Fixer / contratante', 'Objetivo', 'Alvo', 'Local (distrito)', 'Pagamento combinado', 'Prazo', 'Plano', 'O que deu errado', 'Pago'] },
  { tipo: 'contato', nome: 'Contato (NPC)', desc: 'Quem é, onde achar e quem deve favor a quem',
    titulo: () => 'Contato — ',
    campos: ['Nome / alcunha', 'Papel', 'Onde encontrar', 'Como conheci', 'Relação (aliado, neutro, inimigo)', 'Me deve / eu devo', 'Notas'] },
  { tipo: 'lugar', nome: 'Lugar de Night City', desc: 'Distrito, quem manda e os perigos',
    titulo: () => 'Lugar — ',
    campos: ['Nome', 'Distrito / zona', 'Quem manda (gangue, corp, ninguém)', 'Perigos', 'Contatos aqui', 'Notas'] },
  { tipo: 'inimigo', nome: 'Inimigo / ameaça', desc: 'Quem quer te ver morto e por quê',
    titulo: () => 'Inimigo — ',
    campos: ['Quem é', 'Por que me odeia', 'O que pode fazer contra mim', 'Recursos (gangue, corp, grana)', 'Última vez que apareceu', 'Fraquezas'] }
];
function modeloHTML(m) {
  if (!m.campos) return '';
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const head = `<div><b><font size="5">${esc(m.nome.toUpperCase())}</font></b></div>`;
  const linhas = m.campos.map((c) => `<div><b>${esc(c)}:</b>&nbsp;${c === 'Data' ? hojeBR() : ''}</div>`).join('');
  return `${head}${linhas}<div><br></div>`;
}
function escolherModelo(titulo, cb, semBranco) {
  const lista = el('div'); lista.style.cssText = 'display:flex;flex-direction:column;gap:8px';
  let j;
  for (const m of MODELOS) {
    if (semBranco && !m.campos) continue;
    const b = el('button', 'jn-op'); b.type = 'button';
    b.append(el('b', '', m.nome), el('small', '', m.desc));
    b.addEventListener('click', () => { j.fechar(); cb(m); });
    lista.append(b);
  }
  j = janela(titulo, lista);
  lista.querySelector('button')?.focus();
}

/* ================= anotações: texto que vem de fora =================
   O texto copiado de um site (ChatGPT, Word…) traz a aparência de lá: fundo, letra, títulos, caixas de código, tabelas. Isso
   entrava no editor e não dava pra apagar nem mudar pela barra de formatação. Aqui ele vira o que o editor escreve: uma linha
   por <div>, listas, negrito, itálico, sublinhado, riscado e link.
   - notaColada(html, daqui): o que foi colado. daqui = copiado das próprias anotações: as cores da caneta continuam;
   - textoColado(txt): quando só vem texto puro (o título ## e o **negrito** do ChatGPT viram negrito);
   - notaLimpa(html): uma nota guardada. Só refaz os pedaços que têm aparência de fora; o resto volta igual, e nenhuma letra
     pode sumir (se sumisse, o pedaço fica como estava). */
const LINHA_DE_FORA = new Set(['P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'PRE', 'BLOCKQUOTE', 'HR', 'TABLE']);
const TAG_DE_FORA = new Set([...LINHA_DE_FORA, 'CODE', 'MARK', 'SMALL']);
const ATRS_DA_NOTA = new Set(['style', 'color', 'size', 'href', 'target', 'rel', 'start']);
const TAMANHO_DA_NOTA = /^((xx?-|xxx-)?(small|large)|medium|1\.3em)$/;
const estiloDaNota = (e, p) => p === 'color' || p === 'font-weight' || p === 'font-style' || p.startsWith('text-decoration')
  || (p === 'font-size' && TAMANHO_DA_NOTA.test(e.style.fontSize));
const deFora = (e) => TAG_DE_FORA.has(e.tagName) || [...e.attributes].some((a) => !ATRS_DA_NOTA.has(a.name)) || [...e.style].some((p) => !estiloDaNota(e, p));

// a cor de um pedaço com aparência de fora: cinza, preto e branco são a letra do outro site; cor de verdade é da caneta
function corDaCaneta(cor) {
  const c = (cor.match(/^rgb\((\d+), (\d+), (\d+)\)$/) || []).slice(1).map(Number);
  return c.length === 3 && (cor === 'rgb(223, 230, 238)' || Math.max(...c) - Math.min(...c) > 24);
}

// lê os nós e devolve um <div> com as linhas prontas. jeito: 'fora' (sem cor nenhuma), 'daqui' ou 'guardada'
function emLinhas(nos, jeito) {
  const saida = document.createElement('div');
  const quebra = (o) => { if (o.li) o.pula = true; else o.linha = null; };
  const linha = (o) => {
    if (!o.linha) { o.linha = document.createElement('div'); o.pai.append(o.linha); o.chave = null; }
    if (o.pula) { if (o.linha.hasChildNodes()) o.linha.append(document.createElement('br')); o.pula = false; o.chave = null; }
    return o.linha;
  };
  function escrever(txt, m, o) {
    let t = m.pre ? txt.replace(/\t/g, '    ').replace(/^ | (?= )/g, '\u00a0') : txt.replace(/[ \t\r\n]+/g, ' ');
    if (!m.pre && (!o.linha || o.pula || !o.linha.textContent)) t = t.replace(/^ /, '');
    if (!t) return;
    const pai = linha(o), chave = JSON.stringify([m.b, m.i, m.u, m.s, m.peso, m.cor, m.tam, m.fonte, m.alto, m.a]);
    if (chave === o.chave) { o.ultimo.append(t); return; }
    let no = document.createTextNode(t);
    const dentro = (tag) => { const e = document.createElement(tag); e.append(no); no = e; return e; };
    if (m.alto) dentro(m.alto);
    if (m.cor || m.tam || m.peso) { const s = dentro('span').style; if (m.cor) s.color = m.cor; if (m.tam) s.fontSize = m.tam; if (m.peso) s.fontWeight = 'bold'; }
    if (m.fonte) dentro('font').size = m.fonte;
    for (const t2 of ['s', 'u', 'i', 'b']) if (m[t2]) dentro(t2);
    if (m.a) { const a = dentro('a'); a.href = m.a; a.target = '_blank'; a.rel = 'noopener noreferrer'; }
    pai.append(no);
    o.chave = chave;
    for (o.ultimo = no; o.ultimo.lastChild && o.ultimo.lastChild.nodeType === 1;) o.ultimo = o.ultimo.lastChild;
    if (o.ultimo.nodeType === 3) o.ultimo = pai;
  }
  function marcas(e, m) {
    const n = { ...m }, t = e.tagName, st = e.style, fora = deFora(e);
    if (t === 'B' || t === 'STRONG' || t === 'TH' || /^H[1-6]$/.test(t)) n.b = true;
    if (t === 'I' || t === 'EM') n.i = true;
    if (t === 'U') n.u = true;
    if (t === 'S' || t === 'STRIKE') n.s = true;
    if (t === 'SUB' || t === 'SUP') n.alto = t;
    if (t === 'H1' || t === 'H2') n.tam = '1.3em';
    if (t === 'PRE' || /pre|break-spaces/.test(st.whiteSpace || st.getPropertyValue('white-space-collapse'))) n.pre = true;
    else if (st.whiteSpace === 'normal') n.pre = false;
    if (t === 'A' && e.getAttribute('href')) n.a = e.getAttribute('href');
    const peso = st.fontWeight;
    if (peso) { if (peso === 'bold' || +peso >= 600) n.peso = !n.b; else { n.peso = false; if (t !== 'STRONG' && !/^H/.test(t)) n.b = false; } }
    if (st.fontStyle === 'italic') n.i = true; else if (st.fontStyle === 'normal') n.i = false;
    const risco = st.textDecorationLine || '';
    if (risco.includes('underline') && t !== 'A') n.u = true;
    if (risco.includes('line-through')) n.s = true;
    if (jeito === 'fora') return n;
    if (TAMANHO_DA_NOTA.test(st.fontSize)) n.tam = st.fontSize;
    if (e.getAttribute('size')) n.fonte = e.getAttribute('size');
    const cor = st.color || (e.getAttribute('color') && (() => { const x = document.createElement('i'); x.style.color = e.getAttribute('color'); return x.style.color.replace(/^#(..)(..)(..)$/, (_, r, g, b) => `rgb(${[r, g, b].map((h) => parseInt(h, 16)).join(', ')})`); })());
    if (cor && ((!fora && jeito === 'guardada') || corDaCaneta(cor))) n.cor = cor;
    return n;
  }
  function andar(no, m, o) {
    if (no.nodeType === 3) {
      // o espaço entre dois blocos não é texto
      if (!no.data.trim() && [no.previousSibling, no.nextSibling].some((v) => v && v.nodeType === 1 && /^(DIV|P|UL|OL|LI|H[1-6]|PRE|TABLE|HR|BLOCKQUOTE)$/.test(v.tagName))) return;
      if (!m.pre) { escrever(no.data, m, o); return; }
      no.data.replace(/\r\n?/g, '\n').split('\n').forEach((l, i) => {
        if (i) { if (!o.li && !o.linha) linha(o).append(document.createElement('br')); quebra(o); }
        escrever(l, m, o);
      });
      return;
    }
    if (no.nodeType !== 1) return;
    const t = no.tagName, n = marcas(no, m), filhos = (oo) => { for (const f of [...no.childNodes]) andar(f, n, oo); };
    if (jeito === 'fora' && /\bsr-only\b/.test(no.className)) return; // o que o site só diz pro leitor de tela
    if (t === 'BR') {
      if (o.li) { linha(o).append(document.createElement('br')); o.chave = null; } else { if (!o.linha) linha(o).append(document.createElement('br')); o.linha = null; }
    } else if (t === 'HR') {
      quebra(o); if (!o.li) { linha(o).append(document.createElement('br')); o.linha = null; }
    } else if (t === 'UL' || t === 'OL') {
      const l = document.createElement(t);
      if (t === 'OL' && /^\d{1,6}$/.test(no.getAttribute('start') || '')) l.start = +no.getAttribute('start');
      if (o.li) { o.linha.append(l); o.chave = null; } else { o.linha = null; o.pai.append(l); }
      for (const f of [...no.childNodes]) {
        if (f.nodeType === 3 && !f.data.trim()) continue;
        if (/^[UO]L$/.test(f.tagName || '') && l.lastChild) { andar(f, n, { li: true, linha: l.lastChild }); continue; }
        const li = document.createElement('li'), ol = { li: true, linha: li, pai: l };
        l.append(li);
        if (f.tagName === 'LI') { const nl = marcas(f, n); for (const g of [...f.childNodes]) andar(g, nl, ol); } else andar(f, n, ol);
        if (!li.hasChildNodes()) li.append(document.createElement('br'));
      }
      if (o.li) o.pula = false;
    } else if (t === 'TR') {
      quebra(o);
      [...no.children].forEach((c, i) => {
        if (i) escrever('\u00a0| ', { ...n, pre: true }, o);
        const cel = { li: true, linha: document.createElement('div') }; // o que tem dentro da célula fica numa linha só
        andar(c, n, cel);
        cel.linha.querySelectorAll('br').forEach((b) => b.replaceWith(' '));
        if (cel.linha.hasChildNodes()) { linha(o).append(...cel.linha.childNodes); o.chave = null; }
      });
      quebra(o);
    } else if (t === 'DIV' || LINHA_DE_FORA.has(t) || /^T(HEAD|BODY|FOOT)$/.test(t)) {
      quebra(o); filhos(o); quebra(o);
    } else filhos(o);
  }
  const o = { pai: saida, linha: null };
  for (const no of nos) andar(no, {}, o);
  return saida;
}

const caixaInerte = (html) => { const c = document.implementation.createHTMLDocument('').createElement('div'); c.innerHTML = limparHtml(html); return c; };
const soLetras = (t) => t.replace(/[\s\u00a0|]+/g, '');

function notaColada(html, daqui) {
  // o navegador marca com comentários o pedaço que foi mesmo copiado
  const pedaco = html.match(/<!--StartFragment-->([\s\S]*)<!--EndFragment-->/);
  return emLinhas([...caixaInerte(pedaco ? pedaco[1] : html).childNodes], daqui ? 'daqui' : 'fora').innerHTML;
}
function textoColado(txt) {
  const caixa = document.createElement('div');
  for (const l of txt.replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n')) {
    const d = document.createElement('div'), titulo = l.match(/^#{1,6} +(.+)$/);
    const cru = (titulo ? titulo[1] : l).replace(/\t/g, '    ').replace(/^ | (?= )/g, '\u00a0');
    cru.split(/\*\*(?=\S)(.+?)(?<=\S)\*\*/).forEach((p, i) => {
      if (!p) return;
      if (i % 2 || titulo) { const b = document.createElement('b'); b.textContent = p; d.append(b); } else d.append(p);
    });
    if (!d.textContent.trim()) d.replaceChildren(document.createElement('br'));
    caixa.append(d);
  }
  return caixa.innerHTML;
}
function notaLimpa(html) {
  const limpo = limparHtml(html);
  if (!/<(?!\/|(div|br|b|i|u|s|ul|ol|li)>)/i.test(limpo)) return limpo; // só o que o próprio editor escreve
  const caixa = document.implementation.createHTMLDocument('').createElement('div');
  caixa.innerHTML = limpo;
  let mexeu = false;
  for (const no of [...caixa.childNodes]) {
    if (no.nodeType !== 1 || ![no, ...no.querySelectorAll('*')].some(deFora)) continue;
    // solto no meio de uma linha (texto direto na página): troca por dentro, sem quebrar a linha
    const emBloco = /^(DIV|UL|OL)$/.test(no.tagName) || LINHA_DE_FORA.has(no.tagName), novo = emLinhas([no], 'guardada');
    if (soLetras(novo.textContent) !== soLetras(no.textContent)) continue;
    if (emBloco || novo.children.length > 1) no.replaceWith(...novo.childNodes);
    else no.replaceWith(...(novo.firstChild ? novo.firstChild.childNodes : []));
    mexeu = true;
  }
  return mexeu ? caixa.innerHTML : limpo;
}
/* ================= anotações: o texto em volta da imagem =================
   A imagem fica sempre fora do texto (.nimg, num ponto da página). O jeito dela (im.modo) diz o que o texto faz:
   sem modo = por cima do texto (como sempre foi); 'volta' = o texto passa pelos quatro lados (texto-dos-lados.js); 'esq' e
   'dir' = a imagem encosta naquele lado e o texto fica no outro. Pra abrir o espaço, vãos invisíveis (float) entram ANTES do
   editor, em faixas de cima pra baixo: nada é posto dentro do texto. Usado por editor.js e pela impressão (onde, no 'volta',
   o texto passa só pelo lado que tem mais espaço). */
const MODOS_IMG = [
  ['volta', 'Texto em volta', 'M4 5h40M4 11h40M4 17h8M4 23h8M36 17h8M36 23h8M4 29h40M4 35h40', 15],
  ['dir', 'Texto à esquerda, imagem à direita', 'M4 5h18M4 11h18M4 17h18M4 23h18M4 29h18M4 35h40', 26],
  ['esq', 'Imagem à esquerda, texto à direita', 'M26 5h18M26 11h18M26 17h18M26 23h18M26 29h18M4 35h40', 4],
  ['', 'Por cima do texto', 'M4 5h40M4 11h40M4 17h40M4 23h40M4 29h40M4 35h40', 15],
];
const modoImg = (m) => (m === 'volta' || m === 'esq' || m === 'dir' ? m : '');
const FOLGA_IMG = 18;

// onde a imagem aparece. med = { larg: da página, gut: margem dos números, dir: margem da direita, lista: lugar da bolinha se tem lista }
function lugarDaImagem(im, med) {
  if (!modoImg(im.modo)) return { x: im.x, y: im.y, w: im.w };
  const w = Math.min(im.w, med.larg - med.gut - med.dir), fim = med.larg - med.dir - w;
  return { x: im.modo === 'esq' ? med.gut : im.modo === 'dir' ? fim : Math.max(med.gut, Math.min(im.x, fim)), y: Math.max(16, im.y), w };
}
function vao(lado, larg, alt) {
  const v = el('div', 'tm-vao');
  v.style.cssText = `float:${lado};clear:${lado};width:${larg}px;height:${alt}px`;
  return v;
}
// caixas = [{ x, y, w, h, modo }] já no lugar; minimo = largura em que o texto ainda dá pra ler; topo e fim = só esse pedaço da página
function vaosDasImagens(caixas, med, minimo, topo = 0, fim = Infinity) {
  const l = caixas.filter((c) => modoImg(c.modo) && c.w && c.h);
  const alturas = [...new Set([topo, ...(fim < Infinity ? [fim] : []), ...l.flatMap((c) => [c.y - FOLGA_IMG / 2, c.y + c.h + FOLGA_IMG / 2]).filter((y) => y > topo && y < fim)])].sort((a, b) => a - b);
  const vaos = [];
  for (let i = 0; i < alturas.length - 1; i++) {
    const de = alturas[i], ate = alturas[i + 1];
    let esq = 0, dir = 0;
    for (const c of l) {
      if (c.y - FOLGA_IMG / 2 >= ate || c.y + c.h + FOLGA_IMG / 2 <= de) continue;
      const antes = c.x - FOLGA_IMG, depois = c.x + c.w + FOLGA_IMG + (med.lista || 0);
      const naEsq = c.modo === 'esq' || (c.modo === 'volta' && antes - med.gut < med.larg - med.dir - depois);
      if (naEsq) esq = Math.max(esq, depois); else dir = Math.max(dir, med.larg - antes);
    }
    if ((esq || dir) && med.larg - Math.max(esq, med.gut) - Math.max(dir, med.dir) < minimo) { esq = med.larg; dir = 0; } // não cabe texto do lado: pula a imagem
    vaos.push(vao('left', esq, ate - de), vao('right', dir, ate - de));
  }
  return vaos;
}

// ---------- o menu da imagem: botão direito, segurar o dedo ou o botão de três pontos ----------
const menuImg = (() => {
  let aberto = null;
  function fechar(foco) {
    if (!aberto) return;
    const { box, volta } = aberto; aberto = null;
    box.remove();
    document.removeEventListener('pointerdown', fora, true); document.removeEventListener('keydown', tecla, true);
    if (foco && volta && volta.isConnected) volta.focus({ preventScroll: true });
  }
  const fora = (e) => { if (aberto && !aberto.box.contains(e.target)) fechar(); };
  function tecla(e) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fechar(true); return; }
    if (e.key === 'Tab') { fechar(true); return; }
    const bs = [...aberto.box.querySelectorAll('button')], k = bs.indexOf(document.activeElement);
    const vai = { ArrowDown: k + 1, ArrowUp: k - 1, Home: 0, End: bs.length - 1 }[e.key];
    if (vai === undefined) return;
    e.preventDefault(); e.stopPropagation();
    bs[(vai + bs.length) % bs.length].focus();
  }
  // px, py = o ponto na janela; volta = quem recebe o foco quando fecha
  function abrir(tela, px, py, atual, escolher, volta) {
    fechar();
    const box = el('div', 'tm-imgm'); box.setAttribute('role', 'menu'); box.setAttribute('aria-label', 'Como o texto fica com a imagem');
    for (const [v, nome, linhas, x] of MODOS_IMG) {
      const b = el('button', '', `<svg viewBox="0 0 48 40" aria-hidden="true"><path d="${linhas}"/><rect x="${x}" y="${v === 'volta' ? 14 : 5}" width="18" height="${v === 'volta' ? 12 : 24}"/></svg><span>${nome}</span>`);
      b.type = 'button'; b.setAttribute('role', 'menuitemradio'); b.setAttribute('aria-checked', String(v === modoImg(atual)));
      b.addEventListener('click', () => { fechar(true); escolher(v); });
      box.append(b);
    }
    box.addEventListener('contextmenu', (e) => e.preventDefault());
    tela.append(box);
    // a folha tem zoom no PC: medidas da janela ÷ escala = pontos do CSS
    const r = tela.getBoundingClientRect(), k = r.width / tela.offsetWidth;
    box.style.left = `${Math.max(10, Math.min((px - r.left) / k, tela.offsetWidth - box.offsetWidth - 10))}px`;
    box.style.top = `${Math.max(10, Math.min((py - r.top) / k, tela.offsetHeight - box.offsetHeight - 10))}px`;
    aberto = { box, volta };
    document.addEventListener('pointerdown', fora, true); document.addEventListener('keydown', tecla, true);
    box.querySelector('[aria-checked=true]').focus({ preventScroll: true });
  }
  addEventListener('sk:pagina', () => fechar());
  return { abrir, fechar, aberto: () => !!aberto };
})();
/* ================= anotações: a imagem no meio e o texto pelos quatro lados =================
   O float do CSS só deixa o texto de um lado. Aqui a linha continua do outro lado da imagem sem pôr nada dentro do texto
   (escrever, desfazer e copiar seguem sendo do navegador, e a nota salva não muda):
   - os parágrafos na altura da imagem ficam com a linha de 1px (a letra sai pra cima e pra baixo, do mesmo tamanho);
   - vãos invisíveis antes do editor só abrem uma frestinha por vez: a da esquerda da imagem, logo embaixo a da direita, e
     fecham tudo até a altura da linha seguinte. O navegador quebra o texto nessas frestas, na ordem de leitura.
   As regras vão numa folha de estilo à parte (nth-child), nunca nos elementos. Cada parágrafo ocupa um número inteiro de
   linhas; quantas são só se sabe medindo, então arrumar() mede e refaz até bater.
   O clique no espaço em branco e as setas ↑ ↓ são acertados aqui, porque o navegador vê duas linhas onde a pessoa vê uma. */
const folhaDosLados = (() => { try { const f = new CSSStyleSheet(); document.adoptedStyleSheets = [...document.adoptedStyleSheets, f]; return f; } catch { return null; } })();

function ladosDaImagem(pad, edit, vaos) {
  const MAX_LINHAS = 400;
  const conta = new WeakMap(); // parágrafo → { n: linhas que ocupa, resto: px que faltam pra fechar a última }
  let zona = null, posto = '';
  const escala = () => (pad.offsetWidth ? pad.getBoundingClientRect().width / pad.offsetWidth : 1);

  // os parágrafos: cada linha da página e cada item de lista (até onde começa a lista de dentro dele)
  function paragrafos() {
    const l = [];
    (function junta(pai, sel) {
      [...pai.children].forEach((e, i) => {
        const s = `${sel}>:nth-child(${i + 1})`;
        if (e.tagName === 'UL' || e.tagName === 'OL') { junta(e, s); return; }
        const dentro = [...e.children].findIndex((f) => f.tagName === 'UL' || f.tagName === 'OL');
        l.push({ e, s, sub: dentro < 0 ? null : e.children[dentro], ss: `${s}>:nth-child(${dentro + 1})` });
        if (dentro >= 0) junta(e.children[dentro], `${s}>:nth-child(${dentro + 1})`);
      });
    })(edit, '.p4.tm .npedit');
    return l;
  }
  // os pedaços livres de uma linha que começa em y
  function pedacos(caixas, med, minimo, y, alt) {
    let livres = [[med.gut, med.larg - med.dir]];
    for (const c of caixas) {
      if (!modoImg(c.modo) || y >= c.y + c.h || y + alt <= c.y) continue;
      const de = c.modo === 'esq' ? 0 : c.x - FOLGA_IMG, ate = c.modo === 'dir' ? med.larg : c.x + c.w + FOLGA_IMG;
      livres = livres.flatMap(([a, b]) => [[a, Math.min(b, de)], [Math.max(a, ate), b]]).filter(([a, b]) => b > a);
    }
    return livres.filter(([a, b]) => b - a >= minimo);
  }
  function limpar() { zona = null; if (posto && folhaDosLados) folhaDosLados.replaceSync(''); posto = ''; }

  function arrumar(caixas, med) {
    const minimo = med.letra * 7.2; // umas 12 letras: menos que isso de um lado, o texto fica só no outro
    const simples = () => { limpar(); vaos.replaceChildren(...vaosDasImagens(caixas, med, minimo)); };
    const duplas = caixas.filter((c) => c.modo === 'volta' && c.x - FOLGA_IMG - med.gut >= minimo && med.larg - med.dir - c.x - c.w - FOLGA_IMG >= minimo);
    if (!duplas.length || !folhaDosLados) { simples(); return; }
    const ps = paragrafos();
    if (!ps.length) { simples(); return; }
    const alto = Math.min(...duplas.map((c) => c.y)), baixo = Math.max(...duplas.map((c) => c.y + c.h));
    const rola = pad.scrollTop, k = escala();
    let base = 0;
    const topo = (e) => (e.getBoundingClientRect().top - base) / k;
    const zerar = () => { base = pad.getBoundingClientRect().top - pad.scrollTop * k; };
    const cs = getComputedStyle(edit), px = document.createElement('canvas').getContext('2d');
    px.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const m = px.measureText('a'), meia = ((m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 / med.letra).toFixed(4);
    const altura = new Map(), largo = new Map();
    const altDe = (p) => {
      if (!altura.has(p)) {
        let f = med.letra, misto = false; // com letra grande no parágrafo, as linhas dele ficam mais altas
        for (const g of p.e.querySelectorAll('font[size],[style*="font-size"],sub,sup')) if (g.closest('li') === p.e.closest('li')) { misto = true; f = Math.max(f, parseFloat(getComputedStyle(g).fontSize)); }
        // com tamanhos misturados o navegador arredonda cada letra pra um lado: a linha e a fresta ganham folga
        altura.set(p, { alt: f * 1.6, linha: misto ? 3 : 1, fresta: misto ? 5 : 1.4 });
        // palavra que não cabe em pedaço nenhum do lado da imagem pularia a imagem inteira: nesse parágrafo ela quebra
        const maior = Math.max(0, ...(p.e.textContent.match(/\S{12,}/g) || []).map((t) => t.length)) * m.width;
        largo.set(p, maior > Math.max(...duplas.map((c) => Math.max(c.x - FOLGA_IMG - med.gut, med.larg - med.dir - c.x - c.w - FOLGA_IMG))));
      }
      return altura.get(p);
    };
    let ini = 0, certo = false; const dbg = [];
    for (let vez = 0; vez < 40 && !certo; vez++) {
      zerar();
      // o primeiro parágrafo da zona: o último que começa antes da imagem
      let a = 0, b = ps.length - 1;
      while (a < b) { const c = (a + b + 1) >> 1; if (topo(ps[c].e) <= alto) a = c; else b = c - 1; }
      ini = vez < 4 ? a : Math.max(ini, a);
      const y0 = topo(ps[ini].e), itens = [];
      let y = y0, total = 0;
      for (let i = ini; i < ps.length && y < baixo && total <= MAX_LINHAS; i++) {
        const p = ps[i], { alt, linha, fresta } = altDe(p), c = conta.get(p.e) || { n: Math.max(1, Math.ceil(p.e.textContent.length * m.width / (med.larg - med.gut - med.dir) * 1.3)), resto: 0 };
        itens.push({ p, alt, linha, fresta, y, ...c });
        y += c.n * alt; total += c.n;
      }
      if (total > MAX_LINHAS) { simples(); pad.scrollTop = rola; return; } // parágrafo sem fim: abrir fresta linha a linha pesaria
      const linhas = itens.flatMap((it) => Array.from({ length: it.n }, (_, i) => ({ y: it.y + i * it.alt, alt: it.alt, fresta: it.fresta, livres: pedacos(caixas, med, minimo, it.y + i * it.alt, it.alt) })));
      const marca = JSON.stringify([caixas, med, y0, itens.map((it) => [it.p.s, it.n, it.alt, it.resto, largo.get(it.p)])]);
      if (marca !== posto) {
        posto = marca;
        const cada = (fim) => itens.map((it) => it.p.s + fim).join(',');
        folhaDosLados.replaceSync(`${cada('>:is(ul,ol)')}{line-height:1.6}
          ${cada(' :is(sub,sup)')}{position:relative;top:-.4em}${cada(' sub')}{top:.25em}
          ${cada(' :is(font[size],[style*="font-size"],sub,sup)')}{vertical-align:calc(${meia} * (${med.letra}px - 1em))}
          ${itens.map((it) => `${it.p.s}{line-height:${it.linha}px}${it.p.sub ? `${it.p.ss}{padding-top` : `${it.p.s}{padding-bottom`}:${it.resto}px}${largo.get(it.p) ? `${it.p.s}{word-break:break-all}` : ''}`).join('')}`);
        const novos = y0 > 0 ? vaosDasImagens(caixas, med, minimo, 0, y0) : [];
        // o navegador corta cada altura em 1/64 de ponto da tela: aqui vai a soma de verdade, pra diferença não crescer a cada linha
        let onde = y0;
        const anda = (alt, e, d) => { novos.push(vao('left', e, alt), vao('right', d, alt)); onde += Math.floor(alt * k * 64) / 64 / k; };
        for (const l of linhas) {
          if (!l.livres.length) continue;
          anda(l.y + (l.alt - l.fresta * l.livres.length) / 2 - onde, med.larg, 0);
          for (const [de, ate] of l.livres) anda(l.fresta, de, med.larg - ate);
        }
        anda(y - onde, med.larg, 0);
        novos.push(...vaosDasImagens(caixas, med, minimo, y));
        vaos.replaceChildren(...novos);
      }
      zona = { linhas, alto: y0, baixo: y };
      certo = true;
      zerar();
      for (const it of itens) {
        const r = it.p.e.getBoundingClientRect(), t = (r.top - base) / k;
        const fim = it.p.sub ? topo(it.p.sub) : (r.bottom - base) / k - it.resto;
        const n = Math.max(1, Math.floor((fim - t) / it.alt + 0.3) + 1), resto = +(n * it.alt - (fim - t)).toFixed(2);
        if (n !== it.n || Math.abs(resto - it.resto) > 0.6) dbg.push([vez, it.p.s.slice(-14), it.n, n, it.resto, resto, +t.toFixed(1), +it.y.toFixed(1), it.alt]);
        if (n !== it.n || Math.abs(resto - it.resto) > 0.6) { conta.set(it.p.e, { n, resto: Math.max(0, resto) }); certo = false; } else if (!conta.has(it.p.e)) conta.set(it.p.e, { n, resto: it.resto });
      }
    }
    if (!certo) { simples(); }
    if (pad.scrollTop !== rola) pad.scrollTop = rola;
  }

  // ---------- o cursor ----------
  function cursorEm(x, y) {
    if (document.caretPositionFromPoint) { const p = document.caretPositionFromPoint(x, y); return p && edit.contains(p.offsetNode) ? [p.offsetNode, p.offset] : null; }
    const r = document.caretRangeFromPoint && document.caretRangeFromPoint(x, y);
    return r && edit.contains(r.startContainer) ? [r.startContainer, r.startOffset] : null;
  }
  function caixaDe(no, pos) {
    const r = document.createRange();
    r.setStart(no, pos); r.collapse(true);
    const q = r.getClientRects();
    if (q.length) return q[q.length - 1];
    const e = no.nodeType === 1 ? no.childNodes[pos] || no : no.parentElement;
    return e.getBoundingClientRect();
  }
  // o lugar do texto num ponto da janela dentro da zona: a linha que a pessoa vê, no pedaço certo dela
  function acertar(px, py) {
    if (!zona) return null;
    const r = pad.getBoundingClientRect(), k = escala(), x = (px - r.left) / k, y = (py - r.top) / k + pad.scrollTop;
    const i = zona.linhas.findIndex((l) => y >= l.y && y < l.y + l.alt);
    if (i < 0) return null;
    const L = zona.linhas[i], meio = r.top + (L.y + L.alt / 2 - pad.scrollTop) * k;
    const nela = (c) => { if (!c) return false; const q = caixaDe(...c); return Math.abs((q.top + q.bottom) / 2 - meio) < L.alt * k * 0.35; };
    const dist = ([a, b]) => (x < a ? a - x : x > b ? x - b : 0);
    const l = [...L.livres].sort((a, b) => dist(a) - dist(b));
    if (!l.length) return null;
    // no pedaço mais perto; se ele está vazio (o parágrafo acabou antes), o fim do pedaço anterior
    for (const [a, b] of [l[0], ...L.livres.filter((q) => q[1] <= l[0][0]).reverse()]) {
      const em = (v) => cursorEm(r.left + v * k, meio), ok = (v) => { const c = em(v); if (!nela(c)) return null; const q = (caixaDe(...c).left - r.left) / k; return q >= a - 4 && q <= b + 4 ? c : null; };
      const alvo = Math.max(a + 2, Math.min(x, b - 2)), certo = ok(alvo);
      if (certo) return certo;
      let sim = a + 2, nao = alvo, c = ok(sim);
      if (!c) continue;
      while (nao - sim > 2) { const v = (sim + nao) / 2, d = ok(v); if (d) { sim = v; c = d; } else nao = v; }
      return c;
    }
    return null;
  }
  const naZona = (py) => { if (!zona) return false; const y = (py - pad.getBoundingClientRect().top) / escala() + pad.scrollTop; return y >= zona.alto && y < zona.baixo; };
  // clique no espaço em branco da linha (ou soltar a seleção ali): o navegador escolheria a linha do outro lado
  let apertou = null, quadro = 0;
  function corrigir(x, y, arrastou) {
    const s = document.getSelection(), c = acertar(x, y);
    if (!c || !s.rangeCount || !edit.contains(s.focusNode)) return;
    const q = caixaDe(s.focusNode, s.focusOffset), d = caixaDe(...c);
    if (Math.abs(q.top - d.top) < 1 && Math.abs(q.left - d.left) < 24) return; // já está certo
    if (arrastou) s.extend(...c); else s.collapse(...c);
  }
  edit.addEventListener('mousedown', (e) => { apertou = e.button === 0 && !e.shiftKey && e.detail < 2 ? [e.clientX, e.clientY, false] : null; });
  document.addEventListener('mousemove', (e) => {
    if (!apertou || !(e.buttons & 1)) return;
    if (Math.hypot(e.clientX - apertou[0], e.clientY - apertou[1]) > 4) apertou[2] = true;
    if (!apertou[2] || !naZona(e.clientY)) return;
    cancelAnimationFrame(quadro);
    quadro = requestAnimationFrame(() => corrigir(e.clientX, e.clientY, true));
  });
  document.addEventListener('mouseup', (e) => {
    const a = apertou;
    apertou = null;
    if (!a || !naZona(e.clientY)) return;
    cancelAnimationFrame(quadro);
    setTimeout(() => corrigir(e.clientX, e.clientY, a[2]), 0);
  });
  // ↑ e ↓: a linha de cima e a de baixo como a pessoa vê, guardando a coluna enquanto as setas se repetem
  let coluna = null;
  edit.addEventListener('pointerdown', () => { coluna = null; }, true);
  edit.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') { if (!/^(Shift|Control|Alt|Meta)$/.test(e.key)) coluna = null; return; }
    if (!zona || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    const s = document.getSelection();
    if (!s.rangeCount || !edit.contains(s.focusNode)) return;
    const q = caixaDe(s.focusNode, s.focusOffset), k = escala(), r = pad.getBoundingClientRect(), y = (q.top + q.bottom) / 2, sinal = e.key === 'ArrowUp' ? -1 : 1;
    const x = coluna === null ? q.left : r.left + coluna * k;
    const daqui = zona.linhas.find((l) => { const v = (y - r.top) / k + pad.scrollTop; return v >= l.y && v < l.y + l.alt; });
    // o centro da linha vizinha; linha sem pedaço livre (a imagem toma tudo) é pulada
    let alvo;
    if (daqui) { let i = zona.linhas.indexOf(daqui) + sinal; while (zona.linhas[i] && !zona.linhas[i].livres.length) i += sinal; const l = zona.linhas[i]; alvo = l ? r.top + (l.y + l.alt / 2 - pad.scrollTop) * k : y + sinal * daqui.alt * k; } else alvo = y + sinal * parseFloat(getComputedStyle(edit).fontSize) * 1.6 * k;
    if (!daqui && !naZona(alvo)) return;
    // fora da vista: rola antes, pra poder achar o ponto
    const sobra = alvo < r.top + 24 * k ? alvo - r.top - 24 * k : alvo > r.bottom - 24 * k ? alvo - r.bottom + 24 * k : 0;
    if (sobra) { const antes = pad.scrollTop; pad.scrollTop += sobra / k; alvo -= (pad.scrollTop - antes) * k; }
    const c = acertar(x, alvo) || cursorEm(x, alvo);
    if (!c) return;
    e.preventDefault();
    if (coluna === null) coluna = (x - r.left) / k;
    if (e.shiftKey) s.extend(...c); else s.collapse(...c);
  });

  return { arrumar, zona: () => zona };
}
/* ================= anotações: o terminal (aparência e animações) =================
   window.__tm, usado por editor.js:
   - ligar(): ao entrar na página, a linha de cima varre e o texto se decifra (caracteres embaralhados que assentam);
   - trocar(fazer, depois): troca de aba com um glitch rápido e o texto novo se decifrando;
   - apagar(fazer): as letras da página caem e somem; depois liga a página que ficou;
   - salvo(coube): "salvo 16:39" pisca na barra de baixo e, de vez em quando, uma varredura desce pela tela; se não
     coube no navegador, a barra diz que não salvou;
   - marcar(termo): depois da busca, as palavras achadas ganham uma mira amarela que some sozinha;
   - status(arq, palavras): a barra de baixo.
   Ao digitar, cada letra nova acende em ciano e esfria (uma cópia por cima: o texto de verdade não é mexido).
   Tudo isso é por cima do editor (cópias e camadas sem clique): o que se escreve nunca muda por causa da animação.
   Também: a luz que segue o mouse, a formatação que aparece sobre o texto selecionado e o Ctrl+F (busca).
   Com "menos movimento" no aparelho, nada anima. */
(() => {
  const tela = $('#tm-tela');
  if (!tela) return;
  const pad = $('#notepad'), edit = $('#npedit'), fx = tela.querySelector('.tm-fx');
  const calmo = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const G = '#%&*<>/\\|=+$@01{}[]';
  const sorteio = () => G[Math.random() * G.length | 0];
  const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
  // a folha tem zoom no PC: medidas da tela (getBoundingClientRect) ÷ escala = pontos do CSS
  const escala = (e) => (e.offsetWidth ? e.getBoundingClientRect().width / e.offsetWidth : 1);
  let ocupado = false;

  // a cópia do texto (com os espaços das imagens antes dela, pra linha quebrar no mesmo lugar)
  function copia() {
    const c = el('div', 'tm-fantasma'), f = edit.cloneNode(true);
    c.setAttribute('aria-hidden', 'true');
    f.removeAttribute('id'); f.removeAttribute('contenteditable');
    c.append(...[pad.querySelector('.tm-vaos')].filter(Boolean).map((v) => v.cloneNode(true)), f);
    return c;
  }

  // ---------- decifrar: uma cópia do texto por cima, embaralhada, que vai assentando ----------
  function decifrar(dur = 520) {
    if (calmo() || !pad.offsetParent) return Promise.resolve();
    pad.querySelector('.tm-fantasma')?.remove();
    const f = copia();
    pad.append(f); pad.classList.add('tm-cobre');
    const nos = [];
    const w = document.createTreeWalker(f, NodeFilter.SHOW_TEXT);
    // só o que está à vista (as primeiras linhas): o resto aparece pronto
    const ate = pad.scrollTop + pad.clientHeight;
    while (w.nextNode() && nos.length < 90) {
      const n = w.currentNode;
      if (!n.textContent.trim()) continue;
      if (n.parentElement.offsetTop > ate) break;
      nos.push({ n, txt: n.textContent });
    }
    const passo = nos.length ? Math.min(45, 420 / nos.length) : 0, um = Math.max(180, dur - passo * nos.length);
    const t0 = performance.now();
    // o título também se decifra (só se ninguém estiver escrevendo nele)
    const tit = $('#np-title'), titTxt = tit.value;
    return new Promise((fim) => {
      (function quadro() {
        const t = performance.now() - t0;
        let pronto = true;
        nos.forEach((o, i) => {
          const p = Math.max(0, Math.min(1, (t - i * passo) / um));
          if (p < 1) pronto = false;
          const k = Math.floor(o.txt.length * p);
          o.n.textContent = o.txt.slice(0, k) + [...o.txt.slice(k)].map((c) => (c.trim() ? sorteio() : c)).join('');
        });
        if (document.activeElement !== tit) {
          const p = Math.min(1, t / 380), k = Math.floor(titTxt.length * p);
          tit.value = titTxt.slice(0, k) + [...titTxt.slice(k)].map((c) => (c.trim() ? sorteio() : c)).join('');
          if (p < 1) pronto = false;
        }
        if (!pronto) { requestAnimationFrame(quadro); return; }
        if (document.activeElement !== tit) tit.value = titTxt;
        f.remove(); pad.classList.remove('tm-cobre');
        fim();
      })();
    });
  }

  function varrerLinha() {
    if (calmo()) return;
    fx.querySelector('.tm-linha').animate([{ transform: 'scaleX(0)', opacity: 1 }, { transform: 'scaleX(1)', opacity: 1 }, { transform: 'scaleX(1)', opacity: 0 }],
      { duration: 700, easing: 'ease-out' });
  }
  function ligar() { varrerLinha(); return decifrar(620); }

  async function trocar(fazer, depois) {
    if (calmo() || ocupado || !pad.offsetParent) { fazer(); if (depois) depois(); return; }
    ocupado = true;
    try {
      tela.classList.remove('tm-gl'); void tela.offsetWidth; tela.classList.add('tm-gl');
      await esperar(170);
      fazer();
      await decifrar(480);
      tela.classList.remove('tm-gl');
    } finally { ocupado = false; }
    if (depois) depois();
  }

  // ---------- apagar: as letras caem ----------
  async function apagar(fazer) {
    if (calmo() || ocupado || !pad.offsetParent) { fazer(); return; }
    ocupado = true;
    try {
      const f = copia();
      pad.append(f); pad.classList.add('tm-cobre');
      const letras = [];
      const w = document.createTreeWalker(f, NodeFilter.SHOW_TEXT), nos = [];
      while (w.nextNode()) nos.push(w.currentNode);
      for (const n of nos) {
        if (letras.length > 700) { n.textContent = ''; continue; }
        const frag = document.createDocumentFragment();
        for (const c of n.textContent) { const s = document.createElement('span'); s.className = 'tm-cai'; s.textContent = c; frag.append(s); letras.push(s); }
        n.replaceWith(frag);
      }
      await esperar(30);
      for (const s of letras) {
        s.style.transitionDelay = `${(Math.random() * 0.35).toFixed(2)}s`;
        s.style.transform = `translate(${Math.round(Math.random() * 40 - 20)}px,${Math.round(120 + Math.random() * 220)}px) rotate(${Math.round(Math.random() * 120 - 60)}deg)`;
        s.style.opacity = '0';
      }
      await esperar(1250);
      f.remove(); pad.classList.remove('tm-cobre');
      fazer();
      await ligar();
    } finally { ocupado = false; }
  }

  // ---------- salvar ----------
  let ultimaVarredura = 0;
  function salvo(coube = true) {
    const st = $('#tm-st-salvo'), d = new Date();
    st.classList.toggle('erro', !coube);
    if (!coube) { st.textContent = 'não salvou: sem espaço no navegador'; return; }
    st.textContent = `salvo ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    if (calmo() || !pad.offsetParent) return;
    st.classList.remove('pisca'); void st.offsetWidth; st.classList.add('pisca');
    if (Date.now() - ultimaVarredura < 8000) return; // discreto: no máximo uma varredura a cada 8 s
    ultimaVarredura = Date.now();
    fx.querySelector('.tm-scan').animate([{ top: '-100px' }, { top: `${tela.offsetHeight}px` }], { duration: 900, easing: 'ease-in-out' });
  }
  function status(arq, palavras) {
    $('#tm-st-arq').textContent = arq;
    $('#tm-st-pal').textContent = palavras;
  }

  // ---------- buscar: mira nas palavras achadas ----------
  const semAcento = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  function marcar(termo) {
    const alvo = semAcento(termo || '');
    if (alvo.length < 2) return;
    pad.querySelectorAll('.tm-mira').forEach((m) => m.remove());
    const pr = pad.getBoundingClientRect(), k = escala(pad);
    const w = document.createTreeWalker(edit, NodeFilter.SHOW_TEXT);
    let primeira = null, n = 0;
    while (w.nextNode() && n < 40) {
      const no = w.currentNode, txt = no.textContent;
      // letra a letra, pra posição bater com o texto original (acentos têm o mesmo tamanho)
      const plano = [...txt].map((c) => semAcento(c)[0] || c).join('');
      let at = plano.indexOf(alvo);
      while (at >= 0 && n < 40) {
        const r = document.createRange();
        r.setStart(no, at); r.setEnd(no, Math.min(txt.length, at + alvo.length));
        for (const q of r.getClientRects()) {
          const m = el('div', 'tm-mira');
          const x = (q.left - pr.left) / k + pad.scrollLeft, y = (q.top - pr.top) / k + pad.scrollTop;
          Object.assign(m.style, { left: `${x - 3}px`, top: `${y - 2}px`, width: `${q.width / k + 6}px`, height: `${q.height / k + 4}px` });
          pad.append(m);
          if (primeira == null) primeira = y;
          setTimeout(() => m.remove(), 2900);
        }
        n++;
        at = plano.indexOf(alvo, at + alvo.length);
      }
    }
    if (primeira != null && (primeira < pad.scrollTop || primeira > pad.scrollTop + pad.clientHeight - 40)) pad.scrollTop = Math.max(0, primeira - pad.clientHeight / 3);
  }

  // ---------- digitar: a letra nova acende em ciano e esfria ----------
  edit.addEventListener('input', (e) => {
    if (calmo() || e.inputType !== 'insertText' || !e.data || pad.querySelectorAll('.tm-faisca').length > 14) return;
    const s = document.getSelection();
    if (!s.rangeCount) return;
    const r = s.getRangeAt(0).cloneRange();
    const no = r.startContainer;
    if (no.nodeType !== 3 || r.startOffset < 1) return;
    const letra = e.data.slice(-1);
    // o retângulo da letra que acabou de entrar (antes do cursor)
    const q = document.createRange(); q.setStart(no, r.startOffset - 1); q.setEnd(no, r.startOffset);
    const b = q.getClientRects()[0];
    if (!b || !b.width) return;
    const pr = pad.getBoundingClientRect(), k = escala(pad), est = getComputedStyle(no.parentElement);
    const f = el('span', 'tm-faisca');
    f.textContent = letra;
    Object.assign(f.style, {
      left: `${(b.left - pr.left) / k + pad.scrollLeft}px`, top: `${(b.top - pr.top) / k + pad.scrollTop}px`,
      font: est.font, lineHeight: `${b.height / k}px`,
    });
    f.addEventListener('animationend', () => f.remove());
    pad.append(f);
  });

  // ---------- luz do mouse ----------
  tela.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const r = tela.getBoundingClientRect(), k = escala(tela);
    tela.style.setProperty('--mx', `${(e.clientX - r.left) / k}px`);
    tela.style.setProperty('--my', `${(e.clientY - r.top) / k}px`);
  });
  tela.addEventListener('pointerleave', () => { tela.style.setProperty('--mx', '-400px'); });

  // ---------- formatação sobre o texto selecionado ----------
  const barra = $('#tm-fmt');
  function posicionar() {
    const s = document.getSelection();
    if (!s.rangeCount || s.isCollapsed || !edit.contains(s.anchorNode) || !edit.contains(s.focusNode)) { barra.hidden = true; return; }
    barra.hidden = false;
    if (document.body.classList.contains('mob') || document.body.classList.contains('land')) return; // no celular fica presa embaixo
    const r = s.getRangeAt(0).getBoundingClientRect(), tr = tela.getBoundingClientRect(), k = escala(tela);
    let x = (r.left + r.width / 2 - tr.left) / k - barra.offsetWidth / 2;
    let y = (r.top - tr.top) / k - barra.offsetHeight - 12;
    if (y < 8) y = (r.bottom - tr.top) / k + 12;
    x = Math.max(10, Math.min(tela.offsetWidth - barra.offsetWidth - 10, x));
    barra.style.left = `${x}px`; barra.style.top = `${y}px`;
  }
  document.addEventListener('selectionchange', posicionar);
  pad.addEventListener('scroll', () => { if (!barra.hidden) posicionar(); });

  // ---------- Ctrl+F: busca nas anotações (com a página à vista) ----------
  const naPagina = () => !!tela.closest('.sheet.active') && !document.querySelector('.jn-bg, .cfm-bg');
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'f' && naPagina()) {
      e.preventDefault(); e.stopPropagation();
      $('#nt-busca').click();
    }
  }, true);

  // entrar na página liga o terminal
  addEventListener('sk:pagina', (e) => { if (e.detail.pagina === 3) setTimeout(e.detail.rolando ? varrerLinha : ligar, 30); }); // rolando, o texto já estava à vista

  window.__tm = { ligar, trocar, apagar, salvo, status, marcar, decifrar };
})();
/* ================= anotações (editor tipo word) — com páginas =================
   Na tela é o terminal: abas ARQ-01… em cima, linhas numeradas (cada parágrafo é um <div>; o CSS numera),
   formatação flutuando sobre o texto selecionado e as animações de terminal.js (window.__tm). */
const NOTES_KEY = chaveLocal('notas');

function setupNotes() {
  const pad = $('#notepad');
  if (!pad) return;
  const edit = $('#npedit');
  let nPages = [{ html: '', imgs: [] }];
  let nCur = 0;
  let saveT = null;
  let topZ = 10;

  // carrega as páginas salvas
  try {
    const d = JSON.parse(localStorage.getItem(NOTES_KEY) || 'null');
    if (d && Array.isArray(d.pages) && d.pages.length) {
      nPages = d.pages;
      nCur = Math.min(Math.max(d.cur | 0, 0), nPages.length - 1);
    }
  } catch { /* corrompido — começa do zero */ }
  // migra o texto da ficha antiga (textarea única) pra página 1
  try {
    const old = JSON.parse(localStorage.getItem(KEY) || 'null');
    const t = old && old['ANOTAÇÕES GERAIS'];
    if (t && nPages.every(p => !p.html)) {
      nPages[0].html = String(t)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/\n/g, '<br>');
    }
  } catch { /* ok */ }

  const scheduleNotesSave = () => { clearTimeout(saveT); saveT = setTimeout(saveNotes, 600); };

  function snapshot() {
    nPages[nCur] = {
      ...(nPages[nCur] || {}),
      html: edit.innerHTML,
      // modo (o texto em volta) e prop (altura ÷ largura, pra impressão) só existem quando a pessoa escolheu um jeito
      imgs: [...pad.querySelectorAll('.nimg')].map(({ dados: d }) => ({
        src: d.src, x: d.x, y: d.y, w: d.w, ...(modoImg(d.modo) ? { modo: d.modo, prop: d.prop } : {})
      }))
    };
  }
  // devolve se coube (o terminal avisa na barra de baixo quando não coube)
  function persist() {
    if (window.__gravandoBackup) return true; // um arquivo acabou de ser carregado: a página vai recarregar com ele
    try {
      localStorage.setItem(NOTES_KEY, JSON.stringify({ cur: nCur, pages: nPages }));
      scheduleSave(); // atualiza o status "salvo às…"
      avisoCheio('as anotações', null);
      return true;
    } catch (e) { status.textContent = 'Anotações grandes demais pro armazenamento do navegador'; avisoCheio('as anotações', e, persist); return false; }
  }
  function saveNotes() { snapshot(); T().salvo(persist()); }
  const T = () => window.__tm || { trocar: (f) => f(), apagar: (f) => f(), salvo() { }, marcar() { }, status() { }, ligar() { } };

  // cada linha solta (texto direto no editor, ou separada por <br>) vira um <div>: é o parágrafo que o CSS numera
  const BLOCO = /^(DIV|P|UL|OL|H[1-6]|BLOCKQUOTE|PRE|TABLE|HR)$/;
  function emBlocos() {
    let atual = null;
    for (const n of [...edit.childNodes]) {
      if (n.nodeType === 1 && BLOCO.test(n.tagName)) { atual = null; continue; }
      if (n.nodeType === 1 && n.tagName === 'BR') {
        if (!atual) { const d = document.createElement('div'); d.append(document.createElement('br')); edit.insertBefore(d, n); }
        n.remove(); atual = null; continue;
      }
      if (n.nodeType === 3 && !n.textContent.trim() && !atual) { n.remove(); continue; }
      if (!atual) { atual = document.createElement('div'); edit.insertBefore(atual, n); }
      atual.append(n);
    }
  }
  try { document.execCommand('defaultParagraphSeparator', false, 'div'); } catch { /* ok */ }

  function renderPage(i) {
    nCur = Math.max(0, Math.min(i, nPages.length - 1));
    const pg = nPages[nCur] || { html: '', imgs: [] };
    edit.innerHTML = notaLimpa(pg.html);
    emBlocos();
    pad.querySelectorAll('.nimg').forEach(w => w.remove());
    menuImg.fechar();
    for (const im of (pg.imgs || [])) addImg(im.src, im);
    arrumar();
    updateBar();
    persist();
  }
  // abas ARQ-01, ARQ-02… com o título de cada página
  const arq = (k) => `ARQ-${String(k + 1).padStart(2, '0')}`;
  function updateBar() {
    $('#np-abas').replaceChildren(...nPages.map((p, k) => {
      const b = el('button', `tm-aba${k === nCur ? ' on' : ''}`);
      b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(k === nCur));
      b.title = `${arq(k)} · ${p.title || 'Sem título'}`;
      const tt = el('span'); tt.textContent = p.title || 'sem título'; // texto puro: o título pode vir do nome de um arquivo
      b.append(el('b', '', arq(k)), tt);
      b.addEventListener('click', () => gotoPage(k));
      return b;
    }));
    const abas = $('#np-abas'), on = abas.querySelector('.on'); // a aba atual sempre à vista (sem rolar a página)
    if (on && on.offsetLeft < abas.scrollLeft) abas.scrollLeft = on.offsetLeft;
    else if (on && on.offsetLeft + on.offsetWidth > abas.scrollLeft + abas.clientWidth) abas.scrollLeft = on.offsetLeft + on.offsetWidth - abas.clientWidth;
    if (document.activeElement !== $('#np-title')) $('#np-title').value = nPages[nCur].title || '';
    $('#np-del').disabled = nPages.length <= 1;
    statusBar();
  }
  function statusBar() {
    // conta pelos pedaços de texto (innerText junta as linhas quando a página está escondida)
    const partes = [], w = document.createTreeWalker(edit, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) partes.push(w.currentNode.textContent);
    const palavras = partes.join(' ').trim().split(/\s+/).filter(Boolean).length;
    T().status(arq(nCur), `${palavras} ${palavras === 1 ? 'palavra' : 'palavras'}`);
  }
  function gotoPage(i, depois) {
    if (i === nCur || i < 0 || i >= nPages.length) { if (depois) depois(); return; }
    snapshot();
    T().trocar(() => renderPage(i), depois);
  }
  $('#np-add').addEventListener('click', () => {
    escolherModelo('Nova página', (m) => {
      snapshot();
      nPages.push({ html: modeloHTML(m), imgs: [], title: m.titulo(), tipo: m.tipo });
      T().trocar(() => renderPage(nPages.length - 1), () => {
        if (m.campos && nPages[nCur].title.endsWith('— ')) { $('#np-title').focus(); } else edit.focus();
      });
    });
  });
  $('#np-title').addEventListener('input', (e) => {
    nPages[nCur].title = e.target.value;
    const a = $('#np-abas').children[nCur];
    if (a) { a.lastChild.textContent = e.target.value || 'sem título'; a.title = `${arq(nCur)} · ${e.target.value || 'Sem título'}`; }
    scheduleNotesSave();
  });
  $('#np-title').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); edit.focus(); } });
  // escreve no ponto do cursor (se o cursor não está no texto, vai pro fim da página)
  function inserirNoTexto(html) {
    const s = document.getSelection();
    if (!s.rangeCount || !edit.contains(s.anchorNode)) {
      edit.focus();
      const r = document.createRange(); r.selectNodeContents(edit); r.collapse(false);
      s.removeAllRanges(); s.addRange(r);
    }
    document.execCommand('insertHTML', false, html);
    scheduleNotesSave();
  }
  $('#nt-data').addEventListener('click', () => inserirNoTexto(`<b>${hojeBR()}</b>&nbsp;— `));
  $('#nt-modelo').addEventListener('click', () => {
    const s = document.getSelection();
    const guardado = s.rangeCount && edit.contains(s.anchorNode) ? s.getRangeAt(0).cloneRange() : null;
    escolherModelo('Inserir modelo nesta página', (m) => {
      if (guardado) { edit.focus(); s.removeAllRanges(); s.addRange(guardado); }
      inserirNoTexto(modeloHTML(m));
    }, true);
  });
  // ---------- carregar .txt: cada arquivo vira uma página, com o nome dele no título ----------
  // Sem limite de tamanho: o que manda é o espaço do navegador. Grava antes de mostrar; se não couber, nada muda.
  const FOLGA = 100000; // letras que têm que sobrar livres, pra ficha continuar salvando depois
  function lerTxt(buf) {
    const b = new Uint8Array(buf);
    let t;
    if (b[0] === 0xff && b[1] === 0xfe) t = new TextDecoder('utf-16le').decode(b);
    else if (b[0] === 0xfe && b[1] === 0xff) t = new TextDecoder('utf-16be').decode(b);
    else { try { t = new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { t = new TextDecoder('windows-1252').decode(b); } } // Bloco de Notas antigo
    if (t.includes('\0')) throw new Error('não é um arquivo de texto');
    if (!t.trim()) throw new Error('está vazio');
    return t;
  }
  // texto puro → um <div> por linha; nada do arquivo vira HTML, e os espaços do começo e os repetidos continuam
  const txtHTML = (t) => t.replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n').map((l) => {
    const s = l.replace(/\t/g, '    ').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/^ | (?= )/g, '&nbsp;');
    return `<div>${s.trim() ? s : '<br>'}</div>`;
  }).join('');
  const paginaVazia = (p) => !(p.title || '').trim() && !(p.imgs || []).length && !/[^\s]/.test((p.html || '').replace(/<[^>]*>|&nbsp;/g, ''));
  function gravarCom(novas) {
    snapshot();
    // a página aberta em branco é aproveitada; senão, entram no fim
    const pages = paginaVazia(nPages[nCur]) ? [...nPages.slice(0, nCur), ...novas, ...nPages.slice(nCur + 1)] : [...nPages, ...novas];
    return { pages, cur: pages.indexOf(novas[0]) };
  }
  function avisoTxt(linhas) {
    const box = el('div', 'jn-vazio');
    for (const l of linhas) { const d = el('div'); d.textContent = l; box.append(d); }
    janela('Abrir .txt', box);
  }
  $('#nt-txt').addEventListener('click', () => $('#notes-txt').click());
  $('#notes-txt').addEventListener('change', async (e) => {
    const arquivos = [...e.target.files];
    e.target.value = '';
    const novas = [], erros = [];
    for (const f of arquivos) {
      try { novas.push({ html: txtHTML(lerTxt(await f.arrayBuffer())), imgs: [], title: f.name.replace(/\.txt$/i, '').trim().slice(0, 60) }); }
      catch (x) { erros.push(`${f.name}: ${/^(não é|está)/.test(x.message) ? x.message : 'não deu pra ler'}.`); }
    }
    if (novas.length && !window.__gravandoBackup) {
      const antes = localStorage.getItem(NOTES_KEY), teste = `${NOTES_KEY}-folga`;
      try {
        localStorage.setItem(NOTES_KEY, JSON.stringify(gravarCom(novas)));
        localStorage.setItem(teste, 'x'.repeat(FOLGA));
        T().trocar(() => { const r = gravarCom(novas); nPages = r.pages; renderPage(r.cur); });
      } catch {
        if (antes === null) localStorage.removeItem(NOTES_KEY); else localStorage.setItem(NOTES_KEY, antes);
        erros.push(novas.length > 1 ? 'Os arquivos não cabem no espaço que sobrou neste navegador. Nenhum entrou, e suas anotações continuam como estavam.'
          : 'O arquivo não cabe no espaço que sobrou neste navegador. Ele não entrou, e suas anotações continuam como estavam.');
      } finally { localStorage.removeItem(teste); }
    }
    if (erros.length) avisoTxt(erros);
  });
  // busca em todas as páginas (sem acento, sem maiúscula)
  const semAcento = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  $('#nt-busca').addEventListener('click', () => {
    snapshot();
    const box = el('div'); box.style.cssText = 'display:flex;flex-direction:column;gap:8px';
    const q = el('input', 'jn-q'); q.type = 'search'; q.placeholder = 'Nome, lugar, gig…'; q.setAttribute('aria-label', 'Buscar nas anotações');
    const res = el('div'); res.style.cssText = 'display:flex;flex-direction:column;gap:6px';
    box.append(q, res);
    const j = janela('Buscar nas anotações', box);
    const tmp = document.createElement('div');
    const textos = nPages.map((p) => { tmp.innerHTML = notaLimpa(p.html); return `${p.title || ''}
${tmp.innerText || tmp.textContent || ''}`; });
    const busca = () => {
      const termo = semAcento(q.value.trim());
      res.replaceChildren();
      if (termo.length < 2) { res.append(el('div', 'jn-vazio', 'Digita pelo menos 2 letras.')); return; }
      let n = 0;
      textos.forEach((t, k) => {
        const plano = semAcento(t); const at = plano.indexOf(termo);
        if (at < 0) return;
        n++;
        const b = el('button', 'jn-res'); b.type = 'button';
        const tt = el('b'); tt.textContent = `Página ${k + 1} · ${nPages[k].title || 'Sem título'}`;
        b.append(tt);
        const ini = Math.max(0, at - 40), fim = Math.min(t.length, at + termo.length + 60);
        const sp = el('span');
        sp.append((ini ? '…' : '') + t.slice(ini, at).replace(/\s+/g, ' '));
        const mk = el('mark'); mk.textContent = t.slice(at, at + termo.length);
        sp.append(mk);
        sp.append(t.slice(at + termo.length, fim).replace(/\s+/g, ' ') + (fim < t.length ? '…' : ''));
        b.append(sp);
        b.addEventListener('click', () => { j.fechar(); gotoPage(k, () => T().marcar(q.value.trim())); });
        res.append(b);
      });
      if (!n) res.append(el('div', 'jn-vazio', 'Nada encontrado, choom.'));
    };
    q.addEventListener('input', busca);
    q.addEventListener('keydown', (e) => e.stopPropagation());
    busca(); q.focus();
  });
  $('#np-del').addEventListener('click', async () => {
    if (nPages.length <= 1) return;
    if (!(await confirmar(`Apagar a página ${nCur + 1} das anotações? Isso não tem volta.`))) return;
    T().apagar(() => {
      nPages.splice(nCur, 1);
      renderPage(Math.min(nCur, nPages.length - 1));
    });
  });

  // --- formatação (pointerdown com preventDefault mantém a seleção do texto) ---
  try { document.execCommand('styleWithCSS', false, true); } catch { /* ok */ }
  for (const b of document.querySelectorAll('#tm-fmt button, .tm-acoes button')) {
    b.addEventListener('pointerdown', (e) => e.preventDefault());
  }
  for (const b of document.querySelectorAll('#tm-fmt .fmt')) {
    b.addEventListener('click', () => { document.execCommand(b.dataset.cmd, false, null); scheduleNotesSave(); });
  }
  $('#nt-big').addEventListener('click', () => { document.execCommand('fontSize', false, '7'); scheduleNotesSave(); });
  $('#nt-small').addEventListener('click', () => { document.execCommand('fontSize', false, '3'); scheduleNotesSave(); });
  $('#nt-c1').addEventListener('click', () => { document.execCommand('foreColor', false, '#4de1ff'); scheduleNotesSave(); });
  $('#nt-c2').addEventListener('click', () => { document.execCommand('foreColor', false, corDaFicha()); scheduleNotesSave(); });
  $('#nt-clearfmt').addEventListener('click', () => { document.execCommand('removeFormat', false, null); scheduleNotesSave(); });
  edit.addEventListener('input', () => {
    // a primeira linha digitada numa página vazia entra solta: vira parágrafo sem tirar o cursor do lugar
    // (com cor na caneta, ela entra dentro de um <span> solto)
    if ([...edit.childNodes].some((n) => n.textContent && (n.nodeType === 3 || !BLOCO.test(n.tagName)))) {
      const s = document.getSelection(), no = s.anchorNode, pos = s.anchorOffset;
      emBlocos();
      if (no && edit.contains(no)) { try { s.collapse(no, pos); } catch { /* ok */ } }
    }
    if (vaos.firstChild) arrumarJa();
    statusBar();
    scheduleNotesSave();
  });
  edit.addEventListener('keydown', (e) => { e.stopPropagation(); });

  // --- colar: o texto entra limpo (colar.js); imagem copiada vira imagem da página ---
  let copiado = null; // o que saiu daqui volta com as cores da caneta
  const semEspaco = (t) => t.replace(/\s+/g, '');
  for (const t of ['copy', 'cut']) edit.addEventListener(t, () => { copiado = semEspaco(String(document.getSelection())); }, true);
  edit.addEventListener('paste', (e) => {
    const d = e.clipboardData;
    if (!d) return;
    const html = d.getData('text/html'), txt = d.getData('text/plain'), fotos = [...d.files].filter((f) => f.type.startsWith('image/'));
    if (!html && !txt && !fotos.length) return;
    e.preventDefault();
    if (fotos.length && !txt.trim()) { fotos.forEach(receberImagem); return; }
    const limpo = html ? notaColada(html, !!copiado && semEspaco(txt) === copiado) : textoColado(txt);
    colarLinhas(limpo || textoColado(txt));
  });
  function colarLinhas(html) {
    const caixa = el('div', '', html), s = document.getSelection();
    if (!caixa.firstChild) return;
    const uma = caixa.childNodes.length === 1 && caixa.firstChild.tagName === 'DIV'; // um pedaço de frase entra no meio da linha
    // numa linha vazia (<div>), o navegador poria as linhas novas dentro dela; num <p> vazio, elas entram no lugar dele. Assim o Ctrl+Z desfaz
    let l = s.anchorNode;
    while (l && l !== edit && l.parentNode !== edit) l = l.parentNode;
    if (!uma && s.isCollapsed && l && l !== edit && l.tagName === 'DIV' && !l.textContent) document.execCommand('formatBlock', false, 'p');
    document.execCommand('insertHTML', false, uma ? caixa.firstChild.innerHTML : html);
    // se mesmo assim ficaram linhas dentro de linha, cada uma volta a ser uma linha da página
    if (!uma && [...edit.children].some((x) => x.tagName === 'DIV' && x.querySelector(':scope > div, :scope > ul, :scope > ol'))) {
      const no = s.anchorNode, pos = s.anchorOffset;
      for (const x of [...edit.children]) if (x.tagName === 'DIV' && x.querySelector(':scope > div, :scope > ul, :scope > ol')) x.replaceWith(...x.childNodes);
      emBlocos();
      if (no && no !== edit && edit.contains(no)) { try { s.collapse(no, pos); } catch { /* ok */ } }
    }
    statusBar();
    scheduleNotesSave();
  }

  // --- imagens (movem livremente pela página; imagens.js abre o espaço no texto) ---
  const scaleF = () => {
    const r = pad.getBoundingClientRect();
    return pad.clientWidth ? r.width / pad.clientWidth : 1;
  };

  $('#nt-img').addEventListener('click', () => $('#notes-file').click());
  $('#notes-file').addEventListener('change', (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (f) receberImagem(f);
  });
  function receberImagem(f) {
    const rd = new FileReader();
    rd.onload = () => {
      const im = new Image();
      im.onload = () => {
        const max = 700; const k = Math.min(1, max / Math.max(im.width, im.height));
        let src = rd.result;
        if (k < 1) {
          const c2 = document.createElement('canvas');
          c2.width = Math.round(im.width * k); c2.height = Math.round(im.height * k);
          c2.getContext('2d').drawImage(im, 0, 0, c2.width, c2.height);
          src = c2.toDataURL('image/jpeg', 0.82);
        }
        addImg(src);
        scheduleNotesSave();
      };
      im.src = rd.result;
    };
    rd.readAsDataURL(f);
  }

  const vaos = el('div', 'tm-vaos'); vaos.setAttribute('aria-hidden', 'true');
  edit.before(vaos);
  const textoDosLados = ladosDaImagem(pad, edit, vaos);
  function medidas() {
    const c = getComputedStyle(edit);
    return { larg: pad.clientWidth, gut: parseFloat(c.paddingLeft), dir: parseFloat(c.paddingRight), letra: parseFloat(c.fontSize), lista: edit.querySelector('li') ? parseFloat(c.fontSize) * 1.3 : 0 };
  }
  // põe cada imagem no lugar e abre o espaço dela no texto (com a página escondida não dá pra medir: fica pra quando abrir)
  let largura = 0;
  function arrumar() {
    if (!pad.clientWidth) return;
    const m = medidas(), ws = [...pad.querySelectorAll('.nimg')];
    largura = m.larg;
    for (const w of ws) {
      const l = lugarDaImagem(w.dados, m);
      w.lugar = l;
      w.style.left = `${l.x}px`; w.style.top = `${l.y}px`; w.style.width = `${l.w}px`;
    }
    textoDosLados.arrumar(ws.map((w) => ({ ...w.lugar, h: w.offsetHeight, modo: w.dados.modo })), m);
  }
  let quadro = 0;
  const arrumarJa = () => { quadro = quadro || requestAnimationFrame(() => { quadro = 0; arrumar(); }); };
  new ResizeObserver(() => { if (pad.clientWidth && pad.clientWidth !== largura) arrumarJa(); }).observe(pad);

  // a cópia que anda com o mouse: fica por cima da página e cortada nela, então não cria barra de rolagem nem mexe no texto
  function copiaDaImagem(w) {
    const cx = el('div', 'tm-copia'), img = w.querySelector('img').cloneNode();
    cx.setAttribute('aria-hidden', 'true');
    cx.style.cssText = `left:${pad.offsetLeft}px;top:${pad.offsetTop}px;width:${pad.clientWidth}px;height:${pad.clientHeight}px`;
    img.style.cssText = `left:${w.offsetLeft - pad.scrollLeft + 2}px;top:${w.offsetTop - pad.scrollTop + 2}px;width:${w.offsetWidth - 4}px`;
    cx.append(img); $('#tm-tela').append(cx);
    return { cx, img };
  }
  // Ctrl+Z logo depois de arrastar volta a imagem; escrever, trocar de página ou clicar fora daqui encerra isso
  let movidas = [];
  edit.addEventListener('beforeinput', () => { movidas = []; });
  document.addEventListener('pointerdown', (e) => { if (!$('#tm-tela').contains(e.target)) movidas = []; }, true);
  document.addEventListener('keydown', (e) => {
    if (!movidas.length || !pad.offsetParent || !(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'z' || e.target === $('#np-title')) return;
    const { w, ...antes } = movidas.pop();
    if (!w.isConnected) return;
    e.preventDefault(); e.stopPropagation();
    Object.assign(w.dados, antes);
    arrumar(); scheduleNotesSave();
  }, true);

  function addImg(src, pos) {
    const w = el('div', 'bimg nimg');
    const im = el('img'); im.src = src; im.alt = 'Imagem das anotações'; im.draggable = false;
    const del = el('button', 'bdel', '<i class="ic ic-remover" aria-hidden="true"></i>'); del.type = 'button'; del.title = 'Remover imagem';
    const men = el('button', 'nimg-menu'); men.type = 'button'; men.title = 'Arrumar o texto em volta'; men.setAttribute('aria-label', 'Arrumar o texto em volta da imagem'); men.setAttribute('aria-haspopup', 'menu');
    const rsz = el('span', 'brsz');
    w.append(im, men, del, rsz);
    const n = pad.querySelectorAll('.nimg').length, m = medidas(), estreita = m.larg && m.larg < 1100;
    w.dados = pos ? { ...pos, modo: modoImg(pos.modo) } : {
      src, modo: '', x: estreita ? m.gut + (n % 6) * 12 : 640 + (n % 6) * 50, y: pad.scrollTop + (estreita ? 40 : 120) + (n % 6) * (estreita ? 20 : 50),
      w: estreita ? Math.round((m.larg - m.gut - m.dir) * 0.6) : 460
    };
    const d = w.dados;
    im.addEventListener('load', () => { d.prop = im.naturalHeight / im.naturalWidth; if (d.modo) arrumarJa(); });
    pad.append(w);
    arrumar();

    function escolher(modo) {
      const med = medidas(), util = med.larg - med.gut - med.dir;
      d.x = w.lugar.x; d.y = w.lugar.y;
      d.modo = modo;
      if (modo && util - Math.min(d.w, util) - FOLGA_IMG < Math.max(med.letra * 8, util * 0.25)) d.w = Math.round(util * 0.45); // tomava a linha toda: encolhe pra caber texto do lado
      arrumar();
      scheduleNotesSave();
    }
    const abrirMenu = (x, y) => menuImg.abrir($('#tm-tela'), x, y, d.modo, escolher, men);
    men.addEventListener('click', () => { const r = men.getBoundingClientRect(); abrirMenu(r.left, r.bottom + 4); });
    del.addEventListener('click', () => { w.remove(); arrumar(); scheduleNotesSave(); });
    // botão direito (arrastar com ele move a folha com zoom, nucleo/nitidez.js: aí não é clique)
    let direito = null;
    w.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (e.pointerType === 'touch' || e.pointerType === 'pen') return; // no toque quem abre é o dedo parado
      if (direito && Math.hypot(e.clientX - direito[0], e.clientY - direito[1]) > 6) return;
      abrirMenu(e.clientX, e.clientY);
    });
    w.addEventListener('pointerdown', (e) => {
      direito = e.button === 2 ? [e.clientX, e.clientY] : null;
      if (e.target === del || e.target === rsz || e.target === men) return;
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      e.preventDefault();
      const sx = e.clientX, sy = e.clientY, ox = w.lugar.x, oy = w.lugar.y, s = scaleF(), rolou = pad.scrollTop;
      let copia = null; // enquanto arrasta, só uma cópia transparente anda; a imagem e o texto vão pro lugar ao soltar
      const parado = e.pointerType === 'mouse' ? 0 : setTimeout(() => { fim(); abrirMenu(sx, sy); }, 550);
      w.setPointerCapture(e.pointerId);
      const mv = (ev) => {
        const dx = ev.clientX - sx, dy = ev.clientY - sy;
        if (!copia && Math.hypot(dx, dy) < (parado ? 8 : 2)) return;
        clearTimeout(parado);
        copia = copia || copiaDaImagem(w);
        copia.img.style.transform = `translate(${dx / s}px,${dy / s}px)`;
        copia.cx.classList.toggle('fora', !dentro(ev));
      };
      const dentro = (ev) => { const r = pad.getBoundingClientRect(); return ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom; };
      const esc = (ev) => { if (ev.key === 'Escape' && copia) { ev.preventDefault(); ev.stopPropagation(); fim(); } };
      function fim(ev) {
        clearTimeout(parado);
        for (const [t, f] of [['pointermove', mv], ['pointerup', fim], ['pointercancel', fim]]) w.removeEventListener(t, f);
        document.removeEventListener('keydown', esc, true);
        if (!copia) return;
        copia.cx.remove();
        if (!ev || ev.type !== 'pointerup' || !dentro(ev)) return; // Esc, soltar fora da página ou o aparelho interrompeu: fica como estava
        movidas.push({ w, x: d.x, y: d.y, modo: d.modo });
        w.style.zIndex = ++topZ;
        d.x = ox + (ev.clientX - sx) / s; d.y = oy + (ev.clientY - sy) / s + pad.scrollTop - rolou;
        // de um lado só: vale o lado em que a imagem foi solta
        if (d.modo === 'esq' || d.modo === 'dir') { const med = medidas(); d.modo = d.x + w.lugar.w / 2 < (med.gut + med.larg - med.dir) / 2 ? 'esq' : 'dir'; }
        arrumar();
        if (d.modo) { d.x = w.lugar.x; d.y = w.lugar.y; }
        scheduleNotesSave();
      }
      w.addEventListener('pointermove', mv);
      w.addEventListener('pointerup', fim);
      w.addEventListener('pointercancel', fim);
      document.addEventListener('keydown', esc, true);
    });
    rsz.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      const s = scaleF();
      const sx = e.clientX, ow = w.lugar.w;
      rsz.setPointerCapture(e.pointerId);
      const mv = (ev) => { d.w = Math.max(modoImg(d.modo) ? 60 : 100, ow + (ev.clientX - sx) / s); arrumarJa(); };
      const up = () => {
        rsz.removeEventListener('pointermove', mv);
        rsz.removeEventListener('pointerup', up);
        rsz.removeEventListener('pointercancel', up);
        arrumar();
        scheduleNotesSave();
      };
      rsz.addEventListener('pointermove', mv);
      rsz.addEventListener('pointerup', up);
      rsz.addEventListener('pointercancel', up);
    });
  }

  window.__clearNotes = () => {
    nPages = [{ html: '', imgs: [] }];
    nCur = 0;
    localStorage.removeItem(NOTES_KEY);
    renderPage(0);
  };
  window.__notesPages = () => { snapshot(); return nPages; };
  window.__notesData = () => { snapshot(); persist(); return { cur: nCur, pages: nPages }; };

  renderPage(nCur);
}

setupNotes();

/* ================= anotações: a cor da caneta =================
   A fileira de cores do terminal (#tm-pen), sempre à vista. A cor marcada é a que escreve: vale pro que for digitado
   dali em diante, em qualquer linha ou página, até trocar (fica em 'sk-caneta', neste navegador). Com texto
   selecionado, tocar numa cor pinta só o selecionado e a caneta continua como estava.
   O último botão abre o círculo cromático: ângulo = matiz, distância do meio = saturação, e a barra embaixo é o brilho.
   A cor entra no texto como style="color: rgb(…)" (execCommand), então salva, vai no backup e passa pelo limparHtml. */
(() => {
  const edit = $('#npedit'), fila = $('#tm-pen'), roda = $('#tm-roda');
  if (!edit || !fila || !roda) return;
  const GUARDA = 'sk-caneta';
  // o que se grava é sempre a cor clara, a do terminal escuro; no modo claro ela só aparece mais escura (tema-claro.css)
  const CORES = [['normal', 'Normal', 'var(--tm-tx)'], ['ficha', 'Cor da ficha', 'var(--hud)'], ['#4de1ff', 'Ciano'], ['#7aa8ff', 'Azul'],
    ['#7cff6b', 'Verde'], ['#ffd23f', 'Amarelo'], ['#ff9b4a', 'Laranja'], ['#ff7ac8', 'Rosa'], ['#c39bff', 'Roxo']];
  const pronta = (v) => CORES.some(([c]) => c === v);
  let caneta = 'normal';
  try { const g = localStorage.getItem(GUARDA); if (pronta(g) || /^#[0-9a-f]{6}$/.test(g || '')) caneta = g; } catch { /* ok */ }

  // ---------- contas de cor ----------
  const px = document.createElement('canvas'); px.width = px.height = 1;
  const ctx = px.getContext('2d', { willReadFrequently: true });
  const lidas = {};
  // qualquer cor do CSS (inclusive oklch) → [r, g, b]
  function rgbDe(css) {
    if (!lidas[css]) { ctx.fillStyle = '#000'; ctx.fillStyle = css; ctx.fillRect(0, 0, 1, 1); lidas[css] = [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3); }
    return lidas[css];
  }
  const hexDe = (rgb) => `#${rgb.map((n) => Math.round(n).toString(16).padStart(2, '0')).join('')}`;
  const perto = (a, b) => a.every((n, i) => Math.abs(n - b[i]) <= 3);
  function hsvRgb(h, s, v) { return [5, 3, 1].map((n) => { const k = (n + h / 60) % 6; return 255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))); }); }
  function rgbHsv([r, g, b]) {
    const M = Math.max(r, g, b), d = M - Math.min(r, g, b);
    const h = !d ? 0 : M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [h * 60, M ? d / M : 0, M / 255];
  }

  // ---------- a fileira ----------
  const botoes = CORES.map(([v, nome, css]) => {
    const b = el('button', 'tm-pc'); b.type = 'button'; b.title = nome; b.setAttribute('aria-label', nome); b.dataset.cor = v;
    b.style.setProperty('--c', css || v);
    b.addEventListener('click', () => { abrirRoda(false); escolher(v); });
    return b;
  });
  const bRoda = el('button', 'tm-pc tm-pc-roda'); bRoda.type = 'button'; bRoda.title = 'Escolher no círculo cromático';
  bRoda.setAttribute('aria-label', 'Escolher no círculo cromático'); bRoda.setAttribute('aria-expanded', 'false');
  bRoda.append(el('i'));
  bRoda.addEventListener('click', () => abrirRoda(roda.hidden));
  fila.append(...botoes, bRoda);
  // tocar na fileira não tira o cursor (nem a seleção) do texto
  fila.addEventListener('pointerdown', (e) => e.preventDefault());

  // a cor de verdade: a normal e a da ficha saem do CSS (a da ficha acompanha a cor do site)
  const corDa = (v) => rgbDe(pronta(v) ? getComputedStyle(botoes[CORES.findIndex(([c]) => c === v)]).backgroundColor : v);
  function mostrar() {
    for (const b of botoes) { const on = b.dataset.cor === caneta; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }
    const livre = !pronta(caneta);
    bRoda.classList.toggle('on', livre); bRoda.setAttribute('aria-pressed', String(livre));
    if (livre) bRoda.style.setProperty('--c', caneta);
  }

  // ---------- escrever com a cor ----------
  const noTexto = () => {
    const s = document.getSelection();
    return document.activeElement === edit && s.rangeCount && edit.contains(s.anchorNode) && edit.contains(s.focusNode) ? s : null;
  };
  const pintar = (v) => document.execCommand('foreColor', false, hexDe(corDa(v)));
  function escolher(v) {
    const s = noTexto();
    if (s && !s.isCollapsed) { pintar(v); return; }
    caneta = v;
    try { localStorage.setItem(GUARDA, v); } catch { /* sem espaço: vale só até recarregar */ }
    mostrar();
    if (s) pintar(v);
  }
  // o cursor está no meio de uma palavra: é correção, a letra nova fica da cor da palavra
  function noMeio(s) {
    const n = s.anchorNode, o = s.anchorOffset, letra = /[\p{L}\p{N}]/u;
    return n.nodeType === 3 && o > 0 && letra.test(n.data[o - 1]) && letra.test(n.data[o] || '');
  }
  function corEscrita(no) {
    for (let e = no.nodeType === 1 ? no : no.parentElement; e && e !== edit; e = e.parentElement) if (e.style.color || e.hasAttribute('color')) return true;
    return false;
  }
  // o cursor mudou de lugar: o navegador esquece a cor escolhida, então ela é posta de novo
  let digitando = false, compondo = false;
  function firmar() {
    const s = noTexto();
    if (!s || !s.isCollapsed || compondo || noMeio(s)) return;
    if (caneta === 'normal' && !corEscrita(s.anchorNode)) return; // texto comum não precisa de cor escrita nele
    if (!perto(rgbDe(document.queryCommandValue('foreColor') || '#000'), corDa(caneta))) pintar(caneta);
  }
  edit.addEventListener('compositionstart', () => { compondo = true; });
  edit.addEventListener('compositionend', () => { compondo = false; });
  edit.addEventListener('input', (e) => { digitando = /^(insertText|insertCompositionText|delete)/.test(e.inputType || ''); });
  for (const t of ['keydown', 'pointerdown']) edit.addEventListener(t, () => { digitando = false; }, true);
  document.addEventListener('selectionchange', () => {
    // quem mexeu no cursor foi a digitação: a letra seguinte continua na mesma cor (menos se a linha ficou vazia)
    if (digitando) { digitando = false; const n = document.getSelection().anchorNode; if (n && n.nodeType === 3 && n.data) return; }
    firmar();
  });
  edit.addEventListener('focus', () => setTimeout(firmar, 0));

  // ---------- o círculo cromático ----------
  const disco = roda.querySelector('.tm-disco'), brilho = roda.querySelector('.tm-brilho'), amostra = roda.querySelector('.tm-amostra');
  let hsv = [190, 0.7, 1];
  function desenhar() {
    const [h, s, v] = hsv, a = h * Math.PI / 180, cor = hexDe(hsvRgb(h, s, v));
    disco.style.setProperty('--px', `${50 + Math.sin(a) * s * 50}%`); disco.style.setProperty('--py', `${50 - Math.cos(a) * s * 50}%`);
    disco.style.setProperty('--escuro', String(1 - v));
    brilho.style.setProperty('--px', `${v * 100}%`); brilho.style.setProperty('--cheia', hexDe(hsvRgb(h, s, 1)));
    amostra.style.setProperty('--c', cor); amostra.lastElementChild.textContent = cor;
    disco.setAttribute('aria-valuenow', String(Math.round(h))); disco.setAttribute('aria-valuetext', cor);
    brilho.setAttribute('aria-valuenow', String(Math.round(v * 100)));
    return cor;
  }
  function abrirRoda(sim) {
    if (sim === !roda.hidden) return;
    roda.hidden = !sim;
    bRoda.setAttribute('aria-expanded', String(sim));
    if (!sim) return;
    if (!pronta(caneta)) hsv = rgbHsv(rgbDe(caneta));
    desenhar();
    // logo abaixo da fileira, com a borda direita na do botão (no celular o CSS encosta nos dois lados)
    const t = roda.offsetParent, tr = t.getBoundingClientRect(), r = bRoda.getBoundingClientRect(), k = tr.width / t.offsetWidth;
    roda.style.top = `${Math.max(8, Math.min((r.bottom - tr.top) / k + 10, t.offsetHeight - roda.offsetHeight - 10))}px`;
    roda.style.left = `${Math.max(10, Math.min((r.right - tr.left) / k - roda.offsetWidth, t.offsetWidth - roda.offsetWidth - 10))}px`;
  }
  // arrastar no disco ou na barra: mostra na hora, e a cor vale ao soltar
  function arrastar(alvo, ler) {
    alvo.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      e.preventDefault(); // o cursor fica no texto
      alvo.setPointerCapture(e.pointerId);
      const mv = (ev) => { const r = alvo.getBoundingClientRect(); ler((ev.clientX - r.left) / r.width, (ev.clientY - r.top) / r.height); desenhar(); };
      const fim = () => { for (const [t, f] of [['pointermove', mv], ['pointerup', up], ['pointercancel', fim]]) alvo.removeEventListener(t, f); };
      const up = (ev) => { mv(ev); fim(); escolher(desenhar()); };
      alvo.addEventListener('pointermove', mv); alvo.addEventListener('pointerup', up); alvo.addEventListener('pointercancel', fim);
      mv(e);
    });
  }
  arrastar(disco, (x, y) => {
    const dx = x * 2 - 1, dy = y * 2 - 1;
    hsv[0] = (Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360; hsv[1] = Math.min(1, Math.hypot(dx, dy));
  });
  arrastar(brilho, (x) => { hsv[2] = Math.max(0, Math.min(1, x)); });
  // pelo teclado: setas no disco (matiz e saturação) e na barra (brilho)
  const teclas = (alvo, i, passo, j, passo2) => alvo.addEventListener('keydown', (e) => {
    const d = { ArrowRight: [i, passo], ArrowLeft: [i, -passo], ArrowUp: [j, passo2], ArrowDown: [j, -passo2] }[e.key];
    if (!d) return;
    e.preventDefault(); e.stopPropagation();
    hsv[d[0]] = d[0] ? Math.max(0, Math.min(1, hsv[d[0]] + d[1])) : (hsv[0] + d[1] + 360) % 360;
    escolher(desenhar());
  });
  teclas(disco, 0, 5, 1, 0.05); teclas(brilho, 2, 0.05, 2, 0.05);
  document.addEventListener('pointerdown', (e) => { if (!roda.hidden && !roda.contains(e.target) && !fila.contains(e.target)) abrirRoda(false); }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !roda.hidden) { e.stopPropagation(); abrirRoda(false); } }, true);
  addEventListener('sk:pagina', () => abrirRoda(false));

  mostrar();
})();
/* ================= leitor de livros: barra e painel que somem e se montam em cubos =================
   efeitoCubos(el, some, op): o elemento é dividido numa grade de quadradinhos (quase quadrados). Sumindo, numa
   varredura (com um pouco de sorte) cada quadradinho sai do elemento e vira um cubo que voa e some; montando,
   os cubos chegam espalhados e cada um que encaixa devolve aquele pedaço. O elemento só é recortado
   (clip-path: path() com um retângulo por quadradinho no lugar); os cubos vão num <canvas> por cima, leve
   mesmo com centenas. Quem chama já mudou o estado (classes, cliques); o efeito é só visual e, durante ele,
   op.classe mantém o elemento visível. Pra quem pede menos movimento, nada de cubos.
   Usos: as barras de cima e de baixo (tocar na página esconde/mostra) e o painel de livros/páginas salvas/busca. */
(() => {
  const ativos = new Map(); // elemento → { raf, fim() }

  const corDe = (expr, ref) => {
    const s = document.createElement('i'); s.style.color = expr; s.style.display = 'none';
    ref.append(s); const c = getComputedStyle(s).color; s.remove(); return c;
  };

  // grade: quadradinhos de ~16–34px (maiores em elemento grande, pra não passar de umas 350 peças)
  function grade(r, op) {
    const lado = Math.max(16, Math.min(34, Math.sqrt((r.width * r.height) / 340)));
    const linhas = Math.max(2, Math.round(r.height / lado)), th = r.height / linhas;
    const cols = Math.max(2, Math.round(r.width / th)), tw = r.width / cols;
    const ts = [];
    for (let l = 0; l < linhas; l++) {
      for (let c = 0; c < cols; c++) {
        const [a, b] = op.eixo === 'y' ? [l / linhas, c / cols] : [c / cols, l / linhas];
        const ordem = Math.min(1, Math.max(0, a * 0.78 + b * 0.06 + Math.random() * 0.16));
        ts.push({ x: c * tw, y: l * th, w: tw, h: th, ordem, dentro: true, giro: (Math.random() * 2 - 1) * 5, cor2: Math.random() < 0.12,
          sai: op.sai(), vem: op.vem() });
      }
    }
    return ts;
  }
  const n2 = (v) => Math.round(v * 100) / 100;
  function recortar(el, ts) {
    const d = ts.filter((t) => t.dentro).map((t) => `M${n2(t.x)} ${n2(t.y)}h${n2(t.w)}v${n2(t.h)}h${n2(-t.w)}Z`).join('');
    el.style.clipPath = `path('${d || 'M0 0Z'}')`;
  }
  function tela() {
    const c = document.createElement('canvas');
    c.className = 'lv-cubos'; c.setAttribute('aria-hidden', 'true');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(innerWidth * dpr); c.height = Math.round(innerHeight * dpr);
    document.body.append(c);
    const ctx = c.getContext('2d'); ctx.scale(dpr, dpr);
    return { c, ctx };
  }
  // um cubo em perspectiva simples: frente preta com borda na cor do site, topo na cor (às vezes na de
  // destaque) e lado na cor escurecida
  function cubo(ctx, cx, cy, s, giro, alfa, cores, cor2) {
    if (alfa <= 0.01 || s < 0.5) return;
    const m = s / 2, d = s * 0.28;
    ctx.save(); ctx.globalAlpha = alfa; ctx.translate(cx, cy); ctx.rotate(giro);
    ctx.fillStyle = cor2 ? cores.acc2 : cores.red;
    ctx.beginPath(); ctx.moveTo(-m, -m); ctx.lineTo(-m + d, -m - d); ctx.lineTo(m + d, -m - d); ctx.lineTo(m, -m); ctx.closePath(); ctx.fill();
    ctx.fillStyle = cores.red;
    ctx.beginPath(); ctx.moveTo(m, -m); ctx.lineTo(m + d, -m - d); ctx.lineTo(m + d, m - d); ctx.lineTo(m, m); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fill();
    ctx.fillStyle = '#0d0d0d'; ctx.fillRect(-m, -m, s, s);
    ctx.strokeStyle = cores.red; ctx.lineWidth = Math.max(1, s / 12); ctx.strokeRect(-m, -m, s, s);
    ctx.restore();
  }

  function pararCubos(el) {
    const a = ativos.get(el); if (!a) return;
    ativos.delete(el); cancelAnimationFrame(a.raf); a.fim();
  }
  function efeitoCubos(el, some, op) {
    pararCubos(el);
    if (!document.body.classList.contains('reading') || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    el.classList.add(op.classe); // visível durante o efeito (mesmo já "fechado")
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) { el.classList.remove(op.classe); return; }
    const ts = grade(r, op);
    const cores = { red: corDe('var(--red)', el), acc2: corDe('var(--acc2, #fcee0a)', el) };
    const { c, ctx } = tela();
    if (!some) ts.forEach((t) => { t.dentro = false; });
    recortar(el, ts);
    const spread = op.spread || 260, voo = some ? 420 : 340, ini = performance.now();
    // no fim volta tudo sem transição (senão o elemento inteiro piscaria sumindo de novo)
    const fim = () => { c.remove(); el.style.transition = 'none'; el.classList.remove(op.classe); el.style.clipPath = ''; void el.offsetWidth; el.style.transition = ''; };
    const quadro = (agora) => {
      const t = agora - ini;
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      let mudou = false;
      for (const q of ts) {
        const k = (t - q.ordem * spread) / voo;
        const cx = r.left + q.x + q.w / 2, cy = r.top + q.y + q.h / 2, s = Math.min(q.w, q.h) * 0.92;
        if (some) {
          if (k < 0) continue;
          if (q.dentro) { q.dentro = false; mudou = true; }
          if (k >= 1) continue;
          const tt = k * voo / 1000; // segundos de voo: impulso, gravidade e encolhendo
          cubo(ctx, cx + q.sai[0] * tt, cy + q.sai[1] * tt + 750 * tt * tt, s * (1 - 0.55 * k), q.giro * tt, 1 - k * k, cores, q.cor2);
        } else {
          if (k >= 1) { if (!q.dentro) { q.dentro = true; mudou = true; } continue; }
          if (k < 0) continue;
          const e = 1 - Math.pow(1 - k, 3); // chega freando
          cubo(ctx, cx + q.vem[0] * (1 - e), cy + q.vem[1] * (1 - e), s * (0.35 + 0.65 * e), q.giro * 0.25 * (1 - e), Math.min(1, k * 2.2), cores, q.cor2);
        }
      }
      if (mudou) recortar(el, ts);
      const a = ativos.get(el);
      if (!a) return;
      if (t < spread + voo + 20) a.raf = requestAnimationFrame(quadro);
      else pararCubos(el);
    };
    ativos.set(el, { fim, raf: requestAnimationFrame(quadro) });
  }
  const sorte = (a, b) => a + Math.random() * (b - a);

  // barras de cima e de baixo: somem da esquerda pra direita (cada pedaço pula e cai); volta subindo de baixo, espalhada
  function alternarBarraLeitura(mostrar) {
    const bars = [...document.querySelectorAll('.lvbar')]; if (!bars.length) return;
    bars.forEach(pararCubos);
    const some = mostrar === undefined ? !bars[0].classList.contains('oculta') : !mostrar;
    if (some === bars[0].classList.contains('oculta')) return;
    document.body.classList.toggle('lv-limpa', some); // sem as barras, a página usa a tela toda
    for (const bar of bars) {
      bar.classList.toggle('oculta', some); // o estado (e os cliques) mudam na hora
      efeitoCubos(bar, some, { classe: 'lvb-cubos', eixo: 'x', sai: () => [sorte(-90, 90), sorte(-200, -60)], vem: () => [sorte(-110, 110), sorte(50, 200)] });
    }
  }
  // painel (livros, páginas salvas, busca): monta de cima pra baixo (saindo do botão), os cubos vindo da
  // direita; desmonta na mesma ordem, os cubos voando pra direita e caindo
  function cubosGaveta(gaveta, some) {
    efeitoCubos(gaveta, some, { classe: 'lvd-cubos', eixo: 'y', spread: 320, sai: () => [sorte(60, 280), sorte(-180, 20)], vem: () => [sorte(80, 260), sorte(-50, 50)] });
  }
  window.alternarBarraLeitura = alternarBarraLeitura;
  window.cubosGaveta = cubosGaveta;
  window.pararCubos = pararCubos;
  // saiu da leitura no meio do efeito: limpa tudo
  addEventListener('sk:trocando-pagina', () => [...ativos.keys()].forEach(pararCubos));
})();
/* ================= livros + marcações vinculadas à ficha ================= */
const LIVROS_KEY = chaveLocal('livros');
// os livros que o sistema já conhece (registro); os PDFs adicionados entram aqui também (livros_local.js)
const LIVROS = Object.fromEntries(Object.entries(SISTEMA.livros || {}).map(([id, l]) => [id, { ...l }]));
// LIVROS também guarda os que o sistema só conhece de nome (pra reconhecer o PDF e as páginas salvas). Na estante, só os que têm
// PDF neste aparelho ou que o mestre mandou pra mesa
const naEstante = (id) => !!LIVROS[id] && !!(LIVROS[id].local || LIVROS[id].mesa);
const daEstante = () => Object.keys(LIVROS).filter(naEstante);
// na pasta: arquivos ./livros/... ; no link publicado: páginas carregadas sob demanda (window.__livroCached / __livroLoad)
const livroPageUrl = (book, page) => (window.__livroCached
  ? (window.__livroCached(book, page) || '')
  : `./livros/${book}/p${String(page).padStart(4, '0')}.jpg`);
// define a imagem de uma página; se ainda não estiver pronta (link), espera e só então aplica
function setLivroSrc(im, book, page) {
  const key = `${book}:${page}`;
  im.dataset.want = key;
  const u = livroPageUrl(book, page);
  if (u) { im.src = u; return; }
  window.__livroLoad(book, page).then(url => { if (im.dataset.want === key) im.src = url; }).catch(() => {});
}

function setupLivros() {
  const frame = $('#lv-frame');
  if (!frame) return;
  let marks = [];
  let linkModeFor = null; // id da marcação esperando um campo da ficha
  let curBook = null, curPage = 1;
  let fora = null; // livro sem PDF aberto por uma página salva dele: o leitor mostra o aviso com o Adicionar PDF
  window.__livroFora = () => fora;
  const temLivro = () => !!LIVROS[curBook]; // sem nenhum livro (estante vazia), o leitor só mostra o aviso
  // a lista da janela da página salva: a estante e o livro da própria página, mesmo fora do aparelho
  const opcoesLivros = (sel, dela) => sel.replaceChildren(...[...new Set([...daEstante(), dela])].map((id) => { const o = el('option'); o.value = id; o.textContent = LIVROS[id].nome; return o; }));
  let editing = null;
  let clickTimer = null;

  try {
    marks = JSON.parse(localStorage.getItem(LIVROS_KEY) || '[]');
    if (!Array.isArray(marks)) marks = [];
  } catch { marks = []; }

  const persist = () => {
    try { localStorage.setItem(LIVROS_KEY, JSON.stringify(marks)); scheduleSave(); avisoCheio('as marcações dos livros', null); }
    catch (e) { status.textContent = 'Marcações grandes demais pro armazenamento'; avisoCheio('as marcações dos livros', e, persist); }
  };

  let scrollMode = false;
  let lvz = 1; // o zoom da página do livro
  try { lvz = Math.min(4, Math.max(1, parseFloat(localStorage.getItem('cpr-lv-zoom')) || 1)); } catch { /* ok */ }
  const view = $('#lv-view');

  function syncPageUi() {
    $('#lv-book').value = curBook || '';
    $('#lv-page').value = temLivro() ? curPage : '';
    $('#lv-total').textContent = temLivro() ? `/ ${LIVROS[curBook].paginas}` : '';
  }

  // ---- texto selecionável: uma camada invisível por página, alinhada à imagem ----
  // Se o tamanho muda, ela é posta de novo em cima da imagem antes de a tela ser desenhada. A pilha também conta: com o zoom do
  // navegador ou o painel abrindo numa tela larga, a página só anda pro lado, sem mudar de tamanho; e uma página de outro
  // formato, ao chegar, empurra as de baixo.
  const roTexto = new ResizeObserver((es) => es.forEach(({ target: t }) => { if (t === pilha) folhas.forEach(posTexto); else posTexto(t); }));
  function posTexto(im) {
    const d = im._txt;
    if (!d || !d._pw) return;
    d.style.top = `${im.offsetTop}px`;
    d.style.left = `${im.offsetLeft}px`;
    d.style.setProperty('--total-scale-factor', im.offsetWidth / d._pw);
    if (d._marcas) d._marcas.style.cssText = `top:${im.offsetTop}px;left:${im.offsetLeft}px;width:${im.offsetWidth}px;height:${im.offsetHeight}px`;
  }
  function poeTexto(im) {
    if (im._txt || !window.__livroTexto) return;
    const d = el('div', 'textLayer');
    im._txt = d;
    window.__livroTexto(im.dataset.book, +im.dataset.pg, d).then((pw) => {
      if (im._txt !== d) return; // a página ficou longe e soltou o texto
      d._pw = pw; im.after(d); posTexto(im); roTexto.observe(im); marcarBusca(d, im);
    }).catch(() => { d.remove(); if (im._txt === d) im._txt = null; });
  }
  // marca "selecionando" enquanto arrasta (evita a seleção pular pro fim da página)
  view.addEventListener('pointerdown', (e) => { const d = e.target.closest('.textLayer'); if (d) d.classList.add('selecting'); });
  document.addEventListener('pointerup', () => view.querySelectorAll('.textLayer.selecting').forEach((d) => d.classList.remove('selecting')));

  // ---- as palavras pesquisadas ficam marcadas na página, na cor secundária, como num leitor de PDF ----
  // Acha a palavra no texto da página do mesmo jeito que a busca (sem ligar pra acento e maiúscula) e pega o lugar de cada
  // letra no próprio PDF (__livroLetras). As marcas ficam em % da página, então acompanham o zoom, a rolagem e o giro
  // sozinhas. Página que é só imagem não tem texto pra marcar.
  let buscadas = [], exigidas = []; // buscadas: o que é marcado (a frase inteira, ou cada palavra); exigidas: o que a página precisa ter pra contar
  const SEM_LETRA = /[\s\u0000-\u001f\u00ad\u200b-\u200d\ufeff]/; // espaços e sinais invisíveis: não contam pra casar o texto com o desenho
  function desmarcarBusca(d) { if (d._marcas) d._marcas.remove(); d._marcas = null; }
  // as palavras buscadas num texto já sem acento, na ordem: [[começo, fim]]. Serve pra página aberta (marcas) e pro livro todo (setas)
  function ocorrencias(t) {
    const o = [];
    for (const b of new Set(buscadas)) {
      for (let k = t.indexOf(b); k >= 0; k = t.indexOf(b, k + b.length)) {
        // palavrinha de 1 ou 2 letras ("de") só marca inteira, senão a página toda ficaria marcada
        if (b.length < 3 && (/[\p{L}\p{N}]/u.test(t[k - 1] || '') || /[\p{L}\p{N}]/u.test(t[k + b.length] || ''))) continue;
        o.push([k, k + b.length]);
      }
    }
    return o.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  }
  // cada pedaço de texto da página, sem os espaços, com o que foi achado nele e o canto dele, em fração da página:
  // { txt, achados: [[começo, fim, ordem na página]], x, y }. A procura é no texto corrido da página, igual ao da busca, então uma
  // frase que passa de um pedaço pro outro (texto justificado, quebra de linha) é achada, e vira um achado em cada pedaço.
  function acharBuscadas(d) {
    const pedacos = [], nos = document.createTreeWalker(d, NodeFilter.SHOW_TEXT);
    let corrido = ''; const deOnde = []; // deOnde[i]: o pedaço e a posição da letra i do texto corrido
    const espaco = () => { if (corrido && !corrido.endsWith(' ')) { corrido += ' '; deOnde.push(null); } };
    while (nos.nextNode()) {
      const { left, top } = nos.currentNode.parentElement.style;
      const o = { txt: '', achados: [], x: parseFloat(left) / 100, y: parseFloat(top) / 100 };
      for (const c of norm(nos.currentNode.data).split('')) {
        if (/\s/.test(c)) { espaco(); continue; }
        corrido += c; deOnde.push([o, o.txt.length]);
        if (!SEM_LETRA.test(c)) o.txt += c;
      }
      espaco(); pedacos.push(o);
    }
    ocorrencias(corrido).forEach(([a, b], n) => {
      for (const q of deOnde.slice(a, b)) {
        if (!q) continue;
        const [o, k] = q, ult = o.achados.at(-1);
        if (ult && ult[2] === n) ult[1] = k + 1; else o.achados.push([k, k + 1, n]);
      }
    });
    return pedacos.filter((o) => o.achados.length);
  }
  // as letras desenhadas na página, seguidas e sem espaço. letra[i]: de onde saiu a letra i do desenho
  function emLinha(pg) {
    let desenho = ''; const letra = [];
    pg.letras.forEach((x, i) => {
      for (const c of norm(x).split('')) if (!SEM_LETRA.test(c)) { desenho += c; letra.push(i * 6); }
    });
    return { pg, desenho, letra };
  }
  async function marcarBusca(d, im) {
    desmarcarBusca(d);
    if (!buscadas.length || !d._pw) return;
    const vez = buscadas, pedacos = acharBuscadas(d);
    if (!pedacos.length) return;
    let pg, desenho, letra;
    try { ({ pg, desenho, letra } = await (d._letras ||= window.__livroLetras(im.dataset.book, +im.dataset.pg).then(emLinha))); } catch { d._letras = null; return; }
    if (vez !== buscadas || im._txt !== d) return; // mudou a busca, ou a página ficou longe
    const lugar = (i) => { const o = pg.onde; return { ini: [o[i], o[i + 1]], fim: [o[i + 2], o[i + 3]], alto: [o[i + 4], o[i + 5]] }; };
    const caixa = el('div', 'lv-marcas'); caixa.setAttribute('aria-hidden', 'true');
    const poe = (de, ate, n) => { // da altura do acento até o rabo do "g"; texto girado gira a marca junto
      const [x, y] = de.ini, dx = ate.fim[0] - x, dy = ate.fim[1] - y, larg = Math.hypot(dx, dy) || 1, m = el('i'); m.dataset.n = n;
      const alto = (dx * de.alto[1] - dy * de.alto[0]) / larg; // só a altura em cima da linha: letra inclinada não empurra a marca pro lado
      m.style.cssText = `left:${((x - (dy / larg) * alto * 0.88) / pg.w) * 100}%;top:${((y + (dx / larg) * alto * 0.88) / pg.h) * 100}%;width:${(larg / pg.w) * 100}%;`
        + `height:${((Math.abs(alto) * 1.12) / pg.h) * 100}%;transform:rotate(${Math.atan2(dy, dx)}rad)`;
      caixa.append(m);
    };
    // o mesmo texto pode estar em vários lugares da página (célula de tabela): vale o desenho que está no canto deste pedaço
    for (const { txt, achados, x, y } of pedacos) {
      let onde = -1, menor = Infinity;
      for (let k = desenho.indexOf(txt); k >= 0; k = desenho.indexOf(txt, k + 1)) {
        const { ini, alto } = lugar(letra[k]), d2 = Math.hypot(ini[0] + alto[0] * 0.8 - x * pg.w, ini[1] + alto[1] * 0.8 - y * pg.h) / Math.hypot(...alto);
        if (d2 < menor) { menor = d2; onde = k; }
      }
      if (menor > 4) continue; // longe demais (em alturas de letra): não é este
      for (const [a, b, n] of achados) {
        let de = lugar(letra[onde + a]), ult = de;
        for (const l of letra.slice(onde + a + 1, onde + b).map(lugar)) {
          if (Math.hypot(l.ini[0] - ult.fim[0], l.ini[1] - ult.fim[1]) > Math.hypot(...l.alto)) { poe(de, ult, n); de = l; } // quebrou de linha
          ult = l;
        }
        poe(de, ult, n);
      }
    }
    d._marcas = caixa; d.after(caixa); posTexto(im);
    if (atual && +im.dataset.pg === atual.p) mostrarAtual();
  }
  // ---- as setas de anterior e próxima pulam de palavra em palavra achada (a barrinha #lvachados, em cima do livro) ----
  // Elas andam pelas páginas da lista da busca, neste livro. A primeira vez, e depois que a pessoa rola pra outro lugar, partem
  // da página que está na tela.
  let achadas = [], totalAchadas = 0, atual = null, levou = false; // achadas: [{ p, de, n }] (de: quantas vieram antes); atual: { p, n }; levou: foi a seta que pôs a tela aqui
  const barraAchados = $('#lvachados');
  function pintarAchados() {
    barraAchados.hidden = !totalAchadas;
    const pos = atual ? achadas.find((a) => a.p === atual.p).de + atual.n + 1 : 0;
    $('#lva-n').textContent = pos ? `${pos} de ${totalAchadas}` : `${totalAchadas} ${totalAchadas > 1 ? 'achadas' : 'achada'}`;
  }
  function esquecerAchados() { achadas = []; totalAchadas = 0; atual = null; pintarAchados(); }
  async function contarAchados() {
    const vez = buscadas, exige = exigidas, livro = curBook;
    if (!vez.length || !temLivro()) { esquecerAchados(); return; }
    const pages = await loadIdx(livro), prontos = preparo(pages), lista = [];
    let de = 0, fatia = performance.now();
    for (let i = 0; i < pages.length; i++) {
      if (performance.now() - fatia > 10) { await new Promise((ok) => setTimeout(ok)); fatia = performance.now(); }
      if (vez !== buscadas || livro !== curBook) return;
      const t = (prontos[i] ??= norm(pages[i])), n = exige.every((b) => t.includes(b)) ? ocorrencias(t).length : 0;
      if (n) { lista.push({ p: i + 1, de, n }); de += n; }
    }
    if (vez !== buscadas || livro !== curBook) return;
    achadas = lista; totalAchadas = de; atual = null; pintarAchados();
  }
  // a palavra da vez ganha destaque e vem pra tela. Se a página ainda não chegou, isto roda de novo quando as marcas dela entram
  function mostrarAtual() {
    view.querySelectorAll('.lv-marcas .atual').forEach((m) => m.classList.remove('atual'));
    view.querySelectorAll('.lv-marcas b').forEach((m) => m.remove());
    const im = folhas[atual.p - 1], ms = im && im._txt && im._txt._marcas ? [...im._txt._marcas.querySelectorAll(`[data-n="${atual.n}"]`)] : [];
    ms.forEach((m) => { m.classList.add('atual'); const b = el('b'); b.style.cssText = m.style.cssText; m.after(b); }); // b: a moldura, que não mistura com a página
    if (!levou || !im) return;
    if (!ms.length) { ponto = { p: atual.p, f: 0.5, y: 0.5, x: meioX() }; porNoPonto(); return; }
    const m = ms[0].style, a = parseFloat(m.left) / 100, b = a + parseFloat(m.width) / 100, w = im.offsetWidth;
    const de = im.offsetLeft + a * w - view.scrollLeft, ate = im.offsetLeft + b * w - view.scrollLeft; // com zoom, a palavra pode estar fora pro lado
    ponto = { p: atual.p, f: (parseFloat(m.top) + parseFloat(m.height) / 2) / 100, y: 0.4,
      x: de >= 12 && ate <= view.clientWidth - 12 ? meioX() : (im.offsetLeft + (a + b) / 2 * w) / (view.scrollWidth || 1) };
    porNoPonto();
  }
  function pularAchado(d) {
    if (!totalAchadas) return;
    const k = atual && levou ? achadas.findIndex((a) => a.p === atual.p) : -1;
    if (k >= 0) {
      const n = atual.n + d;
      if (n >= 0 && n < achadas[k].n) atual = { p: atual.p, n };
      else { const a = achadas[(k + d + achadas.length) % achadas.length]; atual = { p: a.p, n: d > 0 ? 0 : a.n - 1 }; } // depois da última, volta pra primeira
    } else if (d > 0) atual = { p: (achadas.find((a) => a.p >= curPage) || achadas[0]).p, n: 0 };
    else { const a = achadas.findLast((x) => x.p <= curPage) || achadas.at(-1); atual = { p: a.p, n: a.n - 1 }; }
    idas++; levou = true;
    mostrarAtual(); pintarAchados(); lvbPg();
  }
  let idas = 0; // cada ida pra um lugar cancela o que a anterior ainda ia fazer (irPara)
  $('#lva-ant').addEventListener('click', () => pularAchado(-1));
  $('#lva-prox').addEventListener('click', () => pularAchado(1));
  $('#lva-x').addEventListener('click', () => { $('#lv-q').value = ''; limparBusca(); });

  function buscar(termos, exige = termos) { buscadas = termos; exigidas = exige; esquecerAchados(); view.querySelectorAll('.lv-stack img').forEach((im) => { if (im._txt) marcarBusca(im._txt, im); }); }

  let folhas = [], pilha = null; // as páginas da rolagem, na ordem (folhas[0] é a página 1), e a caixa delas
  function buildStack() {
    roTexto.disconnect();
    view.querySelector('.lv-stack')?.remove();
    folhas = [];
    if (!temLivro()) return;
    const [w, h] = LIVROS[curBook].dim;
    const stack = pilha = el('div', 'lv-stack');
    const frag = document.createDocumentFragment();
    // as páginas perto da tela são pedidas da mais longe pra mais perto: a fila desenha primeiro a última pedida,
    // então a página do meio da tela aparece antes, depois as seguintes e só então as anteriores (a de cima conta
    // como o dobro da distância). A que se afasta antes de ser desenhada sai da fila.
    // A página que fica longe da tela solta a imagem e o texto (o celular não aguenta o livro inteiro na memória) e
    // volta a ser pedida quando chega perto. Se o desenho falhar (memória cheia, página que travou), pede de novo.
    const longe = (im, c) => { const r = im.getBoundingClientRect(), d = r.top + r.height / 2 - c; return d < 0 ? -2 * d : d; };
    const perto = new Set(), falhas = new WeakMap(), liberada = new WeakMap(); // liberada: quando pode tentar de novo
    function soltar(im) {
      if (im.dataset.want && !im.getAttribute('src') && window.__livroCancelar) window.__livroCancelar(im.dataset.book, +im.dataset.pg);
      delete im.dataset.want; soltarNitida(im);
      if (im.getAttribute('src')) { im.removeAttribute('src'); im.classList.remove('ok'); }
      if (im._txt) { roTexto.unobserve(im); desmarcarBusca(im._txt); im._txt.remove(); im._txt = null; }
    }
    // falhou: tenta de novo daqui a pouco, esperando mais a cada falha seguida (até 8 s), sem desistir enquanto estiver
    // perto da tela. Livro que não está no aparelho ou página fora do livro não adiantam tentar.
    function falhou(im, final) {
      delete im.dataset.want;
      const n = (falhas.get(im) || 0) + 1, espera = Math.min(8000, 800 * 2 ** (n - 1));
      falhas.set(im, n);
      liberada.set(im, final ? Infinity : Date.now() + espera);
      if (!final) setTimeout(pedir, espera + 20);
    }
    function carregar(im) {
      const b = im.dataset.book, p = +im.dataset.pg, key = `${b}:${p}`;
      im.dataset.want = key;
      const u = livroPageUrl(b, p);
      if (u) { im.src = u; return; }
      window.__livroLoad(b, p).then((url) => { if (im.dataset.want === key) im.src = url; }, (e) => {
        if (im.dataset.want !== key) return; // já saiu de perto da tela
        const m = e && e.message;
        if (m === 'cancelado') { delete im.dataset.want; return; }
        falhou(im, m === 'sem-pdf' || m === 'página fora do livro');
      });
    }
    function pedir() {
      if (!stack.isConnected) return;
      const r = view.getBoundingClientRect(), c = r.top + r.height / 2;
      const agora = Date.now();
      [...perto].filter((im) => !im.getAttribute('src') && !im.dataset.want && (liberada.get(im) || 0) <= agora)
        .sort((a, b) => longe(b, c) - longe(a, c))
        .forEach(carregar);
    }
    const obs = new IntersectionObserver((es) => {
      es.forEach((e) => {
        const im = e.target;
        if (e.isIntersecting) { perto.add(im); if (liberada.get(im) !== Infinity) liberada.delete(im); }
        else if (perto.delete(im) || im.dataset.want || im.getAttribute('src')) soltar(im);
      });
      pedir();
    }, { root: view, rootMargin: '1500px 0px' });
    for (let i = 1; i <= LIVROS[curBook].paginas; i++) {
      const im = el('img');
      im.dataset.book = curBook;
      im.decoding = 'async'; // abrir a imagem da página não segura a rolagem
      obs.observe(im);
      im.alt = `${LIVROS[curBook].nome} — página ${i}`;
      im.dataset.pg = i;
      im.style.aspectRatio = `${w} / ${h}`;
      // até carregar, a página aparece como um quadro "carregando"
      im.addEventListener('load', () => { if (!im.getAttribute('src')) return; falhas.delete(im); liberada.delete(im); im.classList.add('ok'); poeTexto(im); if (lvz > 1) agendarNitidez(); });
      im.addEventListener('error', () => { if (!im.getAttribute('src')) return; im.removeAttribute('src'); im.classList.remove('ok'); soltarNitida(im); falhou(im); });
      frag.append(im); folhas.push(im);
    }
    stack.append(frag);
    view.append(stack);
    roTexto.observe(stack);
  }

  // ---- o ponto de leitura: sobrevive a girar o celular e a mudar o tamanho da janela ----
  // Mudando o tamanho da área de leitura, as páginas mudam de altura e o mesmo scrollTop cai em outra página (às vezes o
  // navegador até zera a rolagem). Então o que vale é o ponto: a página, quanto dela já passou (f) e em que altura da tela
  // (y: 0,5 = no meio, onde a pessoa lê; 0 = página aberta pelo número, com o começo no topo); x é o meio pro lado, com zoom.
  // Ele é medido em toda rolagem da pessoa e devolvido assim que o tamanho muda, antes de a tela ser desenhada.
  let ponto = null, medida = '', posto = null, mudouEm = 0; // medida: o tamanho em que o ponto foi posto; posto: a rolagem que o leitor pôs
  const ASSENTAR = 600; // ms depois de mudar o tamanho em que uma rolagem sem gesto é do navegador, não da pessoa
  const tamanho = () => `${view.clientWidth}x${view.clientHeight}`;
  const meioX = () => (view.scrollLeft + view.clientWidth / 2) / (view.scrollWidth || 1);
  // a rolagem contada do começo das páginas: um aviso que aparece ou some em cima delas (#lv-msg) não muda a conta.
  // offsetTop é em pixels de layout (imune ao zoom/escala da ficha)
  const rolado = () => view.scrollTop - pilha.offsetTop;
  const foiOLeitor = () => !!posto && Math.abs(rolado() - posto.t) < 1 && Math.abs(view.scrollLeft - posto.l) < 1;
  // página que contém a linha do meio da área de leitura
  function medirPonto() {
    const mid = rolado() + view.clientHeight / 2;
    let lo = 0, hi = folhas.length - 1, i = 0;
    while (lo <= hi) {
      const m = (lo + hi) >> 1;
      if (folhas[m].offsetTop <= mid) { i = m; lo = m + 1; } else hi = m - 1;
    }
    const im = folhas[i];
    return { p: i + 1, f: Math.min(1, Math.max(0, (mid - im.offsetTop) / (im.offsetHeight || 1))), y: 0.5, x: meioX() };
  }
  function porNoPonto() {
    largarZoom();
    const im = ponto && folhas[ponto.p - 1];
    if (!im || !view.clientHeight) return; // escondido: volta quando aparecer
    medida = tamanho();
    view.scrollTop = pilha.offsetTop + im.offsetTop + ponto.f * im.offsetHeight - ponto.y * view.clientHeight - (ponto.y ? 0 : 4);
    view.scrollLeft = ponto.x * view.scrollWidth - view.clientWidth / 2;
    posto = { t: rolado(), l: view.scrollLeft };
    curPage = ponto.p; $('#lv-page').value = curPage;
  }
  function scrollToPage(p) {
    if (!folhas[p - 1]) return;
    levou = false;
    ponto = { p, f: 0, y: 0, x: meioX() };
    porNoPonto();
  }
  new ResizeObserver(() => {
    if (!scrollMode || !ponto || !view.clientHeight || tamanho() === medida) return;
    mudouEm = performance.now();
    porNoPonto();
  }).observe(view);
  // um gesto da pessoa: a rolagem volta a ser dela
  for (const g of ['pointerdown', 'touchmove', 'wheel', 'keydown']) addEventListener(g, () => { mudouEm = 0; }, { capture: true, passive: true });

  // ---- zoom: Ctrl + rodinha, dois dedos e os botões ----
  // O lugar do livro que está embaixo do cursor (ou entre os dedos; nos botões, no meio da tela) não sai de lá. Durante o gesto
  // só a pilha é esticada (transform), com texto e marcas junto, sem refazer o tamanho das páginas a cada passo; quando ele
  // acaba, o zoom vira o tamanho de verdade (--lvz), com a rolagem no mesmo lugar.
  const ZOOMS = [1, 1.1, 1.25, 1.4, 1.6, 1.8, 2, 2.25, 2.5, 2.75, 3, 3.5, 4], ZMAX = 4;
  let gesto = null, largou = -1e4, fimRodinha = 0;
  function pegarZoom(x, y) { // x, y: o ponto, contado do canto da área de leitura
    const alto = y + rolado(), im = folhas.findLast((f) => f.offsetTop <= alto) || folhas[0];
    gesto = { pilha, im, x, y, z0: lvz, z: lvz, sy: pilha.offsetTop, alt: pilha.offsetHeight, ix: im.offsetLeft, iy: im.offsetTop, w: im.offsetWidth, h: im.offsetHeight,
      fx: (x + view.scrollLeft - im.offsetLeft) / im.offsetWidth, fy: (alto - im.offsetTop) / im.offsetHeight };
    pilha.style.transformOrigin = '0 0'; pilha.style.willChange = 'transform';
  }
  function esticarZoom(z, x = gesto.x, y = gesto.y) {
    const g = gesto, k = (z = Math.min(ZMAX, Math.max(1, z))) / g.z0, w = g.w * k, vw = view.clientWidth;
    Object.assign(g, { z, x, y });
    // onde a página e o começo da pilha ficam na tela, sem passar das beiradas do livro
    const l = w <= vw ? (vw - w) / 2 : Math.min(0, Math.max(vw - w, x - g.fx * w));
    const t = Math.min(g.sy, Math.max(view.clientHeight - g.alt * k, y - (g.iy + g.fy * g.h) * k));
    if (w <= vw) view.scrollLeft = 0;
    for (let i = 0; i < 3; i++) { // encolher a pilha pode encurtar a rolagem: aí refaz a conta
      const { scrollLeft: a, scrollTop: b } = view;
      g.pilha.style.transform = `translate(${l + a - g.ix * k}px,${t + b - g.sy}px) scale(${k})`;
      if (view.scrollLeft === a && view.scrollTop === b) break;
    }
  }
  function largarZoom() {
    const g = gesto;
    if (!g) return;
    clearTimeout(fimRodinha); gesto = null; largou = performance.now();
    for (const q of ['transform', 'transformOrigin', 'willChange']) g.pilha.style[q] = '';
    if (!g.im.isConnected) return; // trocou de livro no meio
    lvz = Math.round(g.z * 1000) / 1000;
    aplicarZoom();
    view.scrollTop = pilha.offsetTop + g.im.offsetTop + g.fy * g.im.offsetHeight - g.y;
    view.scrollLeft = g.im.offsetLeft + g.fx * g.im.offsetWidth - g.x;
    medida = tamanho(); posto = { t: rolado(), l: view.scrollLeft }; mudouEm = 0;
    ponto = medirPonto(); curPage = ponto.p; $('#lv-page').value = curPage;
    lvbPg(); agendarNitidez();
  }
  const daZoom = () => lendo && scrollMode && folhas.length > 0;
  view.addEventListener('wheel', (e) => {
    if (!e.ctrlKey) { largarZoom(); return; }
    if (!daZoom()) return;
    e.preventDefault(); // só em cima do livro: fora dele, Ctrl + rodinha continua sendo o zoom do navegador
    const r = view.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    if (gesto && Math.hypot(gesto.x - x, gesto.y - y) > 2) largarZoom(); // o cursor mudou de lugar
    if (!gesto) pegarZoom(x, y);
    const d = e.deltaY * (e.deltaMode ? 33 : 1);
    esticarZoom(gesto.z * Math.exp(-Math.max(-12, Math.min(12, d)) / 100)); // a rodinha anda uns 12% por passo; o touchpad, aos pouquinhos
    clearTimeout(fimRodinha); fimRodinha = setTimeout(largarZoom, 180);
  }, { passive: false });
  // dois dedos: o ouvinte que segura a tela só existe enquanto eles estão nela, pra rolagem com um dedo seguir solta
  let pinca = 0;
  const dedos = (e) => {
    const [a, b] = e.touches, r = view.getBoundingClientRect();
    return { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1, x: (a.clientX + b.clientX) / 2 - r.left, y: (a.clientY + b.clientY) / 2 - r.top };
  };
  const pincar = (e) => {
    if (e.touches.length !== 2 || !gesto) return;
    if (e.cancelable) e.preventDefault();
    const q = dedos(e); esticarZoom(gesto.z0 * q.d / pinca, q.x, q.y);
  };
  const soltarPinca = () => { if (!pinca) return; pinca = 0; view.removeEventListener('touchmove', pincar); largarZoom(); };
  view.addEventListener('touchstart', (e) => {
    soltarPinca();
    if (e.touches.length !== 2 || !daZoom()) return;
    largarZoom();
    const q = dedos(e); pinca = q.d; pegarZoom(q.x, q.y);
    view.addEventListener('touchmove', pincar, { passive: false });
  }, { passive: true });
  for (const f of ['touchend', 'touchcancel']) view.addEventListener(f, soltarPinca);

  // Com zoom, a página que está na tela é desenhada de novo no tamanho em que aparece, só depois que o zoom e a rolagem param.
  // Fora da tela ela volta pra imagem normal: imagem grande demais enche a memória do celular.
  const NORMAL = 1600, MAIOR = 3200; // largura das páginas (publico/livros_local.js) e o máximo com zoom
  let nitidaEm = 0;
  function soltarNitida(im) { if (im._nitida) URL.revokeObjectURL(im._nitida.url); im._nitida = null; im._querNitida = 0; }
  function agendarNitidez() { clearTimeout(nitidaEm); if (lendo && window.__livroNitida) nitidaEm = setTimeout(nitidez, 300); }
  function nitidez() {
    if (gesto || !lendo) return;
    const r = view.getBoundingClientRect();
    for (const im of folhas) {
      if (!im.classList.contains('ok')) continue;
      const q = im.getBoundingClientRect();
      if (lvz === 1 || q.bottom < r.top || q.top > r.bottom) {
        const u = im._nitida && livroPageUrl(im.dataset.book, +im.dataset.pg);
        if (u) { im.src = u; soltarNitida(im); }
        continue;
      }
      const larg = Math.min(MAIOR, Math.ceil(q.width * devicePixelRatio / 200) * 200);
      if (larg < Math.max(NORMAL, im._querNitida || 0, im._nitida ? im._nitida.larg : 0) * 1.12) continue; // já está boa, ou já foi pedida
      im._querNitida = larg;
      window.__livroNitida(im.dataset.book, +im.dataset.pg, larg).then(async (url) => {
        const pre = new Image(); pre.src = url;
        await pre.decode().catch(() => {}); // a troca não pisca
        if (im._querNitida !== larg || !im.getAttribute('src')) { URL.revokeObjectURL(url); return; } // saiu da tela, ou já quer outra
        soltarNitida(im); im._nitida = { url, larg }; im.src = url;
      }).catch(() => { /* fica a normal */ });
    }
  }

  // mostrar=false: só troca o livro (a lista mudou sozinha), sem ir pra página dos Livros
  function openBook(book, page, mostrar = true) {
    if (!LIVROS[book]) book = naEstante(curBook) || curBook === fora ? curBook : daEstante()[0];
    fora = !book || naEstante(book) ? null : book;
    if (!book) { curBook = null; syncPageUi(); if (window.__livroAviso) window.__livroAviso(null); return; } // estante vazia: fica onde está
    const trocou = book !== curBook;
    curBook = book;
    if (trocou && buscadas.length) contarAchados();
    curPage = Math.min(Math.max(1, page | 0 || 1), LIVROS[curBook].paginas);
    syncPageUi();
    if (scrollMode) {
      if (trocou || !view.querySelector('.lv-stack')) buildStack();
      scrollToPage(curPage);
    } else {
      setLivroSrc(frame, curBook, curPage);
      // pré-carrega a próxima página pra navegação ficar instantânea
      frame.onload = () => {
        if (temLivro() && curPage < LIVROS[curBook].paginas) {
          if (window.__livroLoad) window.__livroLoad(curBook, curPage + 1).catch(() => {});
          else { const pre = new Image(); pre.src = livroPageUrl(curBook, curPage + 1); }
        }
      };
    }
    if (window.__livroAviso) window.__livroAviso(curBook);
    if (mostrar) showPage(5);
  }

  // rolagem contínua: acompanha qual página está no meio da tela
  view.addEventListener('scroll', () => {
    if (lvz > 1) agendarNitidez();
    if (gesto || !scrollMode || !folhas.length || !view.clientHeight || foiOLeitor()) return;
    if (ponto && tamanho() !== medida) return; // o tamanho acabou de mudar: quem põe no lugar é o observador, logo em seguida
    if (mudouEm && performance.now() - mudouEm < ASSENTAR) { porNoPonto(); return; }
    posto = null; medida = tamanho(); levou = false;
    ponto = medirPonto();
    if (ponto.p !== curPage) { curPage = ponto.p; $('#lv-page').value = curPage; }
  });

  $('#lv-mode').addEventListener('click', () => {
    scrollMode = !scrollMode;
    $('#lv-mode').classList.toggle('active', scrollMode);
    $('#lv-mode').textContent = scrollMode ? 'Página única' : 'Modo rolagem';
    view.classList.toggle('scroll', scrollMode);
    if (scrollMode) {
      frame.style.display = 'none';
      buildStack();
      scrollToPage(curPage);
    } else {
      view.querySelector('.lv-stack')?.remove(); folhas = [];
      frame.style.display = '';
      if (temLivro()) setLivroSrc(frame, curBook, curPage);
    }
  });

  // ---------- modo leitura: tela cheia, rolagem contínua, letra ajustável ----------
  const casaView = { pai: view.parentNode, depois: view.nextSibling };
  let lendo = false;
  const lvbPg = () => {
    const inp = $('#lvb-pg');
    if (!view.classList.contains('lv-semlivro')) $('#lvb-titulo b').textContent = temLivro() ? LIVROS[curBook].nome : 'Livros'; // sem o livro no aparelho, quem escreve é o aviso (__livroAviso)
    pintarRegua();
    if (!temLivro()) { inp.value = ''; $('#lvb-tot').textContent = ''; return; }
    if (document.activeElement !== inp) inp.value = curPage;
    inp.max = LIVROS[curBook].paginas;
    $('#lvb-tot').textContent = `/ ${LIVROS[curBook].paginas}`;
  };
  const drawer = $('#lvdrawer');
  // no celular o painel cobre a tela inteira; da largura de um tablet pra cima, é uma coluna do lado do livro
  const telaCheia = () => innerWidth < 700;
  const moverDrawer = [document.querySelector('.p6 .lv-side')];
  const casas = moverDrawer.map((n) => ({ n, pai: n.parentNode, depois: n.nextSibling }));
  // abrir/fechar o painel muda a largura da página: mantém a página que estava sendo lida.
  // O painel monta e desmonta em cubos (livros/cubos.js); saindo da leitura, fecha sem efeito.
  const setDrawer = (on, animar = true) => {
    const p = curPage;
    drawer.classList.toggle('aberta', on);
    document.body.classList.toggle('gaveta', on);
    if (on) { document.body.classList.remove('lv-limpa'); if (!$('#lv-pane-estante').classList.contains('hide')) verEstante(); }
    if (animar) cubosGaveta(drawer, !on); else pararCubos(drawer);
    if (lendo) irPara(p);
  };
  const fecharDrawer = (animar = true) => { if (drawer.classList.contains('aberta')) setDrawer(false, animar); };
  // a gaveta estica: puxa a borda da esquerda (fica guardado no aparelho; dois toques volta ao normal)
  {
    const GW_KEY = 'cpr-lv-gaveta';
    const limite = (w) => Math.round(Math.max(280, Math.min(w, innerWidth * 0.9)));
    const aplicarGw = (w) => { if (w) document.documentElement.style.setProperty('--gw', `${limite(w)}px`); else document.documentElement.style.removeProperty('--gw'); };
    try { aplicarGw(+localStorage.getItem(GW_KEY) || 0); } catch { /* ok */ }
    const pega = el('div', 'lv-gw-pega');
    pega.setAttribute('role', 'separator'); pega.setAttribute('aria-orientation', 'vertical'); pega.setAttribute('aria-label', 'Largura do painel'); pega.tabIndex = 0;
    let p0 = null;
    pega.addEventListener('pointerdown', (e) => { pega.setPointerCapture(e.pointerId); p0 = curPage; e.preventDefault(); });
    pega.addEventListener('pointermove', (e) => { if (pega.hasPointerCapture(e.pointerId)) aplicarGw(innerWidth - e.clientX); });
    const fim = (e) => {
      if (!pega.hasPointerCapture(e.pointerId)) return;
      pega.releasePointerCapture(e.pointerId);
      try { localStorage.setItem(GW_KEY, String(limite(drawer.getBoundingClientRect().width))); } catch { /* ok */ }
      if (lendo && p0) irPara(p0);
    };
    pega.addEventListener('pointerup', fim);
    pega.addEventListener('pointercancel', fim);
    pega.addEventListener('dblclick', () => { aplicarGw(0); try { localStorage.removeItem(GW_KEY); } catch { /* ok */ } if (lendo) irPara(curPage); });
    pega.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault(); e.stopPropagation();
      const w = limite(drawer.getBoundingClientRect().width + (e.key === 'ArrowLeft' ? 20 : -20));
      aplicarGw(w); try { localStorage.setItem(GW_KEY, String(w)); } catch { /* ok */ }
    });
    drawer.append(pega);
  }
  function aplicarZoom() {
    view.style.setProperty('--lvz', lvz);
    try { localStorage.setItem('cpr-lv-zoom', String(lvz)); } catch { /* ok */ }
  }
  function entrarLeitura() {
    if (lendo) return;
    lendo = true;
    const p = curPage;
    if (!scrollMode) $('#lv-mode').click(); // no modo leitura a rolagem é contínua
    $('#lvreader').append(view);               // sai da ficha (que pode estar escalada) e cobre a tela
    for (const c of casas) drawer.insertBefore(c.n, $('#lvd-volta'));
    for (const b of document.querySelectorAll('.lvbar')) b.classList.remove('oculta');
    document.body.classList.remove('lv-limpa');
    view.classList.add('reading');
    document.body.classList.add('reading');
    aplicarZoom();
    curPage = p;
    lvbPg();
    irPara(p);
  }
  // espera o layout novo antes de rolar (senão a página lida pelo meio da tela fica errada)
  function irPara(p) {
    curPage = p;
    const vez = ++idas, ir = () => { if (vez !== idas) return; scrollToPage(p); curPage = p; lvbPg(); };
    requestAnimationFrame(() => requestAnimationFrame(ir));
    setTimeout(ir, 250);
  }
  function sairLeitura() {
    if (!lendo) return;
    lendo = false;
    const p = curPage;
    fecharDrawer(false);
    view.classList.remove('reading');
    document.body.classList.remove('reading');
    casaView.pai.insertBefore(view, casaView.depois);
    for (const c of casas.slice().reverse()) c.pai.insertBefore(c.n, c.depois && c.depois.parentNode === c.pai ? c.depois : null);
    irPara(p);
  }
  function mudarZoom(d) {
    largarZoom();
    const z = d > 0 ? ZOOMS.find((v) => v > lvz + 0.02) : ZOOMS.findLast((v) => v < lvz - 0.02);
    if (!z) return;
    if (!daZoom()) { lvz = z; aplicarZoom(); return; }
    pegarZoom(view.clientWidth / 2, view.clientHeight / 2); esticarZoom(z); largarZoom();
  }
  const noCelular = () => document.body.classList.contains('mob') || document.body.classList.contains('land')
    || window.innerWidth <= MOB_MAX
    || (matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) <= 600);
  // abrir um livro vindo da busca, das páginas salvas ou do selo de um campo: no celular já abre em tela cheia
  const abrirLeitura = (b, p) => {
    if (lendo) { if (telaCheia()) fecharDrawer(); openBook(b, p); irPara(p); return; }
    openBook(b, p);
    if (noCelular()) entrarLeitura();
  };
  $('#lv-read').addEventListener('click', entrarLeitura);
  window.__livroAbrir = abrirLeitura; // a Criação rápida abre a página do livro no leitor
  $('#lvb-sair').addEventListener('click', sairLeitura);
  const passo = (d) => { if (!temLivro()) return; const p = Math.min(LIVROS[curBook].paginas, Math.max(1, curPage + d)); openBook(curBook, p); irPara(p); };
  $('#lvb-prev').addEventListener('click', () => passo(-1));
  $('#lvb-next').addEventListener('click', () => passo(1));
  $('#lvb-pg').addEventListener('change', () => { const v = parseInt($('#lvb-pg').value, 10); if (v) { $('#lvb-pg').blur(); passo(v - curPage); } });
  $('#lvb-pg').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#lvb-pg').blur(); });
  const gavetaAberta = () => drawer.classList.contains('aberta');
  $('#lvb-menu').addEventListener('click', () => setDrawer(!gavetaAberta()));
  for (const s of ['#lvd-x', '#lvd-volta']) $(s).addEventListener('click', () => fecharDrawer());
  window.__livroLer = (b) => abrirLeitura(b, b === curBook ? curPage : 1); // a estante (publico/livros_local.js) abre o livro
  window.__livroAtual = () => curBook;
  // a lupa da barra de cima abre o painel na busca, já com o cursor no campo (e fecha, se a busca já está aberta)
  $('#lvb-busca').addEventListener('click', () => {
    if (gavetaAberta() && !$('#lv-pane-search').classList.contains('hide')) { fecharDrawer(); return; }
    if (!gavetaAberta()) setDrawer(true);
    switchPane('search');
  });
  $('#lv-book').addEventListener('change', () => { if (lendo) irPara(1); });
  // tocar na página esconde/mostra a barra (mais espaço pra ler)
  view.addEventListener('click', () => { if (!lendo || performance.now() - largou < 350 || view.classList.contains('lv-semlivro') || drawer.classList.contains('aberta')) return; const s = getSelection(); if (s && !s.isCollapsed && view.contains(s.anchorNode)) return; alternarBarraLeitura(); }); // some e volta em cubos (livros/barra-cubos.js)
  // a aba Livros agora é sempre o modo leitura (celular e PC); sair da aba sai da leitura
  addEventListener('sk:trocando-pagina', (e) => { if (e.detail.pagina !== 5) sairLeitura(); });
  addEventListener('sk:pagina', (e) => { if (e.detail.pagina === 5) entrarLeitura(); });
  $('#lvb-app').addEventListener('click', () => openMenu(true));
  $('#lvb-menos').addEventListener('click', () => mudarZoom(-1));
  $('#lvb-mais').addEventListener('click', () => mudarZoom(1));
  view.addEventListener('scroll', () => { if (lendo) setTimeout(lvbPg, 160); });
  aoEsc(30, () => { if (!lendo || !drawer.classList.contains('aberta')) return false; fecharDrawer(); return true; });
  aplicarZoom();

  // trocar de livro na lista leva pros Livros; quando a lista muda sozinha (papel, livros da mesa chegando:
  // publico/livros_local.js manda o change com detail.semPagina), só troca o livro, sem tirar a pessoa de onde está
  $('#lv-book').addEventListener('change', (e) => openBook($('#lv-book').value, 1, !(e.detail && e.detail.semPagina)));
  $('#lv-prev').addEventListener('click', () => openBook(curBook, curPage - 1));
  $('#lv-next').addEventListener('click', () => openBook(curBook, curPage + 1));
  $('#lv-go').addEventListener('click', () => openBook(curBook, parseInt($('#lv-page').value, 10) || 1));
  $('#lv-page').addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') openBook(curBook, parseInt(e.target.value, 10) || 1);
  });

  $('#lv-save').addEventListener('click', () => {
    if (!temLivro()) return;
    const p = Math.max(1, parseInt($('#lv-page').value, 10) || curPage);
    const ja = salvaEm(p);
    if (ja) { openModal(ja.id); return; } // a página já está salva: abre pra editar, em vez de salvar outra igual
    const m = { id: `m${Date.now()}`, book: curBook, page: p, title: `${LIVROS[curBook].nome} — pág. ${p}`, note: '', link: null, linkLabel: null };
    marks.push(m);
    persist();
    renderMarks();
    openModal(m.id);
  });

  // --- busca de texto nos livros (índice pré-gerado, carrega só quando precisa) ---
  const idxCache = {};
  addEventListener('livros-mudaram', (e) => {
    const d = e.detail || {};
    for (const k in idxCache) delete idxCache[k];
    const antes = curBook;
    if (d.abrir && LIVROS[d.abrir]) { if (d.abrir !== curBook) curPage = 1; curBook = d.abrir; } // o PDF que faltava volta na página salva
    if (naEstante(curBook)) fora = null;
    else if (!fora || curBook !== fora) curBook = daEstante()[0] || null;
    renderMarks();
    if (!curBook) { syncPageUi(); try { lvbPg(); } catch { /* leitor ainda não montado */ } if (window.__livroAviso) window.__livroAviso(null); return; }
    curPage = Math.min(Math.max(1, curPage), LIVROS[curBook].paginas);
    syncPageUi();
    try { lvbPg(); } catch { /* leitor ainda não montado */ }
    const mexeu = curBook !== antes || d.abrir || (d.ids || []).includes(curBook);
    // na rolagem, refaz a pilha de páginas se o livro mudou (ou se ainda não tinha: a estante estava vazia)
    if (scrollMode) { if (mexeu || d.inicio || !view.querySelector('.lv-stack')) { buildStack(); scrollToPage(curPage); } }
    else if (mexeu || d.inicio) setLivroSrc(frame, curBook, curPage);
    if (window.__livroAviso) window.__livroAviso(curBook);
  });
  function loadIdx(book) {
    if (idxCache[book]) return idxCache[book];
    if (window.__livroIdxLoad) return (idxCache[book] = window.__livroIdxLoad(book));
    idxCache[book] = new Promise((res) => {
      if (window.__LIVRO_IDX && window.__LIVRO_IDX[book]) return res(window.__LIVRO_IDX[book].p);
      const s = document.createElement('script');
      s.src = './livros/busca.js'; // índice de busca dos 3 livros num arquivo só
      s.onload = () => res((window.__LIVRO_IDX[book] || { p: [] }).p);
      s.onerror = () => res([]);
      document.head.append(s);
    });
    return idxCache[book];
  }

  const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const FOLD = { a: 'aàáâãäAÀÁÂÃÄ', e: 'eèéêëEÈÉÊË', i: 'iìíîïIÌÍÎÏ', o: 'oòóôõöOÒÓÔÕÖ', u: 'uùúûüUÙÚÛÜ', c: 'cçCÇ', n: 'nñNÑ' };
  function termRegex(term) {
    const pat = term.split('').map(ch => {
      for (const k in FOLD) if (FOLD[k].includes(ch)) return `[${FOLD[k]}]`;
      return ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }).join('');
    return new RegExp(pat, 'i');
  }

  const verEstante = () => { if (window.__livroEstante) window.__livroEstante(true); }; // true: agora com as capas
  function switchPane(which) {
    for (const k of ['saved', 'search', 'estante']) {
      $(`#lv-tab-${k}`).classList.toggle('active', k === which);
      $(`#lv-pane-${k}`).classList.toggle('hide', k !== which);
    }
    if (which === 'search') $('#lv-q').focus();
    if (which === 'estante') verEstante();
  }
  $('#lv-tab-estante').addEventListener('click', () => switchPane('estante'));
  $('#lv-tab-saved').addEventListener('click', () => switchPane('saved'));
  $('#lv-tab-search').addEventListener('click', () => switchPane('search'));

  // Procura enquanto a pessoa digita, um instante depois da última letra. Cada busca nova (ou o campo limpo) cancela a
  // anterior, então um resultado atrasado nunca entra por cima; e ela trabalha em fatias, pra digitação não travar.
  let vezBusca = 0, digitando = 0, avisoBusca = 0;
  const semAcento = new WeakMap(); // o texto das páginas de cada livro já preparado pra comparar
  function preparo(pages) { if (!semAcento.has(pages)) semAcento.set(pages, []); return semAcento.get(pages); }
  function pararBusca() { clearTimeout(digitando); clearTimeout(avisoBusca); return ++vezBusca; }
  async function runSearch() {
    const vez = pararBusca();
    const raw = $('#lv-q').value.trim();
    const box = $('#lv-results');
    const terms = norm(raw).split(/\s+/).filter(Boolean);
    // Mais de uma palavra: vale a frase inteira, com a última palavra podendo estar pela metade. Só se ela não existe em lugar
    // nenhum é que valem as páginas com todas as palavras soltas. As marcas e as setas seguem a mesma regra da lista.
    const frase = terms.length > 1 ? terms.join(' ') : '';
    if (!frase) buscar(terms);
    if (!terms.length) { box.replaceChildren(el('div', 'lv-empty', 'Digite uma palavra pra buscar.')); return; }
    const books = $('#lv-qall').checked ? daEstante() : (temLivro() ? [curBook] : []);
    avisoBusca = setTimeout(() => box.replaceChildren(el('div', 'lv-empty', 'Buscando…')), 250); // só quando demora: senão a lista piscaria a cada letra
    let fatia = performance.now();
    const inteiras = [], soltas = []; // [livro, páginas, número]
    for (const b of books) {
      const pages = await loadIdx(b);
      if (vez !== vezBusca) return;
      const prontos = preparo(pages);
      for (let i = 0; i < pages.length; i++) {
        if (performance.now() - fatia > 10) {
          await new Promise((ok) => setTimeout(ok));
          if (vez !== vezBusca) return;
          fatia = performance.now();
        }
        const t = (prontos[i] ??= norm(pages[i]));
        if (frase && t.includes(frase)) inteiras.push([b, pages, i]);
        else if (!inteiras.length && terms.every((x) => t.includes(x))) soltas.push([b, pages, i]);
      }
    }
    const semFrase = frase && !inteiras.length, achou = inteiras.length ? inteiras : soltas, total = achou.length;
    if (semFrase) { const longas = terms.filter((x) => x.length > 2); buscar(longas.length ? longas : terms, terms); } else if (frase) buscar([frase]);
    const frag = document.createDocumentFragment(), procura = termRegex(buscadas[0]);
    for (const [b, pages, i] of achou.slice(0, 60)) {
      const m = pages[i].match(procura);
      const at = m ? m.index : 0, len = m ? m[0].length : buscadas[0].length;
      const a = Math.max(0, at - 60), z = Math.min(pages[i].length, at + len + 100);
      const item = el('button', 'bres'); item.type = 'button';
      item.append(el('span', 'bp', String(i + 1)));
      const txt = el('div', 'bs-col'), snip = el('div', 'bs');
      if (books.length > 1) { const bl = el('div', 'bl'); bl.textContent = LIVROS[b].nome; txt.append(bl); }
      if (a > 0) snip.append('…');
      snip.append(document.createTextNode(pages[i].slice(a, at)));
      const achado = el('b'); achado.textContent = pages[i].slice(at, at + len); snip.append(achado); // texto do PDF: nunca vira HTML
      snip.append(document.createTextNode(pages[i].slice(at + len, z)));
      if (z < pages[i].length) snip.append('…');
      txt.append(snip); item.append(txt);
      item.setAttribute('aria-label', `Página ${i + 1}, ${LIVROS[b].nome}`);
      item.addEventListener('click', () => abrirLeitura(b, i + 1));
      frag.append(item);
    }
    clearTimeout(avisoBusca);
    contarAchados();
    box.innerHTML = '';
    if (!total) { const nada = el('div', 'lv-empty'); nada.textContent = `Nada encontrado pra “${raw}”.`; box.append(nada); return; }
    const conta = el('div', 'lv-conta'), limpa = el('button', 'lv-limpar', 'Limpar'); limpa.type = 'button';
    const quantas = el('span'); quantas.textContent = semFrase ? `“${raw}” não aparece inteiro. ${total} página${total > 1 ? 's têm' : ' tem'} todas as palavras` : `${total} página${total > 1 ? 's' : ''} com “${raw}”`;
    limpa.addEventListener('click', () => { $('#lv-q').value = ''; limparBusca(); $('#lv-q').focus(); });
    conta.append(quantas, limpa); box.append(conta);
    box.append(frag);
    if (total > 60) box.append(el('div', 'lv-empty', `Mais ${total - 60} resultados. Escreva mais uma palavra pra chegar mais perto.`));
    status.textContent = `Busca: ${total} resultado${total > 1 ? 's' : ''} pra “${raw}”`;
  }
  function limparBusca() { pararBusca(); buscar([]); $('#lv-results').replaceChildren(); }
  $('#lv-q').addEventListener('input', () => {
    if ($('#lv-q').value.trim().length < 2) { limparBusca(); return; } // apagou, ou só uma letra (acharia o livro todo; com Enter ela vale)
    pararBusca(); digitando = setTimeout(runSearch, 200);
  });
  $('#lv-qall').addEventListener('change', () => { if ($('#lv-q').value.trim()) runSearch(); });
  $('#lv-qgo').addEventListener('click', runSearch);
  $('#lv-q').addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') runSearch();
  });

  // --- grupos das páginas salvas ---
  // Cada página pode estar num grupo (m.grupo = nome). Os grupos (nome e cor) ficam numa lista própria, junto das
  // páginas salvas, só no aparelho. Na lista: uma linha fininha por grupo (nome na cor dele, quantas) que abre e
  // fecha; o + quase transparente cria um grupo ali mesmo; segurar (ou botão direito) no nome renomeia, troca a cor
  // ou apaga; a página muda de grupo arrastando o card (no toque, segurando um instante). A cor sai de uma barra (matiz).
  const GRUPOS_KEY = LIVROS_KEY + '-grupos';
  let grupos = [];
  try { grupos = JSON.parse(localStorage.getItem(GRUPOS_KEY) || '[]'); if (!Array.isArray(grupos)) grupos = []; } catch { grupos = []; }
  const corDe = (h) => `hsl(${Math.round(h)} 72% 58%)`;
  const grupo = (nome) => grupos.find((g) => g.nome === nome);
  // página com grupo que não está na lista (backup antigo, outro aparelho): o grupo volta com uma cor
  for (const m of marks) if (m.grupo && !grupo(m.grupo)) grupos.push({ nome: m.grupo, h: (grupos.length * 67) % 360 });
  const guardarGrupos = () => { try { localStorage.setItem(GRUPOS_KEY, JSON.stringify(grupos)); scheduleSave(); } catch { /* cheio: fica na memória */ } };
  const abertos = new Set();
  let criando = false, menuDe = null;

  // a barra de cor: um trilho com as cores e um tracinho na escolhida; toca ou arrasta
  function barraCor(h, aoMudar) {
    const b = el('div', 'lv-cor');
    b.setAttribute('role', 'slider'); b.setAttribute('aria-label', 'Cor do grupo'); b.tabIndex = 0;
    b.setAttribute('aria-valuemin', '0'); b.setAttribute('aria-valuemax', '360');
    const marca = el('span', 'lv-cor-marca'); b.append(marca);
    const por = (v) => { h = ((v % 360) + 360) % 360; marca.style.left = `${(h / 360) * 100}%`; b.setAttribute('aria-valuenow', String(Math.round(h))); aoMudar(h); };
    const doPonto = (e) => { const r = b.getBoundingClientRect(); por(Math.max(0, Math.min(359, ((e.clientX - r.left) / r.width) * 360))); };
    b.addEventListener('pointerdown', (e) => { b.setPointerCapture(e.pointerId); doPonto(e); e.preventDefault(); });
    b.addEventListener('pointermove', (e) => { if (b.hasPointerCapture(e.pointerId)) doPonto(e); });
    b.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') { por(h + 12); e.preventDefault(); } else if (e.key === 'ArrowLeft') { por(h - 12); e.preventDefault(); } e.stopPropagation(); });
    marca.style.left = `${(h / 360) * 100}%`; b.setAttribute('aria-valuenow', String(Math.round(h)));
    return b;
  }
  // linha de criar grupo (na lista e na janela da página salva)
  function criador(aoCriar, aoCancelar) {
    let h = (grupos.length * 67 + 140) % 360;
    const box = el('div', 'lv-criar');
    const nome = el('input', 'lv-criar-nome'); nome.type = 'text'; nome.maxLength = 40; nome.placeholder = 'Nome do grupo'; nome.setAttribute('aria-label', 'Nome do grupo');
    nome.style.color = corDe(h);
    const rot = el('span', 'lv-criar-rot'); rot.textContent = 'Cor do grupo';
    const barra = barraCor(h, (v) => { h = v; nome.style.color = corDe(h); });
    const ok = el('button', 'lv-criar-ok'); ok.type = 'button'; ok.textContent = 'Criar';
    const nao = el('button', 'lv-criar-nao'); nao.type = 'button'; nao.textContent = 'Cancelar';
    const criar = () => {
      const n = nome.value.trim().slice(0, 40);
      if (!n) { nome.focus(); return; }
      if (!grupo(n)) { grupos.push({ nome: n, h: Math.round(h) }); guardarGrupos(); }
      aoCriar(n);
    };
    ok.addEventListener('click', criar);
    nao.addEventListener('click', aoCancelar);
    nome.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') criar(); if (e.key === 'Escape') aoCancelar(); });
    const bts = el('div', 'lv-criar-bts'); bts.append(ok, nao);
    box.append(nome, rot, barra, bts);
    setTimeout(() => nome.focus(), 30);
    return box;
  }
  // menu de um grupo: renomear, cor, apagar (apagar não apaga as páginas: vão pra "Outros")
  function menuGrupo(g) {
    const box = el('div', 'lv-gmenu');
    const ren = el('button', ''); ren.type = 'button'; ren.textContent = 'Renomear';
    ren.addEventListener('click', async () => {
      const novo = ((await pedirTexto('Novo nome do grupo', { sim: 'Renomear', valor: g.nome })) || '').trim().slice(0, 40);
      if (!novo || novo === g.nome) return;
      if (grupo(novo)) { status.textContent = `Já existe um grupo “${novo}”.`; return; }
      for (const m of marks) if (m.grupo === g.nome) m.grupo = novo;
      if (abertos.delete(g.nome)) abertos.add(novo);
      g.nome = novo; menuDe = null; guardarGrupos(); persist(); renderMarks();
    });
    const cor = el('div', 'lv-gmenu-cor'); const rc = el('span', ''); rc.textContent = 'Cor';
    cor.append(rc, barraCor(g.h, (h) => { g.h = Math.round(h); guardarGrupos(); const n = document.querySelector(`.lv-grupo[data-g="${CSS.escape(g.nome)}"] .lv-grupo-nome`); if (n) { n.style.color = corDe(h); n.parentNode.style.setProperty('--g', corDe(h)); } for (const c of document.querySelectorAll(`.bmark[data-g="${CSS.escape(g.nome)}"]`)) c.style.setProperty('--g', corDe(h)); }));
    const apa = el('button', 'lv-gmenu-apagar'); apa.type = 'button'; apa.textContent = 'Apagar grupo';
    apa.addEventListener('click', async () => {
      if (!(await confirmar(`Apagar o grupo “${g.nome}”? As páginas dele vão pra “Outros”.`))) return;
      for (const m of marks) if (m.grupo === g.nome) delete m.grupo;
      grupos = grupos.filter((x) => x !== g); menuDe = null; guardarGrupos(); persist(); renderMarks();
    });
    box.append(ren, cor, apa);
    return box;
  }
  // arrastar pra reorganizar. Página: de qualquer ponto do card (menos os botões), solta em cima de outra página
  // (fica antes ou depois dela, no grupo dela) ou no nome de um grupo (vai pro fim dele). Grupo: arrasta a linha do
  // nome e solta antes ou depois de outro. Mouse: arrasta ao mexer; toque: segura um instante e arrasta (passar o
  // dedo direto continua rolando a lista). No grupo, segurar sem mexer abre o menu dele.
  function arrastar(alca, { pode = () => true, alvoDe, soltar, segurou }) {
    let ini = null, ativo = false, alvo = null, lado = '', timer = null, guardou = false;
    const limpar = () => { if (alvo) alvo.classList.remove('alvo', 'antes', 'depois'); alvo = null; lado = ''; };
    const comecar = () => { ativo = true; alca.classList.add('arrastando'); if (navigator.vibrate) try { navigator.vibrate(15); } catch { /* ok */ } };
    const fim = (soltou) => {
      clearTimeout(timer); timer = null;
      const a = alvo, l = lado, foi = ativo;
      limpar(); alca.classList.remove('arrastando'); ativo = false;
      if (foi && soltou && a) soltar(a, l);
      else if (!foi && soltou && guardou && segurou) segurou();
      ini = null; guardou = false;
      if (foi) alca.dataset.arrastou = '1';
    };
    alca.addEventListener('pointerdown', (e) => {
      if (e.button > 0 || !pode() || e.target.closest('button:not(.lv-grupo),a,input,select,textarea')) return;
      ini = { x: e.clientX, y: e.clientY, id: e.pointerId, toque: e.pointerType !== 'mouse' };
      delete alca.dataset.arrastou;
      if (ini.toque) timer = setTimeout(() => { if (ini) { guardou = true; try { alca.setPointerCapture(ini.id); } catch { /* ok */ } if (navigator.vibrate) try { navigator.vibrate(10); } catch { /* ok */ } } }, 380);
    });
    alca.addEventListener('pointermove', (e) => {
      if (!ini || e.pointerId !== ini.id) return;
      const longe = Math.hypot(e.clientX - ini.x, e.clientY - ini.y) > 6;
      if (!ativo) {
        if (ini.toque && !guardou) { if (longe) { clearTimeout(timer); ini = null; } return; } // mexeu antes de segurar: é rolagem
        if (!longe) return;
        comecar(); try { alca.setPointerCapture(e.pointerId); } catch { /* ok */ }
      }
      const sob = document.elementFromPoint(e.clientX, e.clientY);
      const novo = sob && alvoDe(sob);
      let nl = '';
      if (novo) { const r = novo.getBoundingClientRect(); nl = e.clientY < r.top + r.height / 2 ? 'antes' : 'depois'; }
      if (novo !== alvo || nl !== lado) { limpar(); alvo = novo; lado = nl; if (alvo) alvo.classList.add('alvo', lado); }
    });
    alca.addEventListener('pointerup', () => fim(true));
    alca.addEventListener('pointercancel', () => fim(false));
    alca.addEventListener('touchmove', (e) => { if (ativo || guardou) e.preventDefault(); }, { passive: false });
    alca.addEventListener('contextmenu', (e) => { if (ini && ini.toque) e.preventDefault(); });
  }
  function arrastavel(m, card) {
    arrastar(card, {
      alvoDe: (x) => { const c = x.closest('#lv-marks .bmark'); if (c && c !== card) return c; return x.closest('#lv-marks .lv-grupo'); },
      soltar: (a, lado) => {
        marks = marks.filter((x) => x !== m);
        if (a.classList.contains('bmark')) {
          const t = marks.find((x) => x.id === a.dataset.id);
          const n = t && t.grupo && grupo(t.grupo) ? t.grupo : '';
          if (n) m.grupo = n; else delete m.grupo;
          const k = t ? marks.indexOf(t) + (lado === 'depois' ? 1 : 0) : marks.length;
          marks.splice(k, 0, m);
        } else {
          const n = a.dataset.g || '';
          if (n) { m.grupo = n; abertos.add(n); } else delete m.grupo;
          marks.push(m);
        }
        persist(); renderMarks();
      },
    });
  }
  function cardMarca(m) {
      const item = el('div', 'bmark');
      item.dataset.id = m.id;
      const g = m.grupo && grupo(m.grupo);
      if (g) item.dataset.g = g.nome;
      if (grupos.length) item.style.setProperty('--g', g ? corDe(g.h) : 'var(--tx3)'); // a beirada continua a da tira do grupo
      // tocar na linha abre a página; é um div (e não um botão) porque a linha inteira também arrasta
      const linha = el('div', 'bm-linha'); linha.tabIndex = 0; linha.setAttribute('role', 'button');
      const num = el('span', 'bm-n'); num.textContent = String(m.page); linha.append(num);
      const bt = el('div', 'bt'); bt.textContent = !m.title || m.title === `${LIVROS[m.book] ? LIVROS[m.book].nome : m.book} — pág. ${m.page}` ? `Página ${m.page}` : m.title; linha.append(bt); // o nome do livro já vem embaixo
      const bi = el('div', 'bi'); bi.textContent = m.note || (LIVROS[m.book] ? LIVROS[m.book].nome : m.book); linha.append(bi);
      linha.setAttribute('aria-label', `Abrir a página ${m.page}, ${bt.textContent}`);
      const abrir = () => { if (item.dataset.arrastou) { delete item.dataset.arrastou; return; } abrirLeitura(m.book, m.page); };
      linha.addEventListener('click', abrir);
      linha.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); abrir(); } });
      // Editar e Excluir ficam atrás dos três pontinhos
      const btns = el('div', 'bbtns'); btns.hidden = true;
      const pts = el('button', 'bm-pts'); pts.type = 'button'; pts.title = 'Editar ou excluir'; pts.setAttribute('aria-label', pts.title); pts.setAttribute('aria-expanded', 'false');
      pts.addEventListener('click', () => { btns.hidden = !btns.hidden; pts.setAttribute('aria-expanded', String(!btns.hidden)); });
      const vinc = el('button', 'bm-link', '<i class="ic ic-vincular" aria-hidden="true"></i>'); vinc.type = 'button';
      vinc.title = m.link ? `Vinculado a “${m.linkLabel || m.link}” — toque pra trocar o campo` : 'Vincular a um campo da ficha';
      vinc.setAttribute('aria-label', vinc.title);
      if (m.link) item.classList.add('ligado');
      vinc.addEventListener('click', () => startLinkMode(m.id));
      const editar = el('button', '', 'Editar'); editar.type = 'button';
      editar.addEventListener('click', () => openModal(m.id));
      const del = el('button', 'danger', 'Excluir'); del.type = 'button';
      del.addEventListener('click', async () => {
        if (!(await confirmar(`Excluir a marcação “${m.title}”?`))) return;
        marks = marks.filter(x => x.id !== m.id);
        persist();
        renderMarks();
      });
      btns.append(editar, del);
      item.append(linha, vinc, pts, btns);
      arrastavel(m, item);
      return item;
  }
  function linhaGrupo(nome, n) {
    const g = nome ? grupo(nome) : null;
    const aberto = abertos.has(nome);
    const cab = el('button', 'lv-grupo'); cab.type = 'button';
    cab.dataset.g = nome;
    cab.setAttribute('aria-expanded', aberto ? 'true' : 'false');
    const nm = el('span', 'lv-grupo-nome'); nm.textContent = nome || 'Outros';
    if (g) nm.style.color = corDe(g.h);
    const ct = el('span', 'lv-grupo-n'); ct.textContent = String(n);
    cab.style.setProperty('--g', g ? corDe(g.h) : 'var(--tx3)');
    cab.append(el('span', 'lv-grupo-seta'), nm, ct);
    if (g) cab.append(el('span', 'lv-grupo-pts')); // o mesmo menu de segurar (ou do botão direito), à vista
    cab.addEventListener('click', (e) => { if (g && !cab.dataset.arrastou && !cab.dataset.segurou && e.target.closest('.lv-grupo-pts')) { menuDe = menuDe === g.nome ? null : g.nome; renderMarks(); return; } if (cab.dataset.arrastou || cab.dataset.segurou) { delete cab.dataset.arrastou; delete cab.dataset.segurou; return; } if (abertos.has(nome)) abertos.delete(nome); else abertos.add(nome); renderMarks(); });
    if (g) {
      const abrirMenu = () => { cab.dataset.segurou = '1'; menuDe = menuDe === g.nome ? null : g.nome; renderMarks(); };
      cab.addEventListener('contextmenu', (e) => { e.preventDefault(); if (e.pointerType !== 'touch' && e.pointerType !== 'pen') abrirMenu(); }); // no toque, o menu é segurar sem mexer
      arrastar(cab, {
        alvoDe: (x) => { const l = x.closest('#lv-marks .lv-grupo'); return l && l !== cab && l.dataset.g ? l : null; },
        soltar: (a, lado) => {
          const t = grupo(a.dataset.g); if (!t) return;
          grupos = grupos.filter((x) => x !== g);
          grupos.splice(grupos.indexOf(t) + (lado === 'depois' ? 1 : 0), 0, g);
          guardarGrupos(); renderMarks();
        },
        segurou: abrirMenu,
      });
    }
    return cab;
  }
  // no PC a barra da leitura cabe no meio da barra de cima; em janela estreita, ou com botões bem grandes, fica embaixo
  function umaBarra() {
    const zb = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--zb')) || 1.25;
    document.documentElement.classList.toggle('lv-uma', innerHeight >= 500 && innerWidth >= Math.max(700, 800 * zb)); // celular deitado tem menos de 500 de altura
    document.documentElement.classList.toggle('lv-larga', innerWidth >= 980 * zb); // cabe o nome da conta ao lado dela
  }
  addEventListener('resize', umaBarra); addEventListener('sk-botoes', umaBarra); umaBarra();
  // ---- a régua da leitura: onde você está no livro e onde estão as páginas salvas, na cor do grupo ----
  const salvaEm = (p) => marks.find((m) => m.book === curBook && m.page === p);
  function pintarRegua() {
    const r = $('#lvregua'), n = temLivro() ? LIVROS[curBook].paginas : 0;
    r.style.setProperty('--p', n ? `${(curPage / n) * 100}%` : '0');
    r.replaceChildren(...marks.filter((m) => n && m.book === curBook).map((m) => {
      const i = el('i'), g = m.grupo && grupo(m.grupo);
      if (g) i.style.background = corDe(g.h);
      i.style.left = `${((m.page - 0.5) / n) * 100}%`;
      return i;
    }));
    const ja = !!salvaEm(curPage);
    for (const [s, txt] of [['#lv-save', ja ? `Editar a página ${curPage}, já salva` : `Salvar página ${curPage}`], ['#lvb-salvar', ja ? 'Salva' : 'Salvar']]) {
      const b = $(s); b.classList.toggle('active', !ja); b.disabled = !temLivro(); b.querySelector('span').textContent = txt;
    }
    $('#lvb-salvar').setAttribute('aria-label', ja ? `Editar a página ${curPage}, já salva` : `Salvar a página ${curPage}`);
    $('#lvd-volta span').textContent = view.classList.contains('lv-semlivro') || !temLivro() ? 'Voltar' : `Voltar pra página ${curPage}`;
  }
  $('#lvb-salvar').addEventListener('click', () => $('#lv-save').click());

  function renderMarks() {
    // página salva de um livro que saiu do aparelho: o nome sai do título de fábrica, pra ela abrir o aviso daquele livro
    for (const m of marks) if (!LIVROS[m.book]) LIVROS[m.book] = { nome: (/^(.+) — pág\. \d+$/.exec(m.title || '') || [])[1] || 'Livro fora do aparelho', paginas: Math.max(...marks.filter((x) => x.book === m.book).map((x) => x.page)), dim: [612, 792], local: false };
    pintarRegua();
    const list = $('#lv-marks');
    list.innerHTML = '';
    const mais = el('button', 'lv-grupo-mais'); mais.type = 'button'; mais.textContent = 'Novo grupo';
    mais.addEventListener('click', () => { criando = true; renderMarks(); });
    const fimDaLista = () => list.append(criando ? criador((n) => { criando = false; abertos.add(n); renderMarks(); }, () => { criando = false; renderMarks(); }) : mais);
    if (!marks.length && !grupos.length) {
      list.append(el('div', 'lv-empty', '<b>Nenhuma página salva</b>Vá até uma página importante e toque em Salvar página. Ela fica guardada aqui.'));
      fimDaLista();
      renderBadges();
      return;
    }
    if (!grupos.length) {
      for (const m of marks) list.append(cardMarca(m));
      fimDaLista();
      renderBadges();
      return;
    }
    const nomes = [...grupos.map((g) => g.nome), '']; // "Outros" fica sempre, mesmo vazio (dá pra soltar página nele)
    for (const nome of nomes) {
      const doGrupo = marks.filter((m) => (m.grupo && grupo(m.grupo) ? m.grupo : '') === nome);
      list.append(linhaGrupo(nome, doGrupo.length));
      if (nome && menuDe === nome) list.append(menuGrupo(grupo(nome)));
      if (abertos.has(nome)) for (const m of doGrupo) list.append(cardMarca(m));
    }
    fimDaLista();
    renderBadges();
  }

  // --- selos nos campos vinculados da ficha ---
  const bookSvg = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19V5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zm0 0a2 2 0 0 0 2 2h13"/></svg>';

  function renderBadges() {
    document.querySelectorAll('.bkbadge').forEach(b => b.remove());
    document.querySelectorAll('.tem-selo').forEach(h => h.classList.remove('tem-selo'));
    for (const m of marks) {
      if (!m.link) continue;
      const inp = document.querySelector(`[data-f="${CSS.escape(m.link)}"]`);
      if (!inp) continue;
      const host = inp.closest('[data-label]'); // a caixa do campo na ficha (qualquer sistema)
      if (!host) continue;
      const b = el('button', 'bkbadge');
      b.type = 'button';
      b.title = `${m.title} — 1 clique abre a página · 2 cliques editam`;
      b.innerHTML = bookSvg;
      wireBadge(b, m);
      host.append(b);
      host.classList.add('tem-selo');
    }
  }

  function wireBadge(b, m) {
    b.addEventListener('pointerdown', (e) => e.stopPropagation());
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      if (clickTimer) { // segundo clique = duplo → edita a marcação
        clearTimeout(clickTimer);
        clickTimer = null;
        openModal(m.id);
        return;
      }
      clickTimer = setTimeout(() => { clickTimer = null; abrirLeitura(m.book, m.page); }, 280); // clique único → abre a página do livro
    });
  }

  // --- modo vincular: o próximo clique num campo da ficha recebe o selo ---
  function startLinkMode(id) {
    showPage(0); // o campo fica na ficha: sai do leitor e vai pra página do personagem
    linkModeFor = id;
    $('#linkbar').classList.add('open');
  }
  function stopLinkMode() {
    linkModeFor = null;
    $('#linkbar').classList.remove('open');
  }
  document.addEventListener('click', (e) => {
    if (!linkModeFor) return;
    const host = e.target.closest('[data-label]');
    if (!host || !host.closest('.sheet')) return; // cliques fora da ficha (menu, abas…) passam normal
    e.preventDefault();
    e.stopPropagation();
    const inp = host.querySelector('[data-f]');
    if (!inp) return;
    const m = marks.find(x => x.id === linkModeFor);
    if (m) {
      m.link = inp.dataset.f;
      m.linkLabel = host.dataset.label || inp.dataset.f;
      persist();
      renderMarks();
      status.textContent = `Página vinculada a “${m.linkLabel}” — 1 clique no selo abre o livro · 2 cliques editam`;
    }
    stopLinkMode();
  }, true);
  aoEsc(70, () => { if (!linkModeFor) return false; stopLinkMode(); return true; });
  $('#linkbar-x').addEventListener('click', (e) => { e.stopPropagation(); stopLinkMode(); });

  // --- janela da página salva: a própria página do livro de fundo, número e título por cima, o grupo e a nota ---
  let grupoEscolhido = '';
  function pintarFoto() {
    const book = $('#bk-book').value, p = Math.max(1, parseInt($('#bk-page').value, 10) || 1);
    $('#bk-num').textContent = String(p);
    $('#bk-livro').textContent = LIVROS[book] ? LIVROS[book].nome : '';
    const img = $('#bk-img');
    img.removeAttribute('src');
    if (LIVROS[book]) setLivroSrc(img, book, p);
  }
  { const img = $('#bk-img'); img.addEventListener('load', () => img.classList.add('ok')); img.addEventListener('error', () => img.classList.remove('ok')); }
  // o título que ainda é o de fábrica ("Livro — pág. N") acompanha o livro e a página; escreveu outro, fica o seu
  let tituloAuto = false;
  const tituloPadrao = () => { const bk = $('#bk-book').value; return `${LIVROS[bk] ? LIVROS[bk].nome : bk} — pág. ${Math.max(1, parseInt($('#bk-page').value, 10) || 1)}`; };
  const mudouPagina = () => { if (tituloAuto) $('#bk-title').value = tituloPadrao(); pintarFoto(); };
  $('#bk-book').addEventListener('change', mudouPagina);
  $('#bk-page').addEventListener('input', mudouPagina);
  $('#bk-title').addEventListener('input', () => { tituloAuto = false; });
  function pintarGrupos() {
    const box = $('#bk-grupos'); box.replaceChildren();
    const q = $('#bk-busca-txt').hidden ? '' : $('#bk-busca-txt').value.trim().toLowerCase();
    const opc = (nome, cor) => {
      const b = el('button', 'bk-g'); b.type = 'button';
      b.textContent = nome || 'Outros';
      if (cor) b.style.setProperty('--g', cor);
      b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', grupoEscolhido === nome ? 'true' : 'false');
      b.addEventListener('click', () => { grupoEscolhido = nome; pintarGrupos(); });
      box.append(b);
    };
    if (!q) opc('', '');
    for (const g of grupos) if (!q || g.nome.toLowerCase().includes(q)) opc(g.nome, corDe(g.h));
    const mais = el('button', 'bk-g bk-g-mais'); mais.type = 'button'; mais.textContent = '+'; mais.setAttribute('aria-label', 'Criar grupo');
    mais.addEventListener('click', () => {
      const c = criador((n) => { grupoEscolhido = n; c.remove(); pintarGrupos(); }, () => c.remove());
      box.parentNode.insertBefore(c, box.nextSibling.nextSibling);
    });
    box.append(mais);
    trilho();
    const sel = box.querySelector('[aria-checked=true]'); if (sel) sel.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  function trilho() {
    const box = $('#bk-grupos'), t = $('#bk-trilho');
    const w = box.scrollWidth, v = box.clientWidth;
    t.parentNode.hidden = w <= v + 2;
    t.style.width = `${Math.max(12, (v / w) * 100)}%`;
    t.style.left = `${w > v ? (box.scrollLeft / w) * 100 : 0}%`;
  }
  $('#bk-grupos').addEventListener('scroll', trilho, { passive: true });
  $('#bk-busca').addEventListener('click', () => {
    const i = $('#bk-busca-txt'); i.hidden = !i.hidden; $('#bk-busca').setAttribute('aria-expanded', String(!i.hidden));
    if (!i.hidden) { i.value = ''; i.focus(); }
    pintarGrupos();
  });
  $('#bk-busca-txt').addEventListener('input', pintarGrupos);
  $('#bk-busca-txt').addEventListener('keydown', (e) => e.stopPropagation());
  function pintarVinculo(m) {
    $('#bk-vinc-txt').textContent = m.link ? (m.linkLabel || m.link) : 'Vincular';
    $('#bk-vinc').title = m.link ? 'Trocar o campo da ficha' : 'Vincular a um campo da ficha';
    $('#bk-unlink').hidden = !m.link;
    $('#bk-linkinfo').textContent = m.link ? `Vinculado a “${m.linkLabel || m.link}” na ficha.` : '';
  }
  function openModal(id) {
    const m = marks.find(x => x.id === id);
    if (!m) return;
    editing = id;
    $('#bk-title').value = m.title || '';
    opcoesLivros($('#bk-book'), m.book);
    $('#bk-book').value = m.book;
    $('#bk-page').value = m.page;
    $('#bk-note').value = m.note || '';
    tituloAuto = !m.title || /^.+ — pág\. \d+$/.test(m.title) && m.title === tituloPadrao();
    grupoEscolhido = m.grupo && grupo(m.grupo) ? m.grupo : '';
    $('#bk-busca-txt').hidden = true; $('#bk-busca').setAttribute('aria-expanded', 'false');
    for (const c of document.querySelectorAll('#bkmodal .lv-criar')) c.remove();
    pintarVinculo(m);
    pintarFoto();
    $('#bkmodal').classList.add('open');
    pintarGrupos();
  }
  function closeModal() { editing = null; $('#bkmodal').classList.remove('open'); }
  function salvarModal() {
    const m = marks.find(x => x.id === editing);
    if (!m) return null;
    m.title = $('#bk-title').value.trim();
    m.book = $('#bk-book').value;
    m.page = Math.max(1, parseInt($('#bk-page').value, 10) || 1);
    m.note = $('#bk-note').value;
    if (grupoEscolhido && grupo(grupoEscolhido)) { m.grupo = grupoEscolhido; abertos.add(grupoEscolhido); } else delete m.grupo;
    persist();
    renderMarks();
    return m;
  }
  $('#bk-save').addEventListener('click', () => { salvarModal(); closeModal(); });
  $('#bk-vinc').addEventListener('click', () => { const m = salvarModal(); closeModal(); if (m) startLinkMode(m.id); });
  $('#bk-unlink').addEventListener('click', () => {
    const m = marks.find(x => x.id === editing);
    if (m) { m.link = null; m.linkLabel = null; persist(); renderMarks(); pintarVinculo(m); }
  });
  $('#bk-del').addEventListener('click', async () => {
    const m = marks.find(x => x.id === editing);
    if (m && (await confirmar(`Excluir a marcação “${m.title}”?`))) {
      marks = marks.filter(x => x.id !== m.id);
      persist();
      renderMarks();
      closeModal();
    }
  });
  $('#bk-close').addEventListener('click', closeModal);
  $('#bkmodal').addEventListener('click', (e) => { if (e.target === e.currentTarget) closeModal(); });
  $('#bkmodal').addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); });
  aoEsc(80, () => { if (!$('#bkmodal').classList.contains('open')) return false; closeModal(); return true; });

  window.__livrosData = () => marks;
  window.__renderBadges = renderBadges;
  renderMarks();
}

setupLivros();

// ---------- puxador do livro no celular: a "barra de descer página" grande ----------
// No celular a barra de rolagem do navegador é fininha e quase não dá pra pegar. Na leitura do livro aparece um
// puxador na borda direita: arrastar desce e sobe o livro inteiro, com o número da página num balão do lado; tocar
// no trilho pula pra aquele ponto. Só no celular (no computador a barra normal já serve) e some com a gaveta aberta.

(() => {
  const view = document.getElementById('lv-view');
  if (!view) return;
  const trilho = document.createElement('div');
  trilho.className = 'lv-puxa';
  trilho.setAttribute('aria-hidden', 'true'); // a barra de cima já tem anterior, próxima e o número da página
  // a mão que aparece é pequena; a área de pegar com o dedo (.lv-puxa-pega, invisível) é maior que ela
  trilho.innerHTML = '<div class="lv-puxa-mov"><div class="lv-puxa-mao"><i></i><i></i><i></i></div><div class="lv-puxa-pega"></div><div class="lv-puxa-bal"></div></div>';
  document.body.append(trilho);
  const mov = trilho.querySelector('.lv-puxa-mov'), mao = trilho.querySelector('.lv-puxa-mao'), pegaEl = trilho.querySelector('.lv-puxa-pega'), bal = trilho.querySelector('.lv-puxa-bal');

  const noCelular = () => document.body.classList.contains('mob') || document.body.classList.contains('land')
    || innerWidth <= MOB_MAX || (matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) <= 600);
  const ativo = () => document.body.classList.contains('reading') && noCelular() && view.scrollHeight > view.clientHeight + 40;
  const curso = () => Math.max(1, trilho.clientHeight - mao.offsetHeight); // quanto a mão anda no trilho
  const fim = () => Math.max(1, view.scrollHeight - view.clientHeight);

  // página no meio da tela (igual à conta do leitor)
  function paginaAgora() {
    const imgs = view.querySelectorAll('.lv-stack img');
    if (!imgs.length) return null;
    const meio = view.scrollTop + view.clientHeight / 2;
    let p = imgs[0];
    for (const im of imgs) { if (im.offsetTop <= meio) p = im; else break; }
    return [+p.dataset.pg, imgs.length];
  }

  let arrastando = false, sumir = 0;
  function pintar() {
    const on = ativo();
    document.body.classList.toggle('lv-puxa-on', on);
    if (!on) return;
    mov.style.transform = `translateY(${Math.round((view.scrollTop / fim()) * curso())}px)`;
    const p = paginaAgora();
    if (p) bal.textContent = `${p[0]} / ${p[1]}`;
    // aparece forte enquanto rola e fica discreto parado
    trilho.classList.add('vivo');
    clearTimeout(sumir);
    if (!arrastando) sumir = setTimeout(() => trilho.classList.remove('vivo'), 1400);
  }

  function irPraY(y, meio) {
    const r = trilho.getBoundingClientRect();
    const f = Math.min(1, Math.max(0, (y - r.top - meio) / curso()));
    view.scrollTop = f * fim();
    pintar();
  }
  let pega = 0; // onde o dedo pegou a mão (pra ela não pular)
  pegaEl.addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation();
    arrastando = true; trilho.classList.add('arrastando', 'vivo');
    pega = e.clientY - mao.getBoundingClientRect().top;
    pegaEl.setPointerCapture(e.pointerId);
  });
  pegaEl.addEventListener('pointermove', (e) => { if (arrastando) irPraY(e.clientY, pega); });
  const soltar = () => { if (!arrastando) return; arrastando = false; trilho.classList.remove('arrastando'); pintar(); };
  pegaEl.addEventListener('pointerup', soltar);
  pegaEl.addEventListener('pointercancel', soltar);
  // tocar no trilho (fora da mão) pula pra lá
  trilho.addEventListener('pointerdown', (e) => { if (e.target === trilho) { e.preventDefault(); irPraY(e.clientY, mao.offsetHeight / 2); } });

  view.addEventListener('scroll', () => { if (document.body.classList.contains('lv-puxa-on') || ativo()) pintar(); }, { passive: true });
  addEventListener('resize', () => setTimeout(pintar, 400));
  // entrou ou saiu da leitura, abriu a gaveta, livro novo: confere de novo
  new MutationObserver(() => setTimeout(pintar, 60)).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  window.__livroPuxador = { pintar, ativo };
})();
/* ================= Criação rápida: ler as tabelas de rolagem do PDF que a pessoa carregou =================
   Nada do livro vem no site: quando o mestre toca em "Ler do PDF", as tabelas saem do PDF que está no aparelho dele e
   viram um ponto de partida pra ele conferir e corrigir no editor. Cada pedaço de texto do PDF tem posição:
   - uma tabela começa no "Roll" do cabeçalho; outra tabela com "Roll" do lado limita a largura dela;
   - o cabeçalho (às vezes em duas ou três linhas) dá as colunas; cada pedaço vai pra coluna de centro mais perto
     (as células são centralizadas);
   - os números na coluna do "Roll" (1, 2, … ou 1-2, 3-4…) dão as linhas; o texto de uma linha vai do meio entre o
     número dela e o anterior até o meio com o seguinte;
   - quadros do lado (exemplos, citações) começam bem à direita do cabeçalho e ficam de fora.
   Não depende do resto do site (os testes usam com o pdf.js no Node).
   itens: [{ s: texto, x, y, w }] de uma página (y cresce pra cima, como no PDF). */
function tabelasDaPagina(itens) {
  const its = itens.filter((i) => i.s && i.s.trim()).map((i) => ({ s: i.s, x: i.x, y: i.y, w: i.w || 0, f: i.f || '' }));
  // junta pedaços da mesma linha: espaço só quando há folga entre eles (o PDF corta palavras: "Hon" + "ra")
  const juntar = (lista) => {
    const ord = lista.slice().sort((a, b) => (Math.abs(a.y - b.y) > 2.5 ? b.y - a.y : a.x - b.x));
    let t = '', fim = null, y = null;
    for (const it of ord) {
      const s = it.s.trim();
      if (fim == null) t = s;
      else if (Math.abs(it.y - y) > 2.5 || it.x - fim > 1.5) t += ' ' + s;
      else t += s;
      fim = it.x + it.w; y = it.y;
    }
    return t.replace(/\s+/g, ' ').replace(/\s+([.,;:!?)])/g, '$1').replace(/([(])\s+/g, '$1').trim();
  };
  const NUM = /^(\d{1,2})(?:\s*[-–]\s*(\d{1,2}))?$/;
  const rolls = its.filter((i) => /^Roll\b/.test(i.s.trim()));
  const tabelas = [];
  for (const roll of rolls) {
    // números da coluna do Roll, de cima pra baixo, em sequência a partir do 1
    const nums = its.filter((i) => i !== roll && i.y < roll.y - 4 && i.x >= roll.x - 8 && i.x <= roll.x + 22 && NUM.test(i.s.trim()))
      .sort((a, b) => b.y - a.y);
    const linhas = [];
    // tabela de Nd6 (lesões críticas 2d6, andares da Arquitetura NET 3d6): "(Nd6)" logo embaixo do Roll, e as linhas
    // começam no N
    const nd = its.map((i) => /^\(?(\d)d(\d+)\)?$/i.exec(i.s.trim()) && Math.abs(i.y - (roll.y - 12)) < 8 && Math.abs(i.x - roll.x) < 20 ? /(\d)d(\d+)/i.exec(i.s) : null).find(Boolean);
    let esperado = nd ? +nd[1] : 1;
    for (const n of nums) {
      const m = NUM.exec(n.s.trim()), de = +m[1], ate = m[2] ? +m[2] : de;
      if (de !== esperado) { if (linhas.length) break; continue; }
      if (linhas.length && linhas[linhas.length - 1].y - n.y > 80) break; // longe demais: é outra coisa
      linhas.push({ de, ate, y: n.y, item: n });
      esperado = ate + 1;
    }
    if (linhas.length < 2) continue;
    // largura: até o próximo "Roll" à direita que comece antes de esta tabela acabar (tabelas lado a lado)
    const fimY = linhas[linhas.length - 1].y - 10;
    const vizinho = rolls.filter((r) => r !== roll && r.x > roll.x + 60 && r.y < roll.y + 80 && r.y > fimY).sort((a, b) => a.x - b.x)[0];
    const esq = roll.x - 12, dirMax = vizinho ? vizinho.x - 6 : Infinity;
    // cabeçalho: o que está na faixa do Roll (até 3 linhas) e acima da 1ª linha numerada
    const topoCab = roll.y + 16, baseCab = Math.max(linhas[0].y + 6, roll.y - 16);
    const cab = its.filter((i) => i !== roll && i.y <= topoCab && i.y >= baseCab && i.x > roll.x + 4 && i.x < dirMax && (!roll.f || i.f === roll.f) && !NUM.test(i.s.trim()) && !/▶|◀/.test(i.s));
    const restoRoll = roll.s.trim().replace(/^Roll\b\s*/, '');
    // colunas: pedaços do cabeçalho que se sobrepõem na horizontal são da mesma coluna
    const cols = [];
    const grupos = cab.slice().sort((a, b) => a.x - b.x);
    for (const it of grupos) {
      const c = cols.find((k) => it.x < k.fim + 4 && it.x + it.w > k.ini - 4);
      if (c) { c.itens.push(it); c.ini = Math.min(c.ini, it.x); c.fim = Math.max(c.fim, it.x + it.w); }
      else cols.push({ ini: it.x, fim: it.x + it.w, itens: [it] });
    }
    if (restoRoll) cols.unshift({ ini: roll.x + 20, fim: roll.x + roll.w, itens: [{ ...roll, s: restoRoll }] });
    if (!cols.length) continue;
    const dirCab = Math.max(...cols.map((c) => c.fim));
    const dir = Math.min(dirMax, dirCab + 38); // começo máximo de um pedaço que ainda é da tabela
    for (const c of cols) c.meio = (c.ini + c.fim) / 2;
    const colDe = (it) => { const m = it.x + it.w / 2; let k = 0, d = Infinity; cols.forEach((c, j) => { const dd = Math.abs(c.meio - m); if (dd < d) { d = dd; k = j; } }); return k; };
    // faixa de cada linha
    const passo = linhas.length > 1 ? (linhas[0].y - linhas[1].y) : 14;
    const baseCabReal = cab.length ? Math.min(...cab.map((i) => i.y)) : roll.y;
    const numeros = new Set(linhas.map((l) => l.item));
    const corpo = its.filter((i) => !numeros.has(i) && !cab.includes(i) && i !== roll && i.x >= esq && i.x < dir && !/▶|◀/.test(i.s));
    const saida = linhas.map((l, k) => {
      const cima = k === 0 ? Math.min(baseCabReal - 2, l.y + passo / 2 + 6) : (linhas[k - 1].y + l.y) / 2;
      const baixo = k === linhas.length - 1 ? l.y - Math.max(passo, 12) / 2 - 8 : (l.y + linhas[k + 1].y) / 2;
      const meus = corpo.filter((i) => i.y < cima && i.y >= baixo);
      const porCol = cols.map(() => []);
      for (const it of meus) porCol[colDe(it)].push(it);
      return { de: l.de, ate: l.ate, cols: porCol.map(juntar) };
    });
    // a última linha não pode engolir um parágrafo que vem depois: corta no 1º buraco grande
    // título: o "▶ … ◀" mais perto acima, na mesma faixa horizontal
    const setas = its.filter((i) => /▶/.test(i.s) && i.y > roll.y && i.y - roll.y < 200 && i.x < (vizinho ? vizinho.x : Infinity) && i.x + 220 > esq);
    const seta = setas.sort((a, b) => a.y - b.y)[0];
    let titulo = '';
    if (seta) titulo = juntar(its.filter((i) => Math.abs(i.y - seta.y) < 3 && i.x >= seta.x - 2 && i.x < Math.min(seta.x + 420, dirMax) && !/Role\s/i.test(i.s) && !/▶|◀/.test(i.s.trim())))
      .replace(/[▶◀]/g, '').trim();
    // dado: "Role 1dN" mais perto acima
    const roles = its.filter((i) => /Role\s+1?d\d+/i.test(i.s) && i.y > roll.y && i.y - roll.y < 90 && i.x < (vizinho ? vizinho.x : Infinity) && i.x + i.w > esq - 40);
    const role = roles.sort((a, b) => a.y - b.y)[0];
    const ult = linhas[linhas.length - 1];
    const dado = role ? +/Role\s+1?d(\d+)/i.exec(role.s)[1] : ult.ate;
    tabelas.push({ titulo, dado, ...(nd ? { rolagem: `${nd[1]}d${nd[2]}` } : {}), colunas: cols.map((c) => juntar(c.itens)), linhas: saida, y: roll.y, x: roll.x });
  }
  return tabelas.sort((a, b) => (Math.abs(a.y - b.y) > 60 ? b.y - a.y : a.x - b.x)).map(({ y, x, ...t }) => t);
}

/* Tabela "por Papel" (livro: perícias, armas, equipamento e cyberware de cada Papel): uma linha de cabeçalho com os
   nomes das opções (os Papéis), lado a lado, e embaixo de cada um a lista dele. nomes: os nomes das opções (de uma
   escolha), pra achar o cabeçalho (o livro às vezes escreve diferente: "Media"/"Mídia", "Nomad"/"Nômade").
   Devolve { 'nome da opção': { itens: [texto], niveis: [{ nome, nivel }], perda: { hum, emp } | null } }.
   - colunas: os nomes do cabeçalho; cada coluna vai até o meio com a vizinha
   - logo embaixo do cabeçalho, o que se repete em quase toda coluna ("Equipamento", "Habilidade Lvl") sai
   - niveis: quando a coluna tem números à direita, cada número é uma linha (perícia e nível)
   - itens: linha que quebra (vão pequeno, começa com "(", "ou" ou minúscula, ou a de cima acaba em "ou", "de"…)
     continua o item de cima; um vão grande na coluna acaba a tabela
   - "9 Humanidade Perdida (-1 EMP)" vira perda
   seguir(item, linha): o sistema pode dizer quando a linha de baixo ainda é o mesmo item (o livro quebra linhas de um
   jeito que só sabendo do que se trata: "Armadura Corporal" / "Blindagem Leve (SP11)") */
function gradeDaPagina(itens, nomes, seguir) {
  let its = itens.filter((i) => i.s && i.s.trim()).map((i) => ({ s: i.s, x: i.x, y: i.y, w: i.w || 0 }));
  const norm = (t) => String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const dist = (a, b) => {
    const m = a.length, n = b.length, d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
    for (let j = 1; j <= n; j++) d[0][j] = j;
    for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[m][n];
  };
  const alvo = nomes.map((n) => [n, norm(n)]).filter(([, k]) => k.length >= 3);
  const qual = (t) => { const k = norm(t); if (k.length < 3) return null; const c = alvo.find(([, a]) => a === k) || alvo.find(([, a]) => dist(a, k) <= (a.length > 5 ? 2 : 1)); return c ? c[0] : null; };
  // junta os pedaços de uma linha (o PDF corta palavras: "Concentra" + "ção"; "ou" é sempre palavra)
  const juntar = (lista) => {
    const ord = lista.slice().sort((a, b) => a.x - b.x);
    let t = '', fim = null, ant = '';
    for (const it of ord) {
      const s = it.s.trim();
      const gap = fim == null ? 0 : it.x - fim, letra = /^[a-zà-ú]$/.test(s) && gap < 5; // "Agent" + "e"
      t = fim == null ? s : ((gap > 1.5 && !letra) || /^ou$/i.test(s) || /^ou$/i.test(ant) ? `${t} ${s}` : t + s);
      fim = it.x + it.w; ant = s;
    }
    return t.replace(/\s+/g, ' ').replace(/\s+([.,;:!?)])/g, '$1').replace(/([(])\s+/g, '$1').trim();
  };
  const linhasDe = (lista) => {
    const ord = lista.slice().sort((a, b) => b.y - a.y), out = [];
    for (const it of ord) { const l = out[out.length - 1]; if (l && Math.abs(l.y - it.y) <= 3) l.its.push(it); else out.push({ y: it.y, its: [it] }); }
    return out.map((l) => ({ y: l.y, its: l.its, x: Math.min(...l.its.map((i) => i.x)), s: juntar(l.its) }));
  };
  // linhas de cabeçalho: 3 ou mais nomes na mesma altura
  const cand = its.map((i) => ({ ...i, op: qual(i.s) })).filter((i) => i.op);
  const cabs = [];
  for (const c of cand.sort((a, b) => b.y - a.y)) {
    const r = cabs.find((x) => Math.abs(x.y - c.y) <= 3);
    if (r) { if (!r.cols.some((k) => k.op === c.op)) r.cols.push(c); } else cabs.push({ y: c.y, cols: [c] });
  }
  const linhasCab = cabs.filter((r) => r.cols.length >= 3);
  const out = {};
  linhasCab.forEach((cab, ci) => {
    const cols = cab.cols.sort((a, b) => a.x - b.x).map((c) => ({ ...c, meio: c.x + c.w / 2 }));
    const larg = cols.length > 1 ? (cols[cols.length - 1].meio - cols[0].meio) / (cols.length - 1) : 160;
    let baixo = ci + 1 < linhasCab.length ? linhasCab[ci + 1].y + 8 : -Infinity;
    let doCorpo = its.filter((i) => i.y < cab.y - 2 && i.y > baixo);
    // um pedaço só que atravessa colunas: se é o mesmo texto repetido (um por coluna), divide; senão é parágrafo e a
    // tabela acaba ali
    const novos = [];
    for (const it of doCorpo) {
      if (it.w < larg * 1.4) continue;
      const cs = cols.filter((c) => c.meio > it.x && c.meio < it.x + it.w), k = cs.length, t = it.s.trim();
      const u = k > 1 ? t.slice(0, Math.round((t.length - (k - 1)) / k)) : '';
      if (k > 1 && u && Array(k).fill(u).join(' ') === t) { it.dividido = true; cs.forEach((c) => novos.push({ s: u, x: c.meio - 20, y: it.y, w: 40 })); }
    }
    const paragrafo = linhasDe(doCorpo.filter((i) => !i.dividido && cab.y - i.y >= 34)).find((l) => {
      const ord = l.its.slice().sort((a, b) => a.x - b.x);
      let ini = ord[0].x, fim = ord[0].x + ord[0].w;
      for (const it of ord.slice(1)) { if (it.x - fim > 6) { if (fim - ini > larg * 1.6) return true; ini = it.x; } fim = Math.max(fim, it.x + it.w); }
      return fim - ini > larg * 1.6;
    });
    if (paragrafo) baixo = Math.max(baixo, paragrafo.y + 2);
    doCorpo = doCorpo.filter((i) => !i.dividido && i.y > baixo).concat(novos);
    const corpoDe = (k) => {
      const ini = k ? (cols[k - 1].meio + cols[k].meio) / 2 : cols[k].meio - larg / 2;
      const fim = k + 1 < cols.length ? (cols[k].meio + cols[k + 1].meio) / 2 : cols[k].meio + larg / 2;
      return doCorpo.filter((i) => i.x + i.w / 2 >= ini && i.x + i.w / 2 < fim);
    };
    const corpos = cols.map((c, k) => linhasDe(corpoDe(k)));
    // o subtítulo que se repete logo embaixo do cabeçalho (só a primeira linha da coluna)
    const sub = (l) => l.slice(0, 1).filter((x) => cab.y - x.y < 34);
    const conta = {};
    corpos.forEach((ls) => new Set(sub(ls).flatMap((x) => [norm(x.s), ...x.its.map((i) => norm(i.s))])).forEach((k) => { conta[k] = (conta[k] || 0) + 1; }));
    const repete = (t) => (conta[norm(t)] || 0) >= Math.min(3, cols.length);
    cols.forEach((c, k) => {
      let ls = corpos[k].filter((x, j) => !(j === 0 && cab.y - x.y < 34 && (repete(x.s) || x.its.every((i) => repete(i.s)))));
      const r = out[c.op] = out[c.op] || { itens: [], niveis: [], perda: null };
      // perda de Humanidade (cyberware): sai antes de procurar o fim da tabela
      const tudo = ls.map((l) => l.s).join(' '), pm = /(\d+)\s*Humanidade\s*Perdida\s*\(\s*[-–]\s*(\d+)\s*EMP\s*\)/i.exec(tudo);
      if (pm) { r.perda = { hum: +pm[1], emp: +pm[2] }; ls = ls.filter((l) => !/Humanidade|Perdida/i.test(l.s)); }
      // um vão grande acaba a tabela da coluna
      const ate = [];
      for (const l of ls) { if (ate.length && ate[ate.length - 1].y - l.y > 36) break; ate.push(l); }
      ls = ate;
      // níveis: números sozinhos na direita da coluna
      const nums = ls.flatMap((l) => l.its).filter((i) => /^\d{1,2}$/.test(i.s.trim()) && i.x > c.meio - 10).sort((a, b) => b.y - a.y);
      if (nums.length >= 3) {
        const resto = ls.flatMap((l) => l.its).filter((i) => !nums.includes(i));
        nums.forEach((n, j) => {
          const cima = j ? (nums[j - 1].y + n.y) / 2 : n.y + 14, bx = j + 1 < nums.length ? (n.y + nums[j + 1].y) / 2 : n.y - 14;
          const nome = linhasDe(resto.filter((i) => i.y < cima && i.y >= bx)).map((l) => l.s).join(' ').replace(/\s+/g, ' ').trim();
          if (nome) r.niveis.push({ nome, nivel: +n.s.trim() });
        });
        return;
      }
      // itens: a linha de baixo continua o item quando começa com "(", "ou", minúscula ou "x2", quando a de cima acaba
      // em "ou", "de", vírgula…, ou quando está bem mais perto que o normal da coluna (e não começa com "Rótulo:")
      const vaos = ls.slice(1).map((l, j) => ls[j].y - l.y).sort((a, b) => a - b), normal = vaos.length ? vaos[Math.floor(vaos.length / 2)] : 14;
      let atual = null, yAnt = null;
      for (const l of ls) {
        let continua = false;
        if (atual) {
          if (/^[A-ZÀ-Ú][^:]{0,24}:\s/.test(l.s)) continua = false;
          else if (/^(\(|ou\b|&|x\d|[a-zà-ú])/.test(l.s) || /(\bou|\bde|\bda|\bdo|\bdas|\bdos|\bcom|[\/&,:-])$/i.test(atual)) continua = true;
          else if (seguir && seguir(atual, l.s)) continua = true;
          else continua = yAnt - l.y < normal * 0.75;
        }
        if (continua) atual = `${atual} ${l.s}`; else { if (atual) r.itens.push(atual); atual = l.s; }
        yAnt = l.y;
      }
      if (atual) r.itens.push(atual);
      r.itens = r.itens.map((t) => t.replace(/\s+/g, ' ').replace(/\s+([,.)])/g, '$1').trim());
    });
  });
  return out;
}
/* ================= Geradores do mestre: ler o livro (o PDF que ele pôs em Livros) =================
   Nada do livro vem no site: as fichas prontas de inimigos e as tabelas de encontro saem do PDF na hora e ficam só na
   memória (a Arquitetura NET usa tabelasDaPagina, de criacao/pdf.js). Não depende do resto do site (os testes usam
   com o pdf.js no Node).
   itens: [{ s: texto, x, y, w, h, rot }] de uma página, na ordem em que estão no PDF (y cresce pra cima, como no PDF;
   rot: texto girado, como o nome na lateral das fichas; h: altura da letra). */

// junta pedaços da mesma linha: espaço só quando há folga entre eles (o PDF corta palavras: "Cybe" + "R" + "w")
function gerJuntar(lista) {
  const ord = lista.slice().sort((a, b) => a.x - b.x);
  let t = '', fim = null;
  for (const it of ord) { const s = it.s.trim(); t = fim == null ? s : (it.x - fim > 1.5 ? `${t} ${s}` : t + s); fim = it.x + it.w; }
  return t.replace(/\s+/g, ' ').trim();
}
// pedaços na mesma altura viram linhas, de cima pra baixo
function gerLinhas(lista, folga = 3) {
  const ord = lista.slice().sort((a, b) => b.y - a.y), ls = [];
  for (const it of ord) { const l = ls[ls.length - 1]; if (l && Math.abs(l.y - it.y) <= folga) l.its.push(it); else ls.push({ y: it.y, its: [it] }); }
  return ls.map((l) => ({ y: l.y, its: l.its, s: gerJuntar(l.its) }));
}
const gerNorm = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

/* Fichas prontas de inimigos. Cada ficha tem o nome girado na lateral, duas linhas de 5 números (INT REF DEX TECH COOL
   / WILL LUCK MOVE BODY EMP; "8 (6)" é o valor sem e com a armadura), a linha de Hit Points / Seriously Wounded /
   Death Save, a tabela de armas (nome e dano NdN, em duas colunas) e armadura (Head/Body n SP), Skill Bases e
   Cyberware & Special Equipment (e Cyberdeck Programs, no netrunner).
   O PDF traz embaixo de cada tabela de armas e armadura uma cópia escondida (a do modelo, com a armadura na esquerda):
   o que vale é o que vem depois no PDF (por cima), então com dois rótulos "Armor"/"Weapons" só conta o que vem depois
   dos últimos.
   O nível (mook, tenente, minichefe, chefe) sai das frases do livro ("… are considered Mooks").
   Devolve [{ nome, nivel, stats: { INT, REF, DES, TEC, COOL, FVO, SOR, MOV, TCO, EMP }, penalidade, hp, ferido, morte,
   armadura: { tipo, cabeca, corpo }, armas: [[nome, dano]], pericias: [[nome, base]], equipamento, programas, pag }] */
function npcsDasPaginas(paginas) {
  const out = [];
  const num = (t) => { const m = /-?\d+/.exec(String(t)); return m ? +m[0] : null; };
  // o rótulo pode vir sozinho ("Armor", ":", "Kevlar") ou junto com o tipo ("Armor : Kevlar")
  const ROT_ARM = /^(armor|armadura)\b(?!\s*piercing)/i, ROT_ARMAS = /^(weapons|armas)$/i, CAB = /^(head|cabe[çc]a)$/i, CORPO = /^(body|corpo)$/i;
  let texto = '';
  for (const { pag, itens } of paginas) {
    const its = itens.map((i, k) => ({ s: String(i.s || ''), x: i.x, y: i.y, w: i.w || 0, h: i.h || 0, rot: !!i.rot, k: i.k != null ? i.k : k }))
      .filter((i) => i.s.trim() && !/^[®™]$/.test(i.s.trim()));
    const retos = its.filter((i) => !i.rot);
    texto += ' ' + gerLinhas(retos).map((l) => l.s).join(' ');
    // as linhas de números das fichas: 5 números (ou "—") em fila, duas seguidas
    const ehNum = (i) => /^(\d+|—|–|-)(\s*\(\d+\))?$/.test(i.s.trim());
    const filas = gerLinhas(retos.filter(ehNum)).filter((l) => l.its.length === 5);
    const comecos = [];
    for (let k = 0; k + 1 < filas.length; k++) {
      const d = filas[k].y - filas[k + 1].y;
      if (d > 18 && d < 45 && !comecos.some((c) => c.b === filas[k])) comecos.push({ y: filas[k].y, a: filas[k], b: filas[k + 1] });
    }
    comecos.forEach((c, k) => {
      const topo = c.y + 30, fundo = k + 1 < comecos.length ? comecos[k + 1].y + 30 : -Infinity;
      const dentro = retos.filter((i) => i.y < topo && i.y > fundo);
      const nomeIt = its.filter((i) => i.rot && i.y < topo && i.y > fundo).sort((a, b) => b.w - a.w)[0];
      const vals = (l) => l.its.slice().sort((a, b) => a.x - b.x).map((i) => {
        const m = /^(\d+)(?:\s*\((\d+)\))?$/.exec(i.s.trim());
        return m ? { v: +m[1], com: m[2] != null ? +m[2] : null } : { v: null, com: null };
      });
      const va = vals(c.a), vb = vals(c.b);
      const [INT, REF, DES, TEC, COOL] = va.map((x) => x.v), [FVO, SOR, MOV, TCO, EMP] = vb.map((x) => x.v);
      const penalidade = Math.max(0, ...[...va, ...vb].filter((x) => x.com != null).map((x) => x.v - x.com));
      // Hit Points / Seriously Wounded / Death Save: a primeira linha de 3 números embaixo
      const vida = gerLinhas(dentro.filter((i) => /^\d+$/.test(i.s.trim()) && i.y < c.b.y - 5)).find((l) => l.its.length === 3);
      const [hp, ferido, morte] = vida ? vida.its.slice().sort((a, b) => a.x - b.x).map((i) => num(i.s)) : [null, null, null];

      // ----- armas e armadura -----
      const ultimo = (re) => dentro.filter((o) => re.test(o.s.trim())).sort((a, b) => b.k - a.k);
      const rArm = ultimo(ROT_ARM), rArmas = ultimo(ROT_ARMAS);
      const camadas = rArm.length > 1 || rArmas.length > 1;
      const kMin = camadas && rArm[0] && rArmas[0] ? Math.min(rArm[0].k, rArmas[0].k) : -1;
      const vis = dentro.filter((o) => o.k >= kMin);
      const daLinha = (i, f) => vis.filter((o) => o !== i && Math.abs(o.y - i.y) <= 3 && f(o));
      const armLbl = rArm[0] && rArm[0].k >= kMin ? rArm[0] : null;
      let tipoArm = '';
      if (armLbl) tipoArm = gerJuntar([{ ...armLbl, s: armLbl.s.replace(ROT_ARM, '') }, ...daLinha(armLbl, (o) => o.x > armLbl.x && o.x - armLbl.x < 200)])
        .replace(/^[:\s]+/, '').replace(/[®™]/g, '').trim();
      // a armadura fica na direita: Head/Body (os da camada de cima) marcam onde ela começa
      const cabs = vis.filter((o) => (CAB.test(o.s.trim()) || CORPO.test(o.s.trim())) && (!armLbl || o.x > armLbl.x - 120));
      const xArm = cabs.length ? Math.min(...cabs.map((o) => o.x)) - 3 : armLbl ? armLbl.x - 40 : Infinity;
      // a borda esquerda da ficha: o "▶" dos rótulos ou, sem ele, um pouco antes do primeiro número
      const esqTab = Math.min(Math.min(Infinity, ...dentro.filter((i) => /▶/.test(i.s)).map((i) => i.x)) - 12, Math.min(...c.a.its.map((i) => i.x)) - 50);
      const sp = (re) => {
        for (const i of vis.filter((o) => re.test(o.s.trim()) && o.x >= xArm)) {
          const m = /(\d+)\s*(?:SP|PB)/i.exec(gerJuntar(daLinha(i, (o) => o.x > i.x && o.x - i.x < 140)));
          if (m) return +m[1];
        }
        return null;
      };
      const armas = [];
      const lblArmas = rArmas[0] && rArmas[0].k >= kMin ? rArmas[0] : null;
      if (lblArmas) {
        const ehDano = (o) => /^\d+d\d+$/i.test(o.s.trim());
        const danos = vis.filter((o) => ehDano(o) && o.y < lblArmas.y - 4 && o.y > lblArmas.y - 90 && o.x < xArm).sort((a, b) => b.y - a.y || a.x - b.x);
        const ROTULO = (o) => ROT_ARM.test(o.s.trim()) || ROT_ARMAS.test(o.s.trim()) || CAB.test(o.s.trim()) || CORPO.test(o.s.trim()) || /▶/.test(o.s) || /^[:®]$/.test(o.s.trim()) || /\d+\s*(SP|PB)$/i.test(o.s.trim());
        for (const d of danos) {
          const antes = danos.filter((o) => o.x < d.x - 10).map((o) => o.x + o.w);
          const ini = antes.length ? Math.max(...antes) : esqTab;
          const perto = vis.filter((o) => !ehDano(o) && !ROTULO(o) && Math.abs(o.y - d.y) <= 10 && o.x >= ini - 2 && o.x + o.w <= d.x + 2 && o.y < lblArmas.y - 4);
          if (!perto.length) continue;
          const nome = gerLinhas(perto).map((l) => l.s).join(' ');
          armas.push([nome, d.s.trim()]);
        }
      }

      // ----- Skill Bases, Cyberware & Special Equipment, Cyberdeck Programs -----
      // os rótulos ficam no começo da linha (em pedaços: "s" + "kill" + "b" + "A" + "ses"), às vezes depois de um "▶"
      const rotulos = gerLinhas(dentro).map((l) => {
        const its2 = l.its.filter((i) => !/▶/.test(i.s)).sort((a, b) => a.x - b.x);
        if (!its2.length) return null;
        const x0 = its2[0].x;
        return { y: l.y, x: x0, nome: gerNorm(gerJuntar(its2.filter((i) => i.x < x0 + 100))) };
      }).filter((r) => r && /^(skillbases|bases|pericias|cyberware|cyberdeck|programas)/.test(r.nome)).sort((a, b) => b.y - a.y);
      const LIMPA = /^\s*(skill\s*bases|cyber\s*ware\s*&?\s*(special\s*equipment)?|special\s*equipment|cyberdeck\s*programs)\s*/i;
      const conteudo = (r, j) => {
        const ate = j + 1 < rotulos.length ? rotulos[j + 1].y + 4 : fundo;
        let cand = dentro.filter((i) => i.y <= r.y + 4 && i.y > ate && i.x >= r.x && !/▶/.test(i.s));
        // os pedaços do rótulo são de letra menor que o texto (a altura do texto: a maior na linha do rótulo)
        const hTxt = Math.max(0, ...cand.filter((i) => Math.abs(i.y - r.y) <= 4).map((i) => i.h));
        if (hTxt) cand = cand.filter((i) => !i.h || (i.h >= hTxt * 0.85 && i.h <= hTxt * 1.3));
        // o texto acaba no primeiro vão grande (depois vem o parágrafo do livro ou o número da página)
        const ls = gerLinhas(cand), fica = [];
        for (const l of ls) { if (fica.length && fica[fica.length - 1].y - l.y > 17) break; fica.push(l); }
        let t = '';
        for (const l of fica) t = /[A-Za-z]-$/.test(t) && /^[a-z]/.test(l.s) ? t.slice(0, -1) + l.s : `${t} ${l.s}`;
        return t.replace(LIMPA, '').replace(/\s+/g, ' ').trim();
      };
      let pericias = [], equipamento = '', programas = '';
      rotulos.forEach((r, j) => {
        const t = conteudo(r, j);
        if (/^(skillbases|bases|pericias)/.test(r.nome)) {
          pericias = t.split(/,\s*/).map((x) => { const m = /^(.*?)\s+(\d+)(?:\s*\(\d+\))?$/.exec(x.trim()); return m ? [m[1].trim(), +m[2]] : null; }).filter(Boolean);
        } else if (/^cyberdeck|^programas/.test(r.nome)) programas = t;
        else equipamento = t;
      });
      const nome = nomeIt ? nomeIt.s.replace(/\s+/g, ' ').trim() : '';
      out.push({ nome, nivel: null, stats: { INT, REF, DES, TEC, COOL, FVO, SOR, MOV, TCO, EMP }, penalidade, hp, ferido, morte,
        armadura: { tipo: tipoArm, cabeca: sp(CAB), corpo: sp(CORPO) }, armas, pericias, equipamento, programas, pag });
    });
  }
  // o nível de cada um, pelas frases do livro ("Bodyguards, … are considered Mooks", "The Cyberpsycho is built to be a
  // full on boss battle")
  const frases = texto.replace(/\s+/g, ' ').split(/(?<=[.!?])\s+/);
  const nivelDe = (f) => (/mini\s*-?\s*(boss|chefe)/i.test(f) ? 'minichefe' : /lieutenant|tenente/i.test(f) ? 'tenente' : /\bmooks?\b|capanga/i.test(f) ? 'mook' : /\bboss\b|chefe/i.test(f) ? 'chefe' : null);
  for (const n of out) {
    const chave = gerNorm(n.nome);
    const f = chave && frases.find((x) => nivelDe(x) && /consider|built to be|considerad/i.test(x) && gerNorm(x).includes(chave));
    n.nivel = f ? nivelDe(f) : null;
  }
  return out.filter((n) => n.nome);
}

/* Tabelas de encontro: texto corrido em colunas, com entradas "(1-5) Nome: texto". Cada vez que a numeração volta pro
   1 é outra tabela; o título é o que vem logo antes da primeira entrada (depois do último ponto). 00 = 100.
   Devolve [{ titulo, entradas: [{ de, ate, nome, texto }] }] */
function encontrosDasPaginas(paginas) {
  let corrido = '';
  // o cabeçalho e o rodapé de página (o mesmo texto na mesma altura em mais de uma página) e o número da página saem
  const chave = (i) => `${Math.round(i.y / 4)}|${String(i.s).trim()}`;
  const vezes = new Map();
  for (const { itens } of paginas) for (const k of new Set(itens.map(chave))) vezes.set(k, (vezes.get(k) || 0) + 1);
  const repete = (i) => paginas.length > 1 && String(i.s).trim().length >= 6 && vezes.get(chave(i)) > 1;
  for (const { itens } of paginas) {
    const its = itens.filter((i) => i.s && i.s.trim() && !i.rot && !/^[®™]$/.test(i.s.trim()) && !repete(i)).map((i) => ({ s: i.s, x: i.x, y: i.y, w: i.w || 0 }));
    // pedaços seguidos na mesma altura viram um trecho de linha
    const ord = its.slice().sort((a, b) => b.y - a.y || a.x - b.x), ls = [];
    for (const it of ord) {
      const l = ls.find((q) => Math.abs(q.y - it.y) <= 3 && it.x >= q.fim - 2 && it.x - q.fim < 12);
      if (l) { l.its.push(it); l.fim = Math.max(l.fim, it.x + it.w); } else ls.push({ y: it.y, x: it.x, fim: it.x + it.w, its: [it] });
    }
    // colunas: onde começam as linhas compridas
    const xs = [...new Set(ls.filter((l) => l.fim - l.x > 80).map((l) => Math.round(l.x / 10) * 10))].sort((a, b) => a - b);
    const cols = [];
    for (const x of xs) if (!cols.length || x - cols[cols.length - 1] > 100) cols.push(x);
    if (!cols.length) continue;
    // cada trecho vai pra coluna de onde ele começa; na coluna, os pedaços viram linhas de novo (pedaços soltos,
    // como as ligaduras "fi", ficam na linha deles)
    const colDe = (l) => { let k = 0; cols.forEach((c, j) => { if (l.x >= c - 20) k = j; }); return k; };
    const porCol = cols.map(() => []);
    for (const l of ls) if (!/^\d{1,4}$/.test(gerJuntar(l.its))) porCol[colDe(l)].push(...l.its);
    for (const c of porCol) {
      for (const l of gerLinhas(c)) {
        const t = l.s;
        if (/[A-Za-z]-$/.test(corrido) && /^[a-z]/.test(t)) corrido = corrido.slice(0, -1) + t;
        else corrido += ' ' + t;
      }
    }
  }
  corrido = corrido.replace(/\s+/g, ' ').trim();
  const ENT = /\((\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?\)\s*([^:()]{2,50}?)\s*:/g;
  const achados = [...corrido.matchAll(ENT)];
  const tabelas = [];
  let atual = null;
  const cem = (n) => (+n === 0 ? 100 : +n);
  achados.forEach((e, j) => {
    const de = cem(e[1]), ate = e[2] != null ? cem(e[2]) : de;
    const fim = j + 1 < achados.length ? achados[j + 1].index : corrido.length;
    if (!atual || de <= atual.entradas[atual.entradas.length - 1].de) {
      const antes = corrido.slice(Math.max(0, e.index - 120), e.index);
      const titulo = antes.split(/[.!?:)]\s/).pop().replace(/\s+/g, ' ').trim();
      const ok = titulo.length > 3 && titulo.length < 80;
      // o título da tabela nova não é parte da última entrada da anterior
      const ult = atual && atual.entradas[atual.entradas.length - 1];
      if (ult && ok && ult.texto.endsWith(titulo)) ult.texto = ult.texto.slice(0, -titulo.length).trim();
      // título em versalete vem com as maiúsculas trocadas ("DAytime enCounteRs"): fica só a 1ª de cada palavra
      const arruma = (t) => (/[a-z][A-Z]|\b[A-Z]{2}[a-z]/.test(t) ? t.toLowerCase().replace(/(^|\s)(\S)/g, (m, a, b) => a + b.toUpperCase()).replace(/\s(In|Of|The|A|Da|De|Do|Em|Na|No)\b/g, (m) => m.toLowerCase()) : t);
      atual = { titulo: ok ? arruma(titulo) : '', entradas: [] };
      tabelas.push(atual);
    }
    let texto = corrido.slice(e.index + e[0].length, fim).trim();
    // a entrada acaba no "(Use …)" do fim: o que vem muito depois dele é outra parte do livro
    let nivel = 0, ini = -1, corte = -1;
    for (let i = 0; i < texto.length; i++) {
      if (texto[i] === '(') { if (!nivel) ini = i; nivel++; } else if (texto[i] === ')' && nivel) { nivel--; if (!nivel && /\buse\b|\busar?\b/i.test(texto.slice(ini, i))) corte = i + 1; }
    }
    if (corte > 0) texto = texto.slice(0, corte);
    atual.entradas.push({ de, ate, nome: e[3].replace(/\s+/g, ' ').trim(), texto });
  });
  return tabelas.filter((t) => t.entradas.length >= 5);
}

/* Os inimigos citados numa entrada de encontro ("(Use Security Operatives.)", "use Boosters"): o nome mais parecido
   com o que vem depois de "use" (o livro abrevia e põe no plural). npcs: os de npcsDasPaginas. Devolve os nomes. */
function npcsDoEncontro(texto, npcs) {
  const achou = [];
  for (const m of String(texto || '').matchAll(/\b(?:use|usar?)\s+([A-Za-zÀ-ú][A-Za-zÀ-ú ]{2,40}?)(?=\s*[;.,:)]|\s+on\b|\s+na\b|$)/gi)) {
    let c = gerNorm(m[1]);
    if (c.endsWith('s')) c = c.slice(0, -1);
    let melhor = null, nota = 0;
    for (const n of npcs) {
      const k = gerNorm(n.nome);
      let i = 0; while (i < c.length && i < k.length && c[i] === k[i]) i++;
      const v = i / c.length;
      if (i >= Math.min(5, k.length) && v >= 0.85 && v > nota) { melhor = n.nome; nota = v; }
    }
    if (melhor && !achou.includes(melhor)) achou.push(melhor);
  }
  return achou;
}
/* ================= Criação rápida: os dados que o mestre monta, a mesa e a roleta =================
   Nada vem pronto. O mestre monta a criação no Configurar (criacao-etapas.js): etapas, cada uma com blocos que
   escrevem nos campos da ficha. O guia (criacao.js) mostra as etapas na ordem e no fim preenche a ficha.
   Vale pra qualquer RPG do Sketcher: os campos são os da ficha do sistema aberto; o que for regra de um sistema
   (contas que a ficha não faz) vem de registrarCriacao() (ex.: sistemas/cpr/criacao-regras.js).
   Formato: { v: 2, etapas: [etapa] }
   - etapa: { id, nome, texto, conds, blocos }; cada cond = { bloco: 'etapa:bloco' de uma escolha, valores } e a
     etapa só aparece quando todas valem (a resposta daquela escolha é um dos valores); sem valores, a cond não conta
   - roleta e escolha: linha/opção "texto | CAMPO = valor | …" preenche mais campos junto; pontos: item com min próprio
   - bloco: texto { txt } · roleta { nome, dado, campo, linhas: [{ de, ate, txt }] } · escolha { nome, campo, opcoes }
     (opção "Elfo | NOTAS = Visão no escuro" preenche outros campos junto) · livre { nome,
     campo, dica } · pontos { nome, total, min, max, modo, itens: [{ campo, nome, custo }] } · valor { campo, valor,
     modo } · pagina { nome, pag } · porOpcao { nome, escolha, modo, destino, livro, total, min, max }: uma tabela do
     livro com uma coluna por opção de uma escolha (ex.: as perícias, armas e equipamento de cada Papel), lida do PDF na
     hora; modo niveis (nome e nível), pontos (os nomes viram pontos pra dividir) ou itens (lista, com "ou" pra marcar);
     o sistema diz em que campos cada coisa cai (SISTEMA.criacao.porOpcao). Campo terminado em + junta com os outros
     blocos que escrevem no mesmo campo. Qualquer bloco pode ter conds (como a etapa): só aparece quando valem.
   - roleta e texto livre podem ter livro: { pag, tab, col, campos?, segue? }: onde está a tabela no livro (página
     impressa, qual tabela da página, qual coluna; -1 = todas). Sem linhas, o guia lê essa tabela do PDF da pessoa na
     hora (nada do livro fica no site). campos: as colunas vão pra esses campos (atributos); segue: no texto livre, as
     opções saem da linha que a roleta "segue" (id na mesma etapa) tirou (ex.: as línguas da região).
   Fica no aparelho (localStorage, na chave de antes). Numa sessão, o mestre manda pra mesa (conteudo/criacao, pelo
   window.__cmCriacao da Comunidade) e os players passam a usar a criação da mesa.
   As configurações de antes (v1, com Tabelas de Lifepath por Papel) viram etapas "Tabelas antigas" com as roletas,
   pra nada do que o mestre digitou se perder. */
(function criacaoDados() {
  // o Cyberpunk RED guarda na chave de antes (as configurações de antes continuam)
  const CHAVE = SISTEMA.id === 'cpr' ? 'sk-cpr-criacao-tabelas' : `sk-${SISTEMA.id}-criacao`;
  const TAM_MESA = 1200000; // o servidor da sala aceita documentos de até 1,5 MB (com folga pro JSON dentro do JSON)
  const BLOCOS = [['texto', 'Texto'], ['roleta', 'Roleta'], ['escolha', 'Escolha'], ['livre', 'Texto livre'], ['pontos', 'Pontos'], ['valor', 'Valor'], ['pagina', 'Página do livro'], ['porOpcao', 'Tabela do livro por opção']];
  const ETAPAS_MAX = 60, BLOCOS_MAX = 80;
  const uid = () => Math.random().toString(36).slice(2, 9);
  const num = (x, min, max, pad) => { const n = Math.round(+x); return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : pad; };
  const str = (x, n) => String(x == null ? '' : x).slice(0, n);
  const lista = (x) => (Array.isArray(x) ? x : []);

  // ---------- o formato ----------
  const linhas = (l) => lista(l).slice(0, 100).map((x) => ({ de: +x.de || 1, ate: +x.ate || +x.de || 1, txt: str(x.txt, 600) }));
  // onde está a tabela no livro (ver o formato acima)
  function noLivro(r) {
    if (!r || typeof r !== 'object' || !(+r.pag > 0)) return null;
    const o = { pag: num(r.pag, 1, 9999, 1), tab: num(r.tab, 0, 20, 0), col: num(r.col, -1, 20, 0) };
    if (+r.ate > o.pag) o.ate = num(r.ate, o.pag, o.pag + 10, o.pag); // a tabela continua até esta página
    const cs = lista(r.campos).map((c) => str(c, 80)).slice(0, 20);
    if (cs.length) o.campos = cs;
    if (r.segue) o.segue = str(r.segue, 40);
    return o;
  }
  const comLivro = (o, b) => { const r = noLivro(b.livro); if (r) o.livro = r; return o; };
  // condições (da etapa e de um bloco): { bloco: 'etapa:bloco' de uma escolha, valores }
  const condsDe = (l) => lista(l).filter((c) => c && typeof c === 'object' && c.bloco)
    .map((c) => ({ bloco: str(c.bloco, 90), valores: lista(c.valores).map((v) => str(v, 300).trim()).filter(Boolean).slice(0, 60) })).slice(0, 4);
  function bloco(b) {
    const o = blocoSo(b);
    if (o && b.conds && lista(b.conds).length) { const cs = condsDe(b.conds); if (cs.length) o.conds = cs; }
    return o;
  }
  function blocoSo(b) {
    if (!b || typeof b !== 'object' || !BLOCOS.some(([t]) => t === b.tipo)) return null;
    const id = str(b.id || uid(), 40), nome = str(b.nome, 120), campo = str(b.campo, 80);
    switch (b.tipo) {
      case 'porOpcao': {
        const min = num(b.min, 0, 99, 0);
        return comLivro({ tipo: 'porOpcao', id, nome, escolha: str(b.escolha, 90), modo: ['niveis', 'pontos', 'itens'].includes(b.modo) ? b.modo : 'itens', destino: str(b.destino, 40),
          total: num(b.total, 0, 999, 0), min, max: num(b.max, min, 99, Math.max(min, 6)) }, b);
      }
      case 'texto': return { tipo: 'texto', id, txt: str(b.txt, 2000) };
      case 'roleta': return comLivro({ tipo: 'roleta', id, nome, dado: num(b.dado, 2, 100, 10), campo, linhas: linhas(b.linhas) }, b);
      case 'escolha': return { tipo: 'escolha', id, nome, campo, opcoes: lista(b.opcoes).map((o) => str(o, 900).trim()).filter(Boolean).slice(0, 60) };
      case 'livre': return comLivro({ tipo: 'livre', id, nome, campo, dica: str(b.dica, 200) }, b);
      case 'pontos': {
        const min = num(b.min, 0, 99, 0);
        return { tipo: 'pontos', id, nome, total: num(b.total, 0, 999, 10), min, max: num(b.max, min, 99, Math.max(min, 6)), modo: b.modo === 'somar' ? 'somar' : 'definir',
          itens: lista(b.itens).filter((i) => i && typeof i === 'object').map((i) => ({ campo: str(i.campo, 80), nome: str(i.nome, 60), custo: num(i.custo, 1, 9, 1),
            min: i.min === '' || i.min == null ? null : num(i.min, 0, 99, null) })).slice(0, 80) };
      }
      case 'valor': return { tipo: 'valor', id, campo, valor: str(b.valor, 600), modo: b.modo === 'somar' ? 'somar' : 'definir' };
      default: return { tipo: 'pagina', id, nome, pag: num(b.pag, 1, 9999, 1) };
    }
  }
  function etapa(e) {
    if (!e || typeof e !== 'object') return null;
    return {
      id: str(e.id || uid(), 40), nome: str(e.nome, 60), texto: str(e.texto, 2000),
      // "cond" (uma só) é o formato de antes
      conds: condsDe([...lista(e.conds), ...(e.cond ? [e.cond] : [])]),
      blocos: lista(e.blocos).map(bloco).filter(Boolean).slice(0, BLOCOS_MAX),
    };
  }
  const vazio = () => ({ v: 2, etapas: [] });
  // v1: as tabelas que o mestre preencheu viram roletas (e o texto dos Papéis, um bloco de texto) em etapas "Tabelas antigas"
  function deV1(c) {
    const blocos = [];
    const temLinhas = (t) => t && lista(t.linhas).some((l) => String((l && l.txt) || '').trim());
    for (const t of lista(c.lifepath)) if (temLinhas(t)) blocos.push(bloco({ ...t, tipo: 'roleta', id: uid(), campo: String(t.campo || '').replace('#', '1') }));
    const papeis = c.papeis && typeof c.papeis === 'object' ? c.papeis : {};
    for (const [p, o] of Object.entries(papeis)) {
      if (!o || typeof o !== 'object') continue;
      for (const t of lista(o.lifepath)) if (temLinhas(t)) blocos.push(bloco({ ...t, tipo: 'roleta', id: uid(), nome: `${p}: ${t.nome || 'tabela'}`, campo: t.campo || 'FLUXO DE VIDA' }));
      const partes = [['atributos', 'Atributos'], ['pericias', 'Perícias'], ['armas', 'Armas'], ['armaduras', 'Armaduras'], ['equipamento', 'Equipamento'], ['moda', 'Moda'], ['cyber', 'Cyberware']]
        .map(([k, n]) => { const v = (Array.isArray(o[k]) ? o[k].join('\n') : String(o[k] || '')).trim(); return v ? `${n}:\n${v}` : ''; }).filter(Boolean);
      if (partes.length) blocos.push(bloco({ tipo: 'texto', txt: `${p}\n\n${partes.join('\n\n')}` }));
    }
    const out = [];
    for (let i = 0; i < blocos.length; i += BLOCOS_MAX) {
      out.push(etapa({ nome: out.length ? `Tabelas antigas ${out.length + 1}` : 'Tabelas antigas', blocos: blocos.slice(i, i + BLOCOS_MAX),
        texto: 'O que estava nas Tabelas antes de a criação ficar toda do mestre. Arrume, divida em etapas ou apague.' }));
    }
    return out;
  }
  // confere e completa o que veio do aparelho, da mesa ou de um arquivo
  function limpar(c) {
    if (!c || typeof c !== 'object') return vazio();
    const brutas = lista(c.etapas), etapas = brutas.map(etapa);
    // antes: "papeis" = só pra quem escolheu esse valor no campo PAPEL; vira condição na escolha que escreve em PAPEL
    let papel = null;
    for (const e of etapas) for (const b of (e && e.blocos) || []) if (!papel && b.tipo === 'escolha' && b.campo.replace(/\+$/, '') === 'PAPEL') papel = `${e.id}:${b.id}`;
    brutas.forEach((b, i) => {
      const e = etapas[i], p = b && lista(b.papeis).map((x) => str(x, 300).trim()).filter(Boolean);
      if (e && !e.conds.length && papel && p && p.length) e.conds.push({ bloco: papel, valores: p });
    });
    etapas.splice(0, etapas.length, ...etapas.filter(Boolean));
    if (c.v !== 2) etapas.push(...deV1(c));
    return { v: 2, etapas: etapas.slice(0, ETAPAS_MAX) };
  }
  function doAparelho() { try { return JSON.parse(localStorage.getItem(CHAVE) || 'null'); } catch { return null; } }
  let local = limpar(doAparelho());
  // devolve se coube (armazenamento cheio: a criação vale só até recarregar)
  function guardar() { try { localStorage.setItem(CHAVE, JSON.stringify(local)); return true; } catch { return false; } }
  // sujo: mudou depois de mandar pra mesa; naoCoube: a última mudança da pessoa não ficou guardada (o guia avisa)
  let sujo = false, naoCoube = false;
  const mudou = () => { naoCoube = !guardar(); sujo = true; };
  function trocar(novo) { local = limpar(novo); mudou(); }

  // ---------- da mesa ----------
  const mesa = () => window.__cmCriacao || null;
  // criação que não tem por onde começar: nenhuma etapa com algo pra mostrar (um texto em branco não conta), ou todas só
  // aparecem depois de alguma escolha
  const semComeco = (c) => !c.etapas.some((e) => e.blocos.some((b) => b.tipo !== 'texto' || b.txt.trim()) && !e.conds.some((k) => k.valores.length));
  // a da mesa vazia (ou sem começo) não serve pra ninguém: vale a do aparelho, como numa mesa sem criação
  function daMesa() {
    const m = mesa();
    if (!m || !m.naSala()) return null;
    const d = m.tabelas();
    if (!d || !d.dados) return null;
    let c = null;
    try { c = limpar(JSON.parse(d.dados)); } catch { return null; }
    atualizarAntiga(c);
    return semComeco(c) ? null : c;
  }
  // criação guardada num modelo antigo (a da mesa, ou a do aparelho que escapou da troca): o sistema diz de que versão
  // ela é (SISTEMA.criacao.antiga) e passa pelos remendos dali pra frente, sem perder o que o mestre mexeu
  function atualizarAntiga(c) {
    const cr = SISTEMA.criacao;
    const de = cr && typeof cr.antiga === 'function' ? +cr.antiga(c) || 0 : 0;
    if (!de) return false;
    const rem = cr.remendos || {};
    for (let v = de + 1; v <= +cr.versao; v++) if (rem[v]) { try { rem[v](c); } catch { /* remendo que não serve: segue */ } }
    return true;
  }
  // a que vale agora: na sessão, a da mesa (se o mestre mandou); senão, a do aparelho
  function atual() { modeloPadrao(); return daMesa() || local; }
  // todo mundo começa com a criação pronta do sistema (o modelo, se o sistema tem um), uma vez só: se depois apagar
  // tudo pra montar do zero, não volta. Quando é mestre numa sessão sem criação, ela vai pra mesa sozinha.
  // Modelo novo (versao do sistema): quem está com o modelo de antes, sem etapas próprias, passa pro novo (as linhas
  // que o mestre leu do PDF nas roletas de mesmo id ficam); quem criou etapas próprias continua com a sua.
  const vazia = (c) => !c.etapas.some((e) => e.blocos.length);
  const MARCA = `${CHAVE}-modelo`;
  // A marca diz que este aparelho já recebeu a criação pronta: só entra quando a criação coube mesmo no armazenamento.
  // Marca sem nenhuma criação guardada é de quem estava com ele cheio e perdeu tudo ao recarregar: recebe de novo (quem
  // apagou tudo de propósito tem a criação vazia guardada).
  let semEspaco = null; // a versão que está só na memória, porque não coube
  const perdeu = () => { try { return !!localStorage.getItem(MARCA) && localStorage.getItem(CHAVE) === null; } catch { return false; } };
  // troca: a última versão que trocou a criação inteira; as outras são remendos (SISTEMA.criacao.remendos[versão]):
  // mexem só no que mudou, sem perder o que o mestre editou.
  function modeloPadrao() {
    const modelo = SISTEMA.criacao && SISTEMA.criacao.modelo;
    if (!modelo) return;
    const versao = String(SISTEMA.criacao.versao || 1), troca = +SISTEMA.criacao.troca || +versao;
    let marca = null;
    try { marca = localStorage.getItem(MARCA); } catch { /* sem armazenamento */ }
    if (atualizarAntiga(local)) guardar();
    if (semEspaco === versao) return;
    const deNovo = vazia(local) && (!marca || perdeu());
    if (marca === versao && !deNovo) return;
    let coube = true;
    if (vazia(local)) {
      if (deNovo) { local = limpar(modelo); coube = guardar(); }
    } else if (marca && +marca >= troca) {
      const rem = SISTEMA.criacao.remendos || {};
      for (let v = +marca + 1; v <= +versao; v++) if (rem[v]) { try { rem[v](local); } catch { /* remendo que não serve: segue */ } }
      coube = guardar();
    } else if (marca) {
      const novo = limpar(modelo), ids = new Set(novo.etapas.map((e) => e.id));
      if (local.etapas.every((e) => ids.has(e.id))) {
        for (const e of novo.etapas) {
          const velha = local.etapas.find((x) => x.id === e.id);
          for (const b of e.blocos) {
            const vb = velha && velha.blocos.find((x) => x.id === b.id && x.tipo === 'roleta');
            if (b.tipo === 'roleta' && vb && vb.linhas.length) b.linhas = vb.linhas;
          }
        }
        local = novo; coube = guardar();
      }
    } else return; // montou a própria antes de existir modelo: fica como está
    if (!coube) { semEspaco = versao; return; }
    try { localStorage.setItem(MARCA, versao); } catch { /* ok */ }
  }
  // as etapas da criação pronta que não estão na deste aparelho, e trazer elas de volta: cada uma entra no lugar dela,
  // sem mexer nas que a pessoa tem (as próprias e as mudadas ficam)
  function faltando() {
    const modelo = SISTEMA.criacao && SISTEMA.criacao.modelo, tem = new Set(local.etapas.map((e) => e.id));
    return modelo ? modelo.etapas.filter((e) => !tem.has(e.id)).length : 0;
  }
  function repor() {
    if (!faltando() || local.etapas.length + faltando() > ETAPAS_MAX) return false;
    let i = 0;
    for (const n of limpar(SISTEMA.criacao.modelo).etapas) {
      const j = local.etapas.findIndex((e) => e.id === n.id);
      if (j < 0) local.etapas.splice(i++, 0, n); else i = j + 1;
    }
    mudou();
    return true;
  }
  // de um arquivo: a criação, ou null se ele não é de uma criação (a ficha, por exemplo) ou não traz nenhuma etapa
  function deArquivo(o) {
    if (!o || typeof o !== 'object' || o.app) return null;
    const c = limpar(o);
    return c.etapas.length ? c : null;
  }
  const mandadas = new Set();
  window.addEventListener('sk-criacao-mesa', () => {
    const m = mesa();
    if (!m || !m.naSala() || !m.mestre() || daMesa() || mandadas.has(m.nome())) return;
    modeloPadrao();
    if (semComeco(local)) return;
    // mandadas: só enquanto vai (depois, a da mesa já está lá e o daMesa() acima segura)
    const nome = m.nome();
    mandadas.add(nome);
    m.salvar({ dados: JSON.stringify(local) }).catch(() => {}).finally(() => setTimeout(() => mandadas.delete(nome), 3000));
  });
  function origem() {
    const m = mesa();
    if (daMesa()) return m.mestre() ? 'mesa-mestre' : 'mesa';
    return m && m.naSala() && m.mestre() ? 'local-mestre' : 'local';
  }
  // o player numa sessão com a criação do mestre não mexe nela
  const podeEditar = () => origem() !== 'mesa';
  // mudança feita direto no guia (lápis e + das opções): fn(config) muda a criação deste aparelho e, se a mesa já usa
  // a criação deste mestre, a da mesa também (manda na hora)
  async function editar(fn) {
    fn(local); mudou();
    const m = mesa();
    if (origem() !== 'mesa-mestre') return true;
    const c = daMesa();
    fn(c);
    const json = JSON.stringify(c);
    if (json.length > TAM_MESA) return false;
    try { await m.salvar({ dados: json }); return true; } catch { return false; }
  }

  // ---------- rolar ----------
  const ladoMax = (t) => Math.max(t.dado || 0, ...t.linhas.map((l) => l.ate));
  const linhaDo = (t, r) => t.linhas.find((l) => r >= l.de && r <= l.ate) || null;
  const d = (n) => 1 + Math.floor(Math.random() * n);
  // linhas no editor: "1 texto", "3-4 texto"
  const linhasTxt = (t) => t.linhas.map((l) => `${l.de}${l.ate !== l.de ? '-' + l.ate : ''} ${l.txt}`).join('\n');
  function lerLinhas(txt) {
    const out = [];
    let prox = 1;
    for (const bruto of String(txt).split('\n')) {
      const s = bruto.trim();
      if (!s) continue;
      const m = /^(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?\s*[.:)\-–]?\s+(.+)$/.exec(s);
      if (m) { const de = +m[1], ate = m[2] ? Math.max(de, +m[2]) : de; out.push({ de, ate, txt: m[3].trim() }); prox = ate + 1; }
      else { out.push({ de: prox, ate: prox, txt: s }); prox++; }
    }
    return out;
  }
  const listaTxt = (s) => String(s || '').split('\n').map((x) => x.trim()).filter(Boolean);

  // ---------- a roleta: uma fita de palavras parada na linha que saiu, entre as linhas vermelhas ----------
  // (o sorteio em si, com a animação, é o de sorteio.js) itens: [{ n: '1', txt }]; devolve { el, mostrar(indice) }
  // ---------- peças de tela ----------
  function h(tag, props, ...kids) {
    const e = document.createElement(tag);
    if (props) for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k === 'value') e.value = v;
      else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat(Infinity)) if (c != null && c !== false) e.append(c);
    return e;
  }
  // o mestre, numa sessão: manda a criação pra mesa (os players só usam depois disso)
  function caixaMesa(ctx, avisar) {
    const m = mesa();
    if (!(m && m.naSala() && m.mestre())) return null;
    const bt = (txt, fn, cls = '') => h('button', { type: 'button', class: 'sk-cria-bt mini ' + cls, onclick: fn }, h('span', { text: txt }));
    return h('div', { class: 'sk-cria-ed-mesa' },
      h('p', { text: daMesa() ? `A mesa "${m.nome()}" já usa a sua criação. Mande de novo quando mudar alguma coisa.` : `Os players da mesa "${m.nome()}" só usam esta criação depois que você mandar.` }),
      h('div', { class: 'sk-cria-linha' },
        bt('Mandar pra mesa', async () => {
          const json = JSON.stringify(local), grande = 'A criação ficou grande demais pra mandar pra mesa (passa de 1,2 MB). Tire linhas de roleta ou textos longos.';
          if (semComeco(local)) { avisar('A criação está vazia: falta uma etapa com bloco que apareça pra todo mundo (sem condição). Os players iam ver a tela vazia.'); return; }
          if (json.length > TAM_MESA) { avisar(grande); return; }
          // a mesa tem etapas que esta criação não tem: elas sumiriam pra todos os players
          const na = daMesa(), somem = na ? na.etapas.filter((e) => !local.etapas.some((x) => x.id === e.id)).map((e) => e.nome || 'Etapa') : [];
          if (somem.length) {
            const nomes = [...new Set(somem)], rot = nomes.length > 4 ? `${nomes.slice(0, 4).join(', ')} e outras` : nomes.join(', ');
            if (!(await confirmar(`A criação deste aparelho não tem ${somem.length === 1 ? '1 etapa que está' : `${somem.length} etapas que estão`} na mesa: ${rot}. Mandando, ${somem.length === 1 ? 'ela some' : 'elas somem'} pra todos os players.`, 'Mandar assim mesmo'))) return;
          }
          try { await m.salvar({ dados: json }); sujo = false; ctx.avisar('Criação mandada pra mesa.'); ctx.repintar(); } catch (e) { avisar(e && e.sala === 'grande' ? grande : 'Não deu pra mandar. Tente de novo.'); }
        }, 'pri'),
        daMesa() ? bt('Trazer a da mesa', async () => { if (await confirmar('Trocar a criação deste aparelho pela que está na mesa?', 'Trocar')) { local = daMesa(); mudou(); ctx.repintar(); } }) : null));
  }

  window.__criacaoDados = {
    atual, local: () => local, trocar, mudou, origem, podeEditar, editar, limpar, vazio, bloco, uid, BLOCOS,
    ladoMax, linhaDo, d, lerLinhas, linhasTxt, listaTxt, h, caixaMesa, sujo: () => sujo,
    naoCoube: () => naoCoube, vazia: () => vazia(local), faltando, repor, deArquivo,
  };
})();
/* ================= Criação rápida: a moldura de HUD =================
   Duas molduras desenhadas em SVG e refeitas quando o elemento muda de tamanho, tudo em currentColor (a cor do site):
   - pecas: a cheia (aba listrada, barra embaixo, faixas, encaixes e detalhes de visor), que hoje é a do quadro;
   - pecasGuia: a do guia da Criação rápida, limpa pra não disputar com o texto: um fio fino, o canto de cima à
     esquerda e o de baixo à direita acesos (o cortado do site) e a pontinha cheia no corte.
   A do guia vem em três grupos (em cima, lados, embaixo) pra religar em pedaços depois de uma queda de energia
   (passagem.js). E se desgasta: a cada passo passado, mais pixels mortos no contorno e uma rachadura no canto de cima
   à direita que cresce (desgaste(n)); a rachadura acende quando a energia cai. */
(function criacaoHud() {
  const NS = 'http://www.w3.org/2000/svg';
  const P = (pts) => pts.map(([x, y]) => `${Math.round(x * 10) / 10},${Math.round(y * 10) / 10}`).join(' ');
  const pol = (cls, pts) => `<polygon class="${cls}" points="${P(pts)}"/>`;
  const lin = (cls, pts) => `<polyline class="${cls}" points="${P(pts)}"/>`;
  const GRAFICO = [10, 6, 13, 4, 8, 15, 6, 11, 5, 9, 13, 7, 10, 4];
  // sorteio fixo (a mesma cicatriz no mesmo lugar toda vez que redesenha)
  function semente(n) { let a = n >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  function pecas(w, h) {
    const T = 12, B = h - 12, L = 1, R = w - 1, cima = [], lados = [], baixo = [];
    const peq = w < 560;
    const ta = peq ? 24 : 34 + w * 0.04, tb = ta + Math.min(peq ? 120 : 250, w * 0.34);
    const bw = Math.min(peq ? 110 : 220, w * 0.3), ba = (w - bw) / 2;
    const ny = Math.max(T + 70, h * 0.38), nh = Math.min(76, h * 0.16);
    const fora = [[L, T + 22], [L + 22, T], [ta, T], [ta + 11, L], [tb, L], [tb + 11, T], [R - 30, T], [R, T + 30],
      [R, ny], [R - 6, ny + 6], [R - 6, ny + nh], [R, ny + nh + 6], [R, B - 24], [R - 24, B],
      [ba + bw + 11, B], [ba + bw, h - 1], [ba, h - 1], [ba - 11, B], [L + 14, B], [L, B - 14]];
    // em cima: a aba listrada, a cantoneira, as linhas de dados e as setas
    for (let x = ta + 18; x < tb - 8; x += 13) cima.push(pol('hd-f', [[x, T - 2], [x + 7, 3], [x + 12, 3], [x + 5, T - 2]]));
    cima.push(pol('hd-f', [[L, T + 22], [L + 22, T], [L + 72, T], [L + 72, T + 4], [L + 24, T + 4], [L + 4, T + 24], [L + 4, T + 72], [L, T + 72]]));
    [[30, 0], [16, 4], [23, 8]].forEach(([lw, dy]) => cima.push(`<rect class="hd-d" x="${L + 36}" y="${T + 12 + dy}" width="${lw}" height="2"/>`));
    for (let k = 0; k < 3; k++) { const x = R - 96 + k * 8, y = T + 18; cima.push(lin('hd-c', [[x, y - 5], [x + 5, y], [x, y + 5]])); }
    // lados: o contorno, a moldura fina de dentro, a faixa listrada da esquerda e os encaixes da direita
    lados.push(pol('hd-l', fora));
    lados.push(pol('hd-l2', [[L + 15, T + 24], [L + 31, T + 8], [R - 33, T + 8], [R - 11, T + 30], [R - 11, B - 26], [R - 29, B - 8], [L + 25, B - 8], [L + 15, B - 18]]));
    const y0 = h * 0.5, y1 = Math.min(B - 46, y0 + Math.max(90, h * 0.24));
    for (let y = y0; y < y1; y += 9) lados.push(pol('hd-f', [[L + 3, y + 7], [L + 11, y], [L + 11, y + 4], [L + 3, y + 11]]));
    for (let k = 0; k < 3; k++) lados.push(`<rect class="hd-f" x="${R - 4}" y="${Math.round(ny + 14 + k * 16)}" width="4" height="9"/>`);
    // embaixo: a barra, a cantoneira, as bolinhas, o + e o gráfico de barrinhas
    baixo.push(pol('hd-f', [[ba - 5, B + 3], [ba + bw + 5, B + 3], [ba + bw - 1, h - 4], [ba + 1, h - 4]]));
    baixo.push(pol('hd-f', [[R, B - 72], [R, B - 24], [R - 24, B], [R - 72, B], [R - 72, B - 4], [R - 26, B - 4], [R - 4, B - 26], [R - 4, B - 72]]));
    for (let k = 0; k < 4; k++) baixo.push(`<circle class="${k ? 'hd-c' : 'hd-f'}" cx="${L + 38 + k * 12}" cy="${B - 18}" r="3"/>`);
    baixo.push(lin('hd-c', [[L + 92, B - 18], [L + 102, B - 18]]), lin('hd-c', [[L + 97, B - 23], [L + 97, B - 13]]));
    if (!peq) GRAFICO.forEach((a, k) => baixo.push(`<rect class="hd-d" x="${R - 46 - k * 6}" y="${B - 12 - a}" width="2" height="${a}"/>`));
    return pol('hd-fd', fora) + `<g class="hd-g1">${cima.join('')}</g><g class="hd-g2">${lados.join('')}</g><g class="hd-g3">${baixo.join('')}</g>`;
  }

  function pecasGuia(w, h, desgaste) {
    const L = 1, T = 1, R = w - 1, B = h - 1, peq = w < 560, c = peq ? 16 : 24, dano = [];
    const bx = Math.min(200, w * 0.3), by = Math.min(peq ? 44 : 72, h * 0.2);
    const fora = [[L + c, T], [R, T], [R, B - c], [R - c, B], [L, B], [L, T + c]];
    const cima = lin('hd-l', [[L, T + c + by], [L, T + c], [L + c, T], [L + c + bx, T]]) + pol('hd-f', [[L + c, T - 1], [L + c + bx * 0.4, T - 1], [L + c + bx * 0.4 - 4, T + 3], [L + c + 2, T + 3]]);
    const baixo = lin('hd-l', [[R, B - c - by], [R, B - c], [R - c, B], [R - c - bx, B]]) + pol('hd-f', [[R + 1, B - c + 7], [R + 1, B + 1], [R - c + 7, B + 1]]);
    // o desgaste: pixels mortos cortando o contorno e a rachadura no canto de cima à direita
    if (desgaste > 0) {
      const r = semente(97);
      const pontos = [() => [L + c + r() * (R - c - 30), T], () => [L, T + c + r() * (B - c - 20)], () => [R, T + 30 + r() * (B - c - 40)], () => [L + 20 + r() * (R - c - 30), B]];
      for (let i = 0; i < Math.min(24, desgaste * 3); i++) {
        const [x, y] = pontos[i % pontos.length](), s = 3 + Math.floor(r() * 4);
        dano.push(`<rect class="hd-morto" x="${Math.round(x - s / 2)}" y="${Math.round(y - s / 2)}" width="${s}" height="${s}"/>`);
      }
      if (desgaste >= 2) {
        // no celular a rachadura é menor, pra não passar por trás do título
        const k = peq ? 0.45 : 1, tr = [[R, T]];
        for (let i = 1; i <= Math.min(9, 2 + desgaste); i++) tr.push([R - (i * 15 + r() * 8) * k, T + (i * 11 + (r() - 0.5) * 14) * k]);
        dano.push(lin('hd-trinca', tr));
        if (desgaste >= 4) { const m = tr[Math.floor(tr.length / 2)]; dano.push(lin('hd-trinca', [m, [m[0] - (20 + r() * 10) * k, m[1] - 18 * k], [m[0] - 34 * k, m[1] - (24 + r() * 8) * k]])); }
      }
    }
    return pol('hd-fd', fora) + `<g class="hd-g1">${cima}</g><g class="hd-g2">${pol('hd-l2', fora)}</g><g class="hd-g3">${baixo}</g><g class="hd-g4">${dano.join('')}</g>`;
  }

  // põe a moldura em el (que precisa de position) e refaz quando el muda de tamanho ou de desgaste; guia: a limpa
  function moldura(el, guia = false) {
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'sk-hud');
    svg.setAttribute('aria-hidden', 'true');
    el.prepend(svg);
    let antes = '', desgaste = 0;
    const desenhar = () => {
      const w = el.clientWidth, h = el.clientHeight;
      if (!w || !h || antes === `${w}x${h}x${desgaste}`) return;
      antes = `${w}x${h}x${desgaste}`;
      svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
      svg.innerHTML = guia ? pecasGuia(w, h, desgaste) : pecas(w, h);
    };
    if (window.ResizeObserver) new ResizeObserver(desenhar).observe(el);
    else window.addEventListener('resize', desenhar);
    desenhar();
    return { svg, desgaste(n) { desgaste = Math.max(0, Math.min(8, n | 0)); desenhar(); }, nivel: () => desgaste };
  }

  window.__criacaoHud = { moldura };
})();
/* ================= Criação rápida: a passagem de passo (o túnel) =================
   Trocar de passo (Próximo, Voltar ou tocando num passo) atravessa um túnel de anéis por cima da tela de HUD, com a
   infraestrutura parecendo avariada. O passo novo já está na tela desde o começo (o guia pinta na hora); aqui é só o
   show por cima, uns 1,5 s:
   - números: o contador de passo rodando como placar (01 / 07 → 02 / 07), a profundidade em cada anel (Z-04.2),
     colunas de código nas margens, a barra de sincronização que trava em 87% antes de completar e o relógio T+;
   - piscadas: a energia cai e volta algumas vezes, a moldura religa em pedaços (em cima, lados, embaixo), uma linha
     de varredura desce e o brilho fica instável um instante depois que chega;
   - dano: anéis quebrados (um desalinhado e um que falha e some), faixas que escorregam, estática, avisos piscando,
     pixels mortos, faíscas nos encaixes da direita, tremor no meio do túnel e o título do passo chegando corrompido.
   O dano piora a cada passo (desgaste, que também deixa cicatriz na moldura: hud.js). Tocar de novo pula. Com "menos
   movimento" ligado no aparelho não tem animação. */
(function criacaoPassagem() {
  const DUR = 1500, TROCA = 0.55, ANEIS = 4; // anéis no túnel (eram 8: ficava carregado demais)
  const ERROS = ['ERR 0x3F · SINAL INSTÁVEL', 'PERDA DE PACOTE 12%', 'SETOR 07 SEM RESPOSTA', 'REROTEANDO ENERGIA…', 'FALHA NO NÚCLEO 0x1C'];
  const GLIFOS = '#%&01X7/\\<>';
  const semMovimento = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const leve = () => matchMedia('(max-width: 760px)').matches;
  const R = (a, b) => a + Math.random() * (b - a);
  const hex = (n = 4) => Math.floor(Math.random() * 16 ** n).toString(16).toUpperCase().padStart(n, '0');
  const dentro = (t, a, b) => t >= a && t < b;
  let atual = null;

  // o triângulo do aviso (ícone do artista): o canvas precisa dele como imagem, com largura e altura;
  // o contorno branco vira preto, porque desse tamanho a mistura dos dois some na faixa
  const alerta = new Image();
  function carregarAlerta() {
    const u = !alerta.src && /url\("(.+)"\)/.exec(getComputedStyle(document.documentElement).getPropertyValue('--ic-alerta'));
    if (u) alerta.src = u[1].replace('%3Csvg ', "%3Csvg width='72' height='72' ").replaceAll('%23fff', '%23000');
  }

  // a cor do site já resolvida (a --hud pode ser color-mix/oklch, que o canvas nem sempre entende)
  function corDe(el) {
    const s = getComputedStyle(el).color, c = document.createElement('canvas');
    c.width = c.height = 1;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.fillStyle = '#000'; x.fillStyle = s; x.fillRect(0, 0, 1, 1);
    const [r, g, b] = x.getImageData(0, 0, 1, 1).data;
    return r + g + b > 30 ? [r, g, b] : [255, 77, 106];
  }

  function tocar(o) {
    if (atual) atual.fim();
    if (semMovimento()) return;
    carregarAlerta();
    atual = rodar(o);
  }

  function rodar({ raiz, vidro, corpo, velho, rolou, de, para, total, desgaste }) {
    const dir = para >= de ? 1 : -1, k = Math.min(1, 0.55 + 0.09 * desgaste), pouco = leve();
    const dpr = Math.min(2, window.devicePixelRatio || 1), W = vidro.clientWidth, H = vidro.clientHeight;
    const svg = vidro.querySelector('.sk-hud');
    const [cr, cg, cb] = corDe(svg || vidro);
    const cor = (a) => `rgba(${cr},${cg},${cb},${a})`, dia = !document.documentElement.classList.contains('cpr-escuro');
    // no modo claro o túnel é o mesmo, com tinta escura no lugar da luz
    const p = dia ? [65, 63, 84] : [255, 255, 255], clara = (a) => `rgba(${(cr + p[0]) >> 1},${(cg + p[1]) >> 1},${(cb + p[2]) >> 1},${a})`;
    const CIANO = (a) => (dia ? `rgba(0,99,127,${a})` : `rgba(77,225,255,${a})`), BRANCO = (a) => `rgba(${p},${a})`, FUNDO = (a) => (dia ? `rgba(203,204,214,${a})` : `rgba(0,0,0,${a})`);
    const fonte = getComputedStyle(vidro).getPropertyValue('--font-titulo').trim() || 'sans-serif';

    // o passo que sai, por cima, indo embora; o que chega, por baixo, aparecendo
    // (uma caixa parada no lugar do corpo, que corta; dentro, a cópia do passo de antes, que cresce e some)
    let fantasma = null, sai = null;
    if (velho && velho.length) {
      fantasma = document.createElement('div');
      fantasma.className = 'sk-cria-fantasma' + (dir < 0 ? ' volta' : '');
      fantasma.setAttribute('aria-hidden', 'true');
      fantasma.inert = true;
      Object.assign(fantasma.style, { top: corpo.offsetTop + 'px', left: corpo.offsetLeft + 'px', width: corpo.offsetWidth + 'px', height: corpo.offsetHeight + 'px' });
      sai = document.createElement('div');
      sai.className = 'sk-cria-corpo';
      sai.append(...velho);
      fantasma.append(sai);
      vidro.append(fantasma);
      sai.scrollTop = rolou || 0;
    }
    corpo.classList.remove('chegando', 'volta');
    void corpo.offsetWidth;
    corpo.classList.add('chegando');
    if (dir < 0) corpo.classList.add('volta');
    const cv = document.createElement('canvas');
    cv.className = 'sk-cria-tunel';
    cv.setAttribute('aria-hidden', 'true');
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    vidro.append(cv);
    const x = cv.getContext('2d');

    // o título do passo novo chega corrompido
    const titulo = corpo.querySelector('h3'), certo = titulo ? titulo.textContent : '';
    // piscadas (queda de energia): janelas de tempo; com desgaste, mais uma
    const quedas = [[0.03, 0.07], [0.47, 0.5], [0.56, 0.59], [0.86, 0.9], ...(desgaste >= 3 ? [[0.71, 0.73]] : [])].map(([a, b]) => ({ a, b, vista: false }));
    const rajadas = [[0.1, 0.16], [0.5, 0.56], [0.7, 0.74]];
    const centro = [W / 2, H / 2 + 6], base = Math.min(W, H) * 0.34;
    const ny = Math.max(82, H * 0.38), faiscas = [];
    const ini = performance.now();
    let raf = 0, fechado = false, religou = false, corrompeu = false;
    const tPassado = desgaste * 1.5;

    function anel(i, t) {
      let z = 6 - ((t * 7 + i * (6.4 / ANEIS)) % 6.4);
      if (dir < 0) z = 6.2 - z;
      if (z <= 0.2) return;
      const r = (base * 0.28) / z * 3.4, a = Math.min(1, (6 - z) / 2) * Math.min(1, z / 0.6);
      if (i === ANEIS - 1 && t > 0.4 && (t > 0.48 || Math.random() < 0.5)) return; // o anel que falha e some
      const quebrado = i % 2 === 0 && Math.random() < 0.6 + 0.4 * k, rot = t * (i % 2 ? 2 : -1.5) + i;
      const dx = i === 2 ? R(-5, 5) * k : 0;
      x.save();
      x.globalAlpha = a * 0.9;
      x.strokeStyle = i % 2 ? cor(1) : clara(1);
      x.lineWidth = i % 3 === 0 ? 2 : 1.2;
      if (quebrado) {
        const n = 5, abre = 0.95 - 0.35 * k;
        for (let j = 0; j < n; j++) { const g = rot + (j * Math.PI * 2) / n; x.beginPath(); x.ellipse(centro[0] + dx, centro[1], r, r * 0.9, 0, g, g + abre); x.stroke(); }
      } else {
        if (i % 3 === 1) x.setLineDash([8, 6]);
        x.beginPath(); x.ellipse(centro[0] + dx, centro[1], r, r * 0.9, 0, 0, Math.PI * 2); x.stroke();
      }
      // a profundidade do anel
      if (r > 40 && r < Math.max(W, H)) {
        const g = t * 2 + i;
        x.setLineDash([]);
        x.globalAlpha = a * 0.85;
        x.fillStyle = clara(1);
        x.font = '11px monospace';
        x.fillText(`Z-${(z * 10).toFixed(1)}`, centro[0] + Math.cos(g) * r, centro[1] + Math.sin(g) * r * 0.9);
      }
      x.restore();
    }
    // o contador rodando como placar
    function contador(t) {
      const u = Math.max(0, Math.min(1, (t - 0.45) / 0.17)), sob = u < 1 ? 1 - Math.pow(1 - u, 3) : 1;
      const y = 42, alto = 30;
      x.save();
      x.font = `700 28px ${fonte}`;
      x.textAlign = 'right';
      x.textBaseline = 'middle';
      x.beginPath(); x.rect(centro[0] - 90, y - alto / 2 - 2, 70, alto + 4); x.clip();
      x.fillStyle = cor(1);
      x.shadowColor = cor(0.8); x.shadowBlur = 10;
      x.fillText(String(de).padStart(2, '0'), centro[0] - 24, y - sob * alto * dir);
      x.fillText(String(para).padStart(2, '0'), centro[0] - 24, y + (1 - sob) * alto * dir);
      x.restore();
      x.save();
      x.font = `700 28px ${fonte}`;
      x.textAlign = 'left'; x.textBaseline = 'middle';
      x.fillStyle = clara(0.9);
      x.fillText(`/ ${String(total).padStart(2, '0')}`, centro[0] - 14, y);
      x.restore();
    }
    function numeros(t, agora) {
      x.save();
      x.font = '11px monospace';
      x.textBaseline = 'middle';
      const linhas = Math.floor((H - 130) / 18);
      for (let i = 0; i < linhas; i++) {
        x.globalAlpha = 0.25 + 0.5 * Math.random();
        x.fillStyle = clara(1);
        x.fillText(`${hex()} ${hex(2)}`, 34, 70 + i * 18);
        if (!pouco) x.fillText(hex(), W - 74, 70 + i * 18);
      }
      x.globalAlpha = 1;
      // sincronização: sobe, trava em 87% e completa
      const pc = t < 0.35 ? Math.round((t / 0.35) * 87) : t < 0.55 ? 87 : Math.min(100, Math.round(87 + ((t - 0.55) / 0.25) * 13));
      const travado = t >= 0.35 && t < 0.55, bx = centro[0] - 110, by = H - 50;
      if (!travado || Math.floor(agora / 120) % 2) {
        x.fillStyle = travado ? CIANO(1) : cor(1);
        x.font = '12px monospace';
        x.fillText(`SINC ${String(pc).padStart(3, '0')}%${travado ? ' · AGUARDANDO' : ''}`, bx, by - 10);
      }
      for (let i = 0; i < 22; i++) { x.fillStyle = i < Math.round(pc / 100 * 22) ? cor(1) : cor(0.18); x.fillRect(bx + i * 10, by, 7, 6); }
      // relógio de missão
      x.fillStyle = clara(0.9);
      x.font = '12px monospace';
      x.fillText(`T+00:${String(Math.floor(tPassado + t * 1.5)).padStart(2, '0')}.${String(Math.floor(((tPassado + t * 1.5) % 1) * 100)).padStart(2, '0')}`, W < 560 ? W - 122 : W - 150, W < 560 ? 72 : 40);
      x.restore();
    }
    function dano(t, agora) {
      // faixas que escorregam e a linha do corte
      const forte = rajadas.some(([a, b]) => dentro(t, a, b));
      if (forte || Math.random() < 0.25 * k) {
        const n = (pouco ? 1 : 2) + Math.floor(Math.random() * (forte ? 4 : 2) * k);
        x.setTransform(1, 0, 0, 1, 0, 0);
        for (let i = 0; i < n; i++) {
          const y = R(0, cv.height), h = R(3, 22) * dpr, dx = R(-40, 40) * k * dpr;
          x.drawImage(cv, 0, y, cv.width, h, dx, y, cv.width, h);
          x.fillStyle = Math.random() < 0.5 ? cor(0.7) : CIANO(0.6);
          x.fillRect(R(0, cv.width * 0.6), y, R(40, 220) * dpr, dpr);
        }
        x.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      // estática
      if (dentro(t, 0.15, 0.35) || dentro(t, 0.7, 0.8)) {
        const n = (pouco ? 70 : 170) * k;
        for (let i = 0; i < n; i++) { x.fillStyle = Math.random() < 0.5 ? BRANCO('.35') : cor(0.35); x.fillRect(R(0, W), R(0, H), R(1, 3), 1); }
      }
      // pixels mortos
      for (let i = 0; i < 6 * k; i++) { x.fillStyle = Math.random() < 0.3 ? CIANO(0.9) : cor(0.9); x.fillRect(R(0, W), R(0, H), R(4, 10), R(4, 10)); }
      // aviso piscando, com listras
      if (Math.floor(agora / 90) % 2) {
        const e = ERROS[(Math.floor(t * 4) + desgaste) % ERROS.length], ax = W - 300, ay = H - 76;
        x.fillStyle = cor(1);
        x.fillRect(ax, ay, 262, 22);
        x.fillStyle = 'rgba(0,0,0,.25)';
        for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(ax + 232 + i * 8, ay + 22); x.lineTo(ax + 240 + i * 8, ay); x.lineTo(ax + 244 + i * 8, ay); x.lineTo(ax + 236 + i * 8, ay + 22); x.fill(); }
        x.fillStyle = dia ? '#fff' : '#07070b';
        x.font = '700 12px monospace';
        x.textBaseline = 'middle';
        if (alerta.complete && alerta.naturalWidth) x.drawImage(alerta, ax + 5, ay + 2, 18, 18);
        x.fillText(e, ax + 28, ay + 11);
      }
      // faíscas nos encaixes da direita
      if (dentro(t, 0.45, 0.75) && !pouco) for (let i = 0; i < 3 * k; i++) {
        const j = Math.floor(R(0, 3));
        faiscas.push({ x: W - 4, y: ny + 18 + j * 16, vx: R(-260, -60), vy: R(-160, 60), v: 0, max: R(0.15, 0.4) });
      }
    }
    let antes = ini;
    function voar(agora) {
      const dt = Math.min(0.05, (agora - antes) / 1000);
      antes = agora;
      for (let i = faiscas.length - 1; i >= 0; i--) {
        const f = faiscas[i];
        f.v += dt;
        if (f.v > f.max) { faiscas.splice(i, 1); continue; }
        const px = f.x, py = f.y;
        f.vy += 600 * dt; f.x += f.vx * dt; f.y += f.vy * dt;
        x.strokeStyle = Math.random() < 0.3 ? BRANCO('.95') : clara(1);
        x.lineWidth = 1.5;
        x.beginPath(); x.moveTo(px, py); x.lineTo(f.x, f.y); x.stroke();
      }
    }

    function quadro(agora) {
      if (fechado) return;
      const t = (agora - ini) / DUR;
      x.setTransform(dpr, 0, 0, dpr, 0, 0);
      x.clearRect(0, 0, W, H);
      // escurece (no claro, apaga) o meio enquanto atravessa
      if (t < 0.7) {
        const g = x.createRadialGradient(centro[0], centro[1], 0, centro[0], centro[1], Math.max(W, H) * 0.6);
        g.addColorStop(0, FUNDO(0.55 * Math.min(1, t * 6) * (1 - Math.max(0, (t - 0.55) / 0.15)))); g.addColorStop(1, FUNDO(0));
        x.fillStyle = g; x.fillRect(0, 0, W, H);
      }
      if (t < 1) for (let i = 0; i < ANEIS; i++) anel(i, t);
      contador(t);
      numeros(t, agora);
      // linha de varredura
      if (dentro(t, 0.62, 0.9)) {
        const y = ((t - 0.62) / 0.28) * H, g = x.createLinearGradient(0, y - 40, 0, y + 4);
        g.addColorStop(0, cor(0)); g.addColorStop(1, clara(0.35));
        x.fillStyle = g; x.fillRect(0, y - 40, W, 44);
        x.fillStyle = clara(0.8); x.fillRect(0, y + 3, W, 1);
      }
      voar(agora);
      dano(t, agora);
      // queda de energia, rachadura acesa, moldura religando
      // (aparelho lento: cada queda apaga ao menos um quadro, mesmo se nenhum caiu dentro da janela)
      let apaga = false;
      for (const q of quedas) if (dentro(t, q.a, q.b) || (t >= q.b && !q.vista && t < 1)) { apaga = true; q.vista = true; break; }
      raiz.classList.toggle('apagada', apaga);
      vidro.classList.toggle('queda', dentro(t, 0.03, 0.95) && (apaga || Math.random() < 0.15));
      if (!religou && t >= 0.6) { religou = true; vidro.classList.add('religa'); }
      // tremor no meio do túnel
      vidro.style.translate = dentro(t, 0.45, 0.62) ? `${(R(-6, 6) * k).toFixed(1)}px ${(R(-4, 4) * k).toFixed(1)}px` : '';
      // o conteúdo treme separado em vermelho e ciano nas rajadas
      const gl = rajadas.some(([a, b]) => dentro(t, a, b)) || Math.random() < 0.06 * k;
      corpo.classList.toggle('gl', gl);
      if (sai) sai.classList.toggle('gl', gl);
      if (gl) vidro.style.setProperty('--gx', `${(R(-8, 8) * k).toFixed(1)}px`);
      // o título chega corrompido e vai se consertando
      if (titulo && certo) {
        let u = (t - TROCA) / 0.32;
        if (u >= 1 && !corrompeu) u = 0.2; // aparelho lento: corrompe ao menos um quadro
        if (u < 1) corrompeu = true;
        titulo.textContent = u >= 1 ? certo : [...certo].map((c, i) => (c === ' ' || (u > 0 && Math.random() < u + (i % 3) * 0.05) ? c : GLIFOS[Math.floor(Math.random() * GLIFOS.length)])).join('');
      }
      if (t >= 1.05) { fim(); return; }
      raf = requestAnimationFrame(quadro);
    }
    function fim() {
      if (fechado) return;
      fechado = true; atual = null;
      cancelAnimationFrame(raf);
      cv.remove();
      if (fantasma) fantasma.remove();
      if (titulo && certo) titulo.textContent = certo;
      raiz.classList.remove('apagada');
      vidro.classList.remove('queda', 'religa');
      vidro.style.translate = '';
      corpo.classList.remove('chegando', 'volta', 'gl');
      // o brilho fica instável um instante
      vidro.classList.remove('oscila'); void vidro.offsetWidth; vidro.classList.add('oscila');
    }
    raf = requestAnimationFrame(quadro);
    return { fim };
  }

  window.__criacaoPassagem = { tocar, pular: () => { if (atual) atual.fim(); }, ativa: () => !!atual };
})();
/* ================= Criação rápida: o editor do mestre (o "Configurar"; abre pelo + dos passos) =================
   Nada vem pronto: o mestre monta a criação inteira aqui. Cada etapa vira um passo do guia, na ordem da lista, e
   junta blocos: texto, roleta (tabela com dado; dá pra ler a tabela do PDF carregado em Livros), escolha, texto
   livre, pontos pra dividir, valor fixo e página do livro. Cada bloco escreve num campo da ficha (qualquer um).
   Uma etapa pode aparecer só pra quem respondeu algo numa escolha de outra etapa (uma classe, uma origem…).
   Vale pra qualquer RPG: os campos vêm da ficha aberta e os exemplos das dicas são de temas sorteados.
   Duas abas: Etapas e Livro (uma página do PDF carregado em Livros, pra consultar enquanto monta).
   Os dados ficam em dados.js (aparelho, arquivo .json, "Mandar pra mesa"); o guia (guia.js) mostra e aplica. */
(function criacaoEtapas() {
  const T = window.__criacaoDados;
  if (!T) return;
  const { h, uid } = T;

  // ---------- os campos da ficha (pra escolher onde cada bloco escreve) ----------
  // os campos de texto e número da ficha montada (data-f), com o nome que a ficha mostra (aria-label)
  const CAMPOS = [];
  function campos() {
    if (CAMPOS.length) return CAMPOS;
    const vistos = new Set();
    for (const el of document.querySelectorAll('[data-f]')) {
      const k = el.dataset.f;
      if (!k || vistos.has(k) || el.type === 'checkbox' || el.type === 'file' || el.type === 'hidden') continue;
      const lab = el.getAttribute('aria-label') || '';
      vistos.add(k); CAMPOS.push({ k, lab: lab && lab !== k ? lab : '', n: el.type === 'number' });
    }
    return CAMPOS;
  }
  const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
  // o que a pessoa digitou → a chave do campo (aceita o nome mostrado também: CAR, BODY…)
  function acharCampo(txt) {
    const s = norm(txt);
    if (!s) return '';
    const c = campos().find((x) => norm(x.k) === s) || campos().find((x) => x.lab && norm(x.lab) === s);
    return c ? c.k : null;
  }
  const rotulo = (k) => { const c = campos().find((x) => x.k === k); return c && c.lab ? `${c.lab} (${k})` : k; };
  let lista = null;
  function listaCampos() {
    if (lista && document.body.contains(lista)) return lista;
    lista = h('datalist', { id: 'sk-cria-campos' }, campos().map((c) => h('option', { value: c.k, label: c.lab || null })));
    document.body.append(lista);
    return lista;
  }

  // ---------- exemplos das dicas: um tema sorteado (sorteia de novo cada vez que o Configurar abre) ----------
  const TEMAS = [
    { tema: 'fantasia', etapa: 'Raça', pergunta: 'Qual a sua raça?', opcoes: ['Elfo', 'Anão', 'Humano'], extra: 'Visão no escuro', livre: 'Quem te ensinou a lutar?', pontos: 'Treino na guilda', roleta: ['Um dragão queimou a sua vila', 'Você achou um mapa antigo', 'Seu mestre sumiu sem aviso'], pagina: 'Raças', valor: 'Corda de 15 m' },
    { tema: 'terror', etapa: 'Trauma', pergunta: 'O que você viu naquela noite?', opcoes: ['Um vulto', 'Uma voz', 'Nada, e foi pior'], extra: 'Medo do escuro', livre: 'Quem ainda acredita em você?', pontos: 'Sangue-frio', roleta: ['Acorda sempre às 3h', 'Ouve o próprio nome no rádio', 'Não aparece em fotos'], pagina: 'Sanidade', valor: 'Lanterna' },
    { tema: 'faroeste', etapa: 'Passado', pergunta: 'Por que tem a cabeça a prêmio?', opcoes: ['Roubo de trem', 'Duelo', 'Engano da lei'], extra: 'Procurado em Tombstone', livre: 'Quem te deve um favor?', pontos: 'Anos na estrada', roleta: ['Um xerife te persegue', 'Ganhou um cavalo no pôquer', 'Tem uma mina no mapa'], pagina: 'Duelos', valor: 'Revólver com 6 balas' },
    { tema: 'espacial', etapa: 'Origem', pergunta: 'Onde você nasceu?', opcoes: ['Estação orbital', 'Colônia em Marte', 'Nave cargueira'], extra: 'Acostumado com gravidade zero', livre: 'Qual o nome da sua nave?', pontos: 'Treino da academia', roleta: ['Sobreviveu a um motim', 'Deve créditos a um sindicato', 'Achou um sinal alienígena'], pagina: 'Naves', valor: 'Traje espacial' },
    { tema: 'pós-apocalipse', etapa: 'Abrigo', pergunta: 'De onde você veio?', opcoes: ['Bunker', 'Caravana', 'Ruínas da cidade'], extra: 'Resistente à radiação', livre: 'O que você perdeu no fim do mundo?', pontos: 'Sobrevivência', roleta: ['Tem um cão fiel', 'Carrega um rádio quebrado', 'Conhece uma fonte limpa'], pagina: 'Mutações', valor: '3 latas de comida' },
    { tema: 'samurai', etapa: 'Clã', pergunta: 'A qual clã você serve?', opcoes: ['Clã do Dragão', 'Clã da Garça', 'Ronin, sem clã'], extra: 'Juramento de lealdade', livre: 'Quem foi o seu sensei?', pontos: 'Caminho da espada', roleta: ['Seu senhor foi traído', 'Herdou uma espada antiga', 'Tem uma dívida de honra'], pagina: 'Honra', valor: 'Katana' },
    { tema: 'super-heróis', etapa: 'Poder', pergunta: 'Como ganhou seus poderes?', opcoes: ['Acidente no laboratório', 'Nasceu assim', 'Tecnologia'], extra: 'Identidade secreta', livre: 'Quem sabe quem você é de verdade?', pontos: 'Treino com o mentor', roleta: ['Um vilão sabe seu nome', 'Seu traje foi um presente', 'Você salvou o prefeito'], pagina: 'Poderes', valor: 'Máscara' },
    { tema: 'cyberpunk', etapa: 'Gangue', pergunta: 'Qual a sua gangue?', opcoes: ['Valentinos', 'Maelstrom', 'Tyger Claws'], extra: 'Tatuagem da gangue', livre: 'Quem te deve um favor?', pontos: 'Treino da gangue', roleta: ['Um fixer te quer morto', 'Tem um chip roubado', 'Deve dinheiro pra um ripperdoc'], pagina: 'Gangues', valor: 'Agenda' },
  ];
  let ex = TEMAS[Math.floor(Math.random() * TEMAS.length)];
  function sortearTema() { const outros = TEMAS.filter((t) => t !== ex); ex = outros[Math.floor(Math.random() * outros.length)]; }

  // ---------- peças do editor ----------
  const bt = (txt, fn, cls = '') => h('button', { type: 'button', class: 'sk-cria-bt mini ' + cls, onclick: fn }, h('span', { text: txt }));
  const btIc = (ic, rot, fn, desligado, cls = '') => h('button', { type: 'button', class: 'sk-cria-st ' + cls, 'aria-label': rot, title: rot, disabled: desligado || null, onclick: fn }, icone(ic));
  // input que grava no change
  function entrada(obj, k, props = {}, depois) {
    const e = h(props.area ? 'textarea' : 'input', { class: props.area ? 'sk-cria-area' : 'sk-cria-in mini ' + (props.cls || ''), type: props.area ? null : props.type || 'text', maxlength: props.max || 120,
      placeholder: props.ph || null, 'aria-label': props.rot, rows: props.rows || null, spellcheck: props.area ? 'false' : null, min: props.min, max: props.maxN });
    e.value = obj[k] == null ? '' : String(obj[k]);
    e.addEventListener('change', () => { obj[k] = props.type === 'number' ? +e.value || 0 : e.value; T.mudou(); if (depois) depois(e); });
    return e;
  }
  // campo da ficha: digita ou escolhe na lista; avisa quando não existe
  function campoFicha(obj, k, rot, junta) {
    listaCampos();
    const soma = String(obj[k] || '').endsWith('+');
    const e = h('input', { class: 'sk-cria-in mini campo', type: 'text', list: 'sk-cria-campos', maxlength: 80, placeholder: 'campo da ficha', 'aria-label': `${rot}: campo da ficha` });
    e.value = String(obj[k] || '').replace(/\+$/, '');
    const aviso = h('small', { class: 'sk-cria-et-erro', role: 'status' });
    const cb = junta ? h('input', { type: 'checkbox', checked: soma || null, 'aria-label': `${rot}: juntar com o que já tem no campo` }) : null;
    const gravar = () => {
      const achado = acharCampo(e.value);
      aviso.textContent = achado === null ? 'Esse campo não existe na ficha.' : '';
      if (achado === null) return;
      if (achado) e.value = achado;
      obj[k] = achado ? achado + (cb && cb.checked ? '+' : '') : '';
      T.mudou();
    };
    e.addEventListener('change', gravar);
    if (cb) cb.addEventListener('change', gravar);
    return h('span', { class: 'sk-cria-et-campo' }, e, cb ? h('label', { class: 'sk-cria-et-junta' }, cb, h('span', { text: 'juntar' })) : null, aviso);
  }
  const sel = (obj, k, ops, rot, depois) => {
    const s = h('select', { class: 'sk-cria-sel mini', 'aria-label': rot }, ops.map(([v, t]) => h('option', { value: String(v), selected: String(obj[k]) === String(v) || null, text: t })));
    s.addEventListener('change', () => { obj[k] = typeof obj[k] === 'number' ? +s.value : s.value; T.mudou(); if (depois) depois(); });
    return s;
  };
  const mover = (arr, i, d, ctx) => { const j = i + d; if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; T.mudou(); ctx.repintar(); };
  const NOME_BLOCO = Object.fromEntries(T.BLOCOS);
  const DADOS = [4, 6, 8, 10, 12, 20, 100].map((n) => [n, `1d${n}`]);

  // ---------- cada tipo de bloco ----------
  function corpoBloco(b, ctx, todas) {
    const rot = b.nome || NOME_BLOCO[b.tipo];
    switch (b.tipo) {
      case 'porOpcao': {
        const escolhas = escolhasDe(todas, null), livro = b.livro = b.livro || { pag: 1, tab: 0, col: 0 };
        const es = h('select', { class: 'sk-cria-sel mini', 'aria-label': `${rot}: de qual escolha são as colunas` }, h('option', { value: '', text: 'De qual escolha?' }),
          escolhas.map((x) => h('option', { value: x.chave, selected: x.chave === b.escolha || null, text: x.nome })));
        es.addEventListener('change', () => { b.escolha = es.value; T.mudou(); });
        const destinos = SISTEMA.criacao && SISTEMA.criacao.porOpcao ? [['', 'O sistema decide'], ['pericias', 'Perícias'], ['armas', 'Armas e armaduras'], ['equipamento', 'Equipamento'], ['cyberware', 'Cyberware']] : null;
        const n = (obj, k, r, min, max) => h('label', { class: 'sk-cria-et-num' }, h('span', { text: r }), entrada(obj, k, { type: 'number', cls: 'num', rot: `${rot}: ${r}`, min, maxN: max }));
        return [h('div', { class: 'sk-cria-linha' }, entrada(b, 'nome', { cls: 'nome', ph: 'Nome (ex.: Equipamento do Papel)', rot: 'Nome da tabela' })),
          h('p', { class: 'sk-cria-et-dica', text: 'Uma tabela do livro com uma coluna pra cada opção de uma escolha (ex.: o equipamento de cada Papel). É lida do PDF de quem cria, na hora; vale a coluna da opção que ele marcou.' }),
          h('div', { class: 'sk-cria-linha' }, es,
            sel(b, 'modo', [['itens', 'Lista (o que tem "ou", marca)'], ['niveis', 'Nome e nível'], ['pontos', 'Pontos pra dividir']], `${rot}: o que é a tabela`, () => ctx.repintar()),
            destinos ? sel(b, 'destino', destinos, `${rot}: onde cai na ficha`) : null),
          h('div', { class: 'sk-cria-linha' }, n(livro, 'pag', 'Da página', 1, 9999), n(livro, 'ate', 'até a página', 0, 9999)),
          b.modo === 'pontos' ? h('div', { class: 'sk-cria-linha' }, n(b, 'total', 'Pontos', 0, 999), n(b, 'min', 'Mínimo', 0, 99), n(b, 'max', 'Máximo', 0, 99)) : null];
      }
      case 'texto':
        return [h('p', { class: 'sk-cria-et-dica', text: 'Aparece na etapa como explicação.' }), entrada(b, 'txt', { area: true, rows: 3, max: 2000, rot: 'Texto' })];
      case 'roleta': {
        const area = h('textarea', { class: 'sk-cria-area', rows: Math.min(12, Math.max(4, b.linhas.length + 1)), spellcheck: 'false', 'aria-label': `Linhas da roleta ${rot}`, placeholder: `1 ${ex.roleta[0]}\n2 ${ex.roleta[1]}\n3-4 ${ex.roleta[2]}` });
        area.value = T.linhasTxt(b);
        const info = h('small', { text: b.linhas.length ? `${b.linhas.length} linhas` : 'vazia' });
        area.addEventListener('change', () => { b.linhas = T.lerLinhas(area.value); T.mudou(); info.textContent = b.linhas.length ? `${b.linhas.length} linhas` : 'vazia'; });
        return [h('div', { class: 'sk-cria-linha' }, entrada(b, 'nome', { cls: 'nome', ph: 'Nome da roleta', rot: 'Nome da roleta' }), sel(b, 'dado', DADOS, 'Dado'), info),
          h('div', { class: 'sk-cria-linha' }, h('span', { text: 'Vai pro campo' }), campoFicha(b, 'campo', rot, true)),
          lerDoPdf(b, ctx),
          h('p', { class: 'sk-cria-et-dica', text: 'Uma linha por resultado, começando pelo número (ou pela faixa, como 3-4). O player gira ou escolhe. Pra preencher mais campos com a linha: 1 texto | NOME DO CAMPO = valor' }), area];
      }
      case 'escolha':
        return [h('div', { class: 'sk-cria-linha' }, entrada(b, 'nome', { cls: 'nome', ph: `Pergunta (ex.: ${ex.pergunta})`, rot: 'Pergunta da escolha' })),
          h('div', { class: 'sk-cria-linha' }, h('span', { text: 'Vai pro campo' }), campoFicha(b, 'campo', rot, true)),
          h('p', { class: 'sk-cria-et-dica', text: `Uma opção por linha; o player toca numa. Pra preencher mais campos junto: ${ex.opcoes[0]} | NOME DO CAMPO = ${ex.extra}` }),
          (() => { const a = h('textarea', { class: 'sk-cria-area', rows: Math.min(10, Math.max(3, b.opcoes.length + 1)), spellcheck: 'false', 'aria-label': `Opções de ${rot}` }); a.value = b.opcoes.join('\n'); a.placeholder = ex.opcoes.join('\n'); a.addEventListener('change', () => { b.opcoes = T.listaTxt(a.value).slice(0, 60); T.mudou(); }); return a; })()];
      case 'livre':
        return [h('div', { class: 'sk-cria-linha' }, entrada(b, 'nome', { cls: 'nome', ph: `Pergunta (ex.: ${ex.livre})`, rot: 'Pergunta do texto livre' })),
          h('div', { class: 'sk-cria-linha' }, h('span', { text: 'Vai pro campo' }), campoFicha(b, 'campo', rot, true)),
          h('div', { class: 'sk-cria-linha' }, entrada(b, 'dica', { cls: 'nome', max: 200, ph: 'Dica que aparece dentro da caixa (opcional)', rot: 'Dica do texto livre' }))];
      case 'pontos': {
        const itens = h('div', { class: 'sk-cria-et-itens' }, b.itens.map((it, i) => h('div', { class: 'sk-cria-linha' },
          campoFicha(it, 'campo', `Item ${i + 1}`, false),
          entrada(it, 'nome', { cls: 'curto', max: 60, ph: 'nome (opcional)', rot: `Item ${i + 1}: nome` }),
          sel(it, 'custo', [[1, 'custa 1'], [2, 'custa 2'], [3, 'custa 3']], `Item ${i + 1}: custo por ponto`),
          minItem(it, i),
          btIc('lixeira', `Tirar o item ${i + 1}`, () => { b.itens.splice(i, 1); T.mudou(); ctx.repintar(); }))));
        const n = (k, r, min, max) => h('label', { class: 'sk-cria-et-num' }, h('span', { text: r }), entrada(b, k, { type: 'number', cls: 'num', rot: `${rot}: ${r}`, min, maxN: max }));
        return [h('div', { class: 'sk-cria-linha' }, entrada(b, 'nome', { cls: 'nome', ph: `Nome (ex.: ${ex.pontos})`, rot: 'Nome dos pontos' })),
          h('div', { class: 'sk-cria-linha' }, n('total', 'Pontos', 0, 999), n('min', 'Mínimo', 0, 99), n('max', 'Máximo', 0, 99),
            sel(b, 'modo', [['definir', 'O valor vai pro campo'], ['somar', 'Soma ao que o campo já tem']], `${rot}: como vai pra ficha`)),
          h('p', { class: 'sk-cria-et-dica', text: 'O player divide os pontos entre os campos abaixo (ex.: os atributos ou as perícias da ficha).' }),
          itens, bt('+ Campo', () => { b.itens.push({ campo: '', nome: '', custo: 1 }); T.mudou(); ctx.repintar(); })];
      }
      case 'valor':
        return [h('p', { class: 'sk-cria-et-dica', text: `Vai pra ficha sem o player escolher (ex.: "${ex.valor}" num campo de equipamento, ou um número somado no dinheiro).` }),
          h('div', { class: 'sk-cria-linha' }, campoFicha(b, 'campo', 'Valor', false),
            sel(b, 'modo', [['definir', 'troca por'], ['somar', 'soma / junta']], 'Como vai pra ficha'),
            entrada(b, 'valor', { cls: 'nome', max: 600, ph: 'valor', rot: 'Valor' }))];
      default:
        return [h('div', { class: 'sk-cria-linha' }, entrada(b, 'nome', { cls: 'nome', ph: `Nome (ex.: ${ex.pagina})`, rot: 'Nome da página' }),
          h('label', { class: 'sk-cria-et-num' }, h('span', { text: 'Página impressa' }), entrada(b, 'pag', { type: 'number', cls: 'num', rot: 'Página impressa do livro', min: 1, maxN: 9999 }))),
          h('p', { class: 'sk-cria-et-dica', text: 'Vira um botão "No livro de regras" que mostra a página do PDF carregado em Livros.' })];
    }
  }
  // roleta: tira a tabela de uma página do PDF que o mestre carregou em Livros (criacao-pdf.js acha as tabelas)
  function lerDoPdf(b, ctx) {
    const pag = h('input', { class: 'sk-cria-in mini num', type: 'number', min: 1, max: 9999, placeholder: 'pág.', 'aria-label': `${b.nome || 'Roleta'}: página impressa da tabela no livro` });
    const qual = h('select', { class: 'sk-cria-sel mini', hidden: true, 'aria-label': `${b.nome || 'Roleta'}: qual tabela da página` });
    const msg = h('small', { class: 'sk-cria-et-erro', role: 'status' });
    let achadas = [];
    const usar = (i) => {
      const a = achadas[i];
      b.linhas = a.linhas.slice(0, 100);
      if (a.dado) b.dado = a.dado;
      if (!b.nome || b.nome === 'Nova roleta') b.nome = a.nome.slice(0, 120);
      T.mudou(); ctx.repintar();
    };
    qual.addEventListener('change', () => { if (qual.value !== '') usar(+qual.value); });
    const ler = async () => {
      const livro = ctx.livro(), n = Math.round(+pag.value);
      if (!livro) { msg.textContent = 'Adicione o PDF do livro na página 6 · Livros. Ele fica só no seu aparelho.'; return; }
      if (!n) { msg.textContent = 'Diga a página impressa no livro.'; pag.focus(); return; }
      if (!window.__livroItensPag || typeof tabelasDaPagina !== 'function') { msg.textContent = 'O leitor de PDF não carregou.'; return; }
      msg.textContent = 'Lendo a página…';
      try {
        const cr = window.__criacaoRapida, p = cr ? await cr.paginaNoPdf(livro, n) : n;
        achadas = [];
        for (const t of tabelasDaPagina(await window.__livroItensPag(livro, p))) {
          const de = (k) => t.linhas.map((l) => ({ de: l.de, ate: l.ate, txt: k == null ? l.cols.filter(Boolean).join(' — ') : l.cols[k] || '' })).filter((l) => l.txt);
          if (t.colunas.length > 1) achadas.push({ nome: `${t.titulo || 'Tabela'} (todas as colunas)`, dado: t.dado, linhas: de(null) });
          t.colunas.forEach((c, k) => achadas.push({ nome: [t.titulo, c].filter(Boolean).join(' · ') || 'Tabela', dado: t.dado, linhas: de(k) }));
          // colunas com nome de campo da ficha (INT, REF…): cada linha preenche os campos dela
          const cs = t.colunas.map((c) => acharCampo(c));
          if (cs.filter(Boolean).length >= 2) {
            achadas.unshift({ nome: `${t.titulo || 'Tabela'} (cada coluna no seu campo)`, dado: t.dado, linhas: t.linhas.map((l) => ({ de: l.de, ate: l.ate,
              txt: [t.colunas.map((c, k) => `${c} ${l.cols[k] || ''}`.trim()).join(' · '), ...cs.map((c, k) => (c && l.cols[k] ? `${c} = ${l.cols[k]}` : '')).filter(Boolean)].join(' | ') })) });
          }
        }
        achadas = achadas.filter((a) => a.linhas.length);
        if (!achadas.length) { msg.textContent = 'Não achei tabela nessa página.'; qual.hidden = true; return; }
        msg.textContent = '';
        if (achadas.length === 1) { usar(0); return; }
        qual.replaceChildren(h('option', { value: '', text: `${achadas.length} achadas: qual?` }), ...achadas.map((a, i) => h('option', { value: String(i), text: `${a.nome} (${a.linhas.length} linhas)` })));
        qual.hidden = false; qual.focus();
      } catch { msg.textContent = 'Não deu pra ler essa página.'; }
    };
    return h('div', { class: 'sk-cria-linha' }, h('span', { text: 'Do PDF' }), pag, bt('Ler a tabela', ler), qual, msg);
  }
  // mínimo só desse item (vazio = o mínimo do bloco)
  function minItem(it, i) {
    const e = h('input', { class: 'sk-cria-in mini num', type: 'number', min: 0, max: 99, placeholder: 'mín.', title: 'Mínimo só deste (vazio = o do bloco)', 'aria-label': `Item ${i + 1}: mínimo só dele`, value: it.min == null ? null : String(it.min) });
    e.addEventListener('change', () => { it.min = e.value === '' ? null : Math.max(0, Math.round(+e.value) || 0); T.mudou(); });
    return e;
  }
  function novoBloco(tipo) {
    const id = uid();
    return T.bloco({ texto: { tipo, id }, roleta: { tipo, id, nome: 'Nova roleta', dado: 10 }, escolha: { tipo, id }, livre: { tipo, id }, pontos: { tipo, id, total: 10, min: 0, max: 6, itens: [{ campo: '', nome: '', custo: 1 }] },
      valor: { tipo, id }, pagina: { tipo, id, pag: 1 }, porOpcao: { tipo, id, nome: 'Tabela do livro', modo: 'itens', livro: { pag: 1 } } }[tipo]);
  }

  const abertas = new Set();
  // a etapa aparece só pra quem respondeu algo numa escolha de outra etapa (um bloco: de qualquer escolha, menos ele)
  const escolhasDe = (todas, e, menos) => todas.filter((x) => x !== e).flatMap((x) => x.blocos.filter((b) => b.tipo === 'escolha' && b.opcoes.length && b !== menos)
    .map((b) => ({ chave: `${x.id}:${b.id}`, nome: `${x.nome || 'Etapa'}: ${b.nome || 'escolha'}`, opcoes: [...new Set(b.opcoes.map((o) => o.split('|')[0].trim()).filter(Boolean))] })));
  // condições do bloco: aparece só quando valem (ex.: "Por que saiu do grupo" só pra quem já esteve num grupo)
  function condicaoBloco(b, todas, ctx) {
    const escolhas = escolhasDe(todas, null, b);
    if (!escolhas.length) return null;
    if (!b.conds || !b.conds.length) return h('div', { class: 'sk-cria-linha' }, bt('+ Só se…', () => { b.conds = [{ bloco: escolhas[0].chave, valores: [] }]; T.mudou(); ctx.repintar(); }));
    return h('div', { class: 'sk-cria-bl-cond' }, h('p', { class: 'sk-cria-et-rot', text: 'Quando este bloco aparece' }), condicao(b, todas, ctx, escolhas));
  }
  // condições: a etapa só aparece quando todas valem (ex.: jeito = Edgerunners E Papel = Solo)
  function condicao(e, todas, ctx, deBloco) {
    const escolhas = deBloco || escolhasDe(todas, e);
    if (!escolhas.length) return h('p', { class: 'sk-cria-et-dica', text: 'Aparece sempre. Pra aparecer só pra quem escolheu algo (uma classe, uma origem…), crie numa outra etapa um bloco de escolha.' });
    const linha = (c, n) => {
      const atual = escolhas.find((x) => x.chave === c.bloco);
      const s = h('select', { class: 'sk-cria-sel mini', 'aria-label': `Condição ${n + 1}: qual escolha` },
        !atual ? h('option', { value: '', text: 'Escolha apagada' }) : null,
        escolhas.map((x) => h('option', { value: x.chave, selected: (atual && atual.chave === x.chave) || null, text: `Só se: ${x.nome}` })));
      s.addEventListener('change', () => { c.bloco = s.value; c.valores = []; T.mudou(); ctx.repintar(); });
      return h('div', { class: 'sk-cria-et-cond' },
        h('div', { class: 'sk-cria-linha' }, n ? h('span', { text: 'e' }) : null, s, btIc('lixeira', `Tirar a condição ${n + 1}`, () => { e.conds.splice(n, 1); T.mudou(); ctx.repintar(); })),
        atual ? h('div', { class: 'sk-cria-et-chips', role: 'group', 'aria-label': `Condição ${n + 1}: pra quais respostas` }, atual.opcoes.map((o) => {
          const on = c.valores.includes(o);
          return h('button', { type: 'button', class: 'sk-cria-chip' + (on ? ' on' : ''), 'aria-pressed': on ? 'true' : 'false',
            onclick: () => { c.valores = on ? c.valores.filter((v) => v !== o) : [...c.valores, o]; T.mudou(); ctx.repintar(); } }, o);
        })) : null,
        atual && !c.valores.length ? h('p', { class: 'sk-cria-et-dica', text: 'Marque pra quais respostas ela aparece (nenhuma marcada = não conta).' }) : null);
    };
    return [e.conds.length ? null : h('p', { class: 'sk-cria-et-dica', text: 'Aparece sempre.' }),
      e.conds.map(linha),
      e.conds.length < 4 ? h('div', { class: 'sk-cria-linha' }, bt(e.conds.length ? '+ E outra condição' : '+ Só se…', () => { e.conds.push({ bloco: escolhas[0].chave, valores: [] }); T.mudou(); ctx.repintar(); })) : null];
  }
  function cartaoEtapa(e, i, todas, ctx) {
    const aberta = abertas.has(e.id);
    const det = h('details', { class: 'sk-cria-et', open: aberta || null });
    det.addEventListener('toggle', () => { if (det.open) abertas.add(e.id); else abertas.delete(e.id); });
    const resumo = h('summary', null, h('b', { text: `${i + 1}. ${e.nome || 'Etapa sem nome'}` }), h('small', { text: `${e.blocos.length} bloco(s)${e.conds.some((c) => c.valores.length) ? ' · só se ' + e.conds.filter((c) => c.valores.length).map((c) => c.valores.join('/')).join(' e ') : ''}` }));
    const topo = h('div', { class: 'sk-cria-linha' },
      entrada(e, 'nome', { cls: 'nome', max: 60, ph: `Nome da etapa (ex.: ${ex.etapa})`, rot: 'Nome da etapa' }, () => { resumo.firstChild.textContent = `${i + 1}. ${e.nome || 'Etapa sem nome'}`; }),
      btIc('seta-baixo', 'Subir a etapa', () => mover(todas, i, -1, ctx), i === 0, 'cima'),
      btIc('seta-baixo', 'Descer a etapa', () => mover(todas, i, 1, ctx), i === todas.length - 1),
      btIc('lixeira', 'Apagar a etapa', async () => {
        if (e.blocos.length && !(await confirmar(`Apagar a etapa "${e.nome || 'sem nome'}" e os blocos dela?`, 'Apagar'))) return;
        todas.splice(i, 1); T.mudou(); ctx.repintar();
      }));
    const blocos = e.blocos.map((b, j) => h('section', { class: 'sk-cria-bl' },
      h('div', { class: 'sk-cria-bl-topo' }, h('i', { class: 'sk-cria-tag', text: NOME_BLOCO[b.tipo] }),
        btIc('seta-baixo', `Subir o bloco ${j + 1}`, () => mover(e.blocos, j, -1, ctx), j === 0, 'cima'),
        btIc('seta-baixo', `Descer o bloco ${j + 1}`, () => mover(e.blocos, j, 1, ctx), j === e.blocos.length - 1),
        btIc('lixeira', `Apagar o bloco ${j + 1}`, () => { e.blocos.splice(j, 1); T.mudou(); ctx.repintar(); })),
      corpoBloco(b, ctx, todas), condicaoBloco(b, todas, ctx)));
    const add = h('select', { class: 'sk-cria-sel mini', 'aria-label': 'Adicionar bloco' }, h('option', { value: '', text: '+ Bloco…' }), T.BLOCOS.map(([t, n]) => h('option', { value: t, text: n })));
    add.addEventListener('change', () => { if (!add.value) return; abertas.add(e.id); e.blocos.push(novoBloco(add.value)); T.mudou(); ctx.repintar(); });
    det.append(resumo, h('div', { class: 'sk-cria-et-corpo' },
      topo,
      h('p', { class: 'sk-cria-et-rot', text: 'Quando aparece' }), condicao(e, todas, ctx),
      h('p', { class: 'sk-cria-et-rot', text: 'Explicação (aparece no topo da etapa)' }), entrada(e, 'texto', { area: true, rows: 2, max: 2000, rot: 'Explicação da etapa' }),
      blocos, h('div', { class: 'sk-cria-linha' }, add)));
    return det;
  }

  // ctx: { repintar(), avisar(texto) }
  // aba Livro: qualquer página do PDF carregado em Livros, pra consultar enquanto monta
  let aba = 'etapas', ultimaPag = 0;
  function abaLivro(ctx) {
    const box = h('div', { class: 'sk-cria-livro', 'aria-live': 'polite' });
    const pag = h('input', { class: 'sk-cria-in mini num', type: 'number', min: 1, max: 9999, placeholder: 'pág.', 'aria-label': 'Página impressa no livro', value: ultimaPag || null });
    const ver = () => { const n = Math.round(+pag.value); if (!n) { pag.focus(); return; } ultimaPag = n; ctx.verLivro(box, n); };
    pag.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') ver(); });
    if (ultimaPag) setTimeout(() => ctx.verLivro(box, ultimaPag));
    return [h('p', { class: 'sk-cria-txt', text: 'Veja qualquer página do livro enquanto monta as etapas. O PDF vem da página 6 · Livros e fica só no seu aparelho.' }),
      h('div', { class: 'sk-cria-linha' }, h('span', { text: 'Página' }), pag, bt('Ver', ver, 'pri')), box];
  }
  function editor(ctx) {
    const abas = h('div', { class: 'sk-cria-ed-abas', role: 'tablist', 'aria-label': 'Configurar' }, [['etapas', 'Etapas'], ['livro', 'Livro']].map(([k, n]) =>
      h('button', { type: 'button', role: 'tab', class: 'sk-cria-bt mini sk-cria-tabs' + (aba === k ? ' on' : ''), 'aria-selected': aba === k ? 'true' : 'false', onclick: () => { aba = k; ctx.repintar(); } }, h('span', { text: n }))));
    const topo = h('h3', { tabindex: '-1', text: 'Montar a criação' });
    if (aba === 'livro') return [topo, abas, abaLivro(ctx)];
    const c = T.local(), msg = h('p', { class: 'sk-cria-ed-msg', role: 'status' });
    const avisar = (t) => { msg.textContent = t; };
    const nova = bt('+ Etapa', () => {
      const e = { id: uid(), nome: 'Nova etapa', texto: '', conds: [], blocos: [] };
      c.etapas.push(e); abertas.add(e.id); T.mudou(); ctx.repintar();
    }, 'pri');
    // arquivo .json: levar pra outro aparelho ou guardar uma cópia
    const arq = h('input', { type: 'file', accept: '.json,application/json', hidden: true });
    arq.addEventListener('change', async () => {
      const f = arq.files[0]; arq.value = '';
      if (!f) return;
      let novo;
      try { novo = T.deArquivo(JSON.parse(await f.text())); } catch { novo = null; }
      if (!novo) { avisar('Esse arquivo não é de uma criação, ou está sem nenhuma etapa. Nada mudou.'); return; }
      if (c.etapas.length && !(await confirmar('Trocar a criação deste aparelho pela do arquivo?', 'Trocar'))) return;
      T.trocar(novo); ctx.repintar(); ctx.avisar('Criação carregada do arquivo.');
    });
    const salvar = bt('Salvar arquivo', () => {
      const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(T.local(), null, 1)], { type: 'application/json' })), download: `criacao-${SISTEMA.id}.json` });
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    });
    return [
      topo, abas,
      h('p', { class: 'sk-cria-txt', text: 'Nada vem pronto. Cada etapa vira um passo pro player, na ordem desta lista; no fim, o passo Pronto confere e preenche a ficha. Cada etapa junta blocos: roleta, escolha, texto livre, pontos pra dividir, valor fixo, página do livro e texto. Cada bloco escreve num campo da ficha.' }),
      h('p', { class: 'sk-cria-txt', text: 'Fica salva neste aparelho. Dá pra levar num arquivo ou mandar pra mesa.' }),
      h('p', { class: 'sk-cria-et-dica sk-cria-tema' }, `Exemplos das dicas: tema ${ex.tema}. `, h('button', { type: 'button', class: 'sk-cria-link', onclick: () => { sortearTema(); ctx.repintar(); } }, 'Sortear outro tema')),
      h('div', { class: 'sk-cria-linha' }, salvar, bt('Abrir arquivo', () => arq.click()), arq,
        T.faltando() ? bt('Trazer a criação pronta', () => { if (T.repor()) { ctx.repintar(); ctx.avisar('As etapas prontas voltaram. As suas continuam na lista.'); } else avisar('Não coube: passa do limite de etapas. Apague alguma antes.'); }) : null),
      msg, T.caixaMesa(ctx, avisar),
      c.etapas.length ? null : h('div', { class: 'sk-cria-fonte falta' }, h('p', { text: 'Nenhuma etapa ainda. Toque em + Etapa.' })),
      c.etapas.map((e, i) => cartaoEtapa(e, i, c.etapas, ctx)),
      h('div', { class: 'sk-cria-linha' }, nova)];
  }

  // abrir(id): a etapa já vem aberta no Configurar (o + dos passos, no guia)
  window.__criacaoEtapas = { editor, rotulo, acharCampo, campos, sortearTema, tema: () => ex.tema, abrir: (id) => { abertas.add(id); aba = 'etapas'; } };
})();
/* ================= Criação rápida: o guia que o player segue pra preencher a ficha =================
   Nada vem pronto: o mestre monta a criação no Configurar (criacao-etapas.js). Cada etapa dele vira um passo
   do guia, na ordem, e no fim o passo Pronto confere e preenche a ficha. Os blocos de uma etapa: texto, roleta
   (tabela com dado), escolha, texto livre, pontos pra dividir, valor fixo e página do livro (mostra a página do
   PDF carregado em Livros). Cada um escreve num campo da ficha.
   Vale pra qualquer RPG do Sketcher. O que for regra de um sistema (contas que a ficha não faz sozinha) vem de
   SISTEMA.criacao.depois, registrado com registrarCriacao() (ex.: sistemas/cpr/criacao-regras.js).
   Os dados (aparelho, arquivo, mesa) e a roleta moram em dados.js; a leitura de tabelas do PDF em pdf.js.
   Sortear (o ícone de sorteio na roleta, na escolha, nos pontos e o "Sortear tudo" da etapa) decide o resultado e
   põe no guia na hora (sem animação).
   Roleta: as linhas pra marcar (ou "Outra coisa", pra escrever a sua). Sem linhas, se o bloco diz onde está a tabela
   no livro (livro: { pag, tab, col }; numa criação de antes ou da mesa, vale a do modelo do sistema com o mesmo id),
   a tabela é lida do PDF que a pessoa pôs na página Livros, na hora, e fica só na memória (nada do livro fica no site);
   sem o PDF, vira um campo pra escrever. Tabela de atributos (livro.campos): cada linha preenche os campos, e
   "Outros números" (ou sem o livro) são os valores à mão. */
(function criacaoRapida() {
  const D = window.__criacaoDados;
  if (!$('#btn-criar') || !D) return; // o botão "Criar personagem" fica no grupo Ficha do menu

  // ---------- estado (fechar e abrir, ou recarregar a página, continua de onde parou) ----------
  // as respostas ficam no sessionStorage da aba: o celular recarrega a página sozinho quando a pessoa troca de app
  const ANDAMENTO = `sk-cria-andamento-${SISTEMA.id}`, GUARDA = ['passo', 'lp', 'lpN', 'lpR', 'ex', 'desgaste'];
  let est, hudMoldura = null;
  // desgaste: a cada passo passado a infraestrutura fica mais avariada (passagem.js e a cicatriz na moldura, hud.js)
  function zerar() { est = { passo: 0, lp: {}, lpN: {}, lpR: {}, ex: {}, editando: false, desgaste: 0 }; if (hudMoldura) hudMoldura.desgaste(0); }
  zerar();
  try {
    const g = JSON.parse(sessionStorage.getItem(ANDAMENTO) || 'null');
    if (g && typeof g === 'object') for (const k of GUARDA) if (typeof g[k] === typeof est[k] && g[k] !== null) est[k] = g[k];
  } catch { /* nada guardado: começa do zero */ }
  // mestre: cada criação começa em branco e sai numa ficha nova (comunidade/marca-canto.js); a que está aberta não entra na conta
  const fichaNova = () => !!(window.__cmCriacao && window.__cmCriacao.fichaNova());
  const fichaBase = () => (fichaNova() ? Object.fromEntries(fields.map((f) => [f.dataset.f, f.type === 'checkbox' ? false : ''])) : collect());
  const respondeu = () => [est.lp, est.lpN, est.ex].some((o) => Object.values(o).some((v) => v != null && v !== '' && v !== false));
  const comecou = () => est.passo > 0 || respondeu();
  let retomar = comecou(); // a página recarregou no meio: a primeira abertura continua de onde parou
  function lembrar() {
    try {
      if (comecou()) sessionStorage.setItem(ANDAMENTO, JSON.stringify(Object.fromEntries(GUARDA.map((k) => [k, est[k]]))));
      else sessionStorage.removeItem(ANDAMENTO);
    } catch { /* sem espaço: fica só na memória */ }
  }
  const cfg = () => D.atual();
  const chaveBl = (e, b) => `${e.id}:${b.id}`;
  const semMais = (c) => String(c || '').replace(/\+$/, '');
  const acharCampo = (k) => (window.__criacaoEtapas ? window.__criacaoEtapas.acharCampo(k) : String(k || '').trim().toUpperCase());
  const rotuloCampo = (k) => (window.__criacaoEtapas ? window.__criacaoEtapas.rotulo(semMais(k)) : semMais(k));
  // opção de escolha: "Elfo | NOTAS = Visão no escuro | NIVEL = 2 | SOBRE = texto" (o texto e, depois das barras,
  // outros campos; SOBRE não vai pra ficha: é o que aparece embaixo da opção quando ela é marcada)
  function opcao(s) {
    const [txt, ...resto] = String(s).split('|').map((x) => x.trim());
    const pares = resto.map((r) => { const m = /^(.+?)\s*=\s*([\s\S]*)$/.exec(r); return m ? [m[1].trim(), m[2].trim()] : null; }).filter(Boolean);
    const sobre = pares.filter(([c]) => /^sobre$/i.test(c)).map(([, v]) => v).join('\n');
    return { txt, sobre, extras: pares.filter(([c]) => !/^sobre$/i.test(c)) };
  }
  const montarOpcao = (txt, extras, sobre) => [String(txt).replace(/\|/g, '/').trim(), ...extras.map(([c, v]) => `${c} = ${v}`),
    ...(String(sobre || '').trim() ? [`SOBRE = ${String(sobre).replace(/\|/g, '/').trim()}`] : [])].join(' | ');
  // uma etapa (ou um bloco) só aparece quando todas as condições dela valem: a resposta da escolha é um dos valores
  // (condição sem valores, ou de uma escolha que foi apagada, não conta). Bloco escondido não vai pra ficha.
  // a resposta de uma escolha escondida (a etapa dela não vale, ou o bloco não aparece) não conta
  function condVale() {
    const lugar = new Map(cfg().etapas.flatMap((e) => e.blocos.filter((b) => b.tipo === 'escolha').map((b) => [chaveBl(e, b), [e, b]])));
    const memo = new Map(), dentro = new Set();
    const aparece = (chave) => {
      if (memo.has(chave)) return memo.get(chave);
      if (dentro.has(chave)) return true; // condições em roda: não esconde
      dentro.add(chave);
      const [e, b] = lugar.get(chave), r = e.conds.every(vale) && (!b.conds || b.conds.every(vale));
      dentro.delete(chave); memo.set(chave, r);
      return r;
    };
    const vale = (c) => !c.valores.length || !lugar.has(c.bloco) || (aparece(c.bloco) && c.valores.includes(String(est.ex[c.bloco] || '')));
    return vale;
  }
  function etapasValendo() {
    const vale = condVale();
    return cfg().etapas.filter((e) => e.conds.every(vale));
  }
  function blocosValendo(e) {
    const vale = condVale();
    const bs = e.blocos.filter((b) => !b.conds || b.conds.every(vale));
    // o que "segue" uma roleta vem depois dela (as criações antigas tinham a língua antes da região cultural)
    for (let i = 0; i < bs.length; i++) {
      const ref = bs[i].tipo === 'livre' ? refDe(e, bs[i]) : null;
      const j = ref && ref.segue ? bs.findIndex((x) => x.id === ref.segue && x.tipo === 'roleta') : -1;
      if (j > i) { bs.splice(i, 0, bs.splice(j, 1)[0]); i++; }
    }
    return bs;
  }
  function passos() {
    const ex = etapasValendo();
    return ex.length ? [...ex.map((e) => ({ id: e.id, nome: e.nome || 'Etapa', fn: () => passoEtapa(e) })), { id: 'pronto', nome: 'Pronto', fn: passoPronto }] : [];
  }
  const numDo = (id) => passos().findIndex((p) => p.id === id) + 1;

  // ---------- montar a tela ----------
  let raiz = null, corpo = null, vidro = null, passosNav = null, btVoltar = null, btSeguir = null, livroBox = null, volta = null, avisoTopo = null;
  function h(tag, props, ...kids) { return D.h(tag, props, ...kids); }
  function montar() {
    raiz = h('div', { class: 'sk-cria', id: 'sk-cria', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'sk-cria-tit', hidden: true });
    passosNav = h('ol', { class: 'sk-cria-passos' });
    corpo = h('div', { class: 'sk-cria-corpo' });
    // a tela de HUD: a moldura (hud.js) e a luz do mouse ficam nela; o corpo dentro é o que rola
    vidro = h('div', { class: 'sk-cria-vidro' }, corpo);
    if (window.__criacaoHud) hudMoldura = window.__criacaoHud.moldura(vidro, true);
    btVoltar = h('button', { type: 'button', class: 'sk-cria-bt', onclick: () => { if (est.editando) { est.editando = false; pintar(); focarTitulo(); } else ir(est.passo - 1); } });
    btSeguir = h('button', { type: 'button', class: 'sk-cria-bt pri', onclick: () => (est.passo === passos().length - 1 ? aplicar() : ir(est.passo + 1)) });
    avisoTopo = h('p', { class: 'sk-cria-aviso', role: 'status', hidden: true });
    raiz.append(h('div', { class: 'sk-cria-folha' },
      h('div', { class: 'sk-cria-topo' },
        h('h2', { id: 'sk-cria-tit', text: 'Criar personagem' }),
        h('div', { class: 'sk-cria-topo-bts' },
          h('button', { type: 'button', class: 'sk-cria-x', 'aria-label': 'Fechar a criação rápida', title: 'Fechar', onclick: () => { fechar(); if (fichaNova()) { zerar(); lembrar(); } } }, icone('fechar')))),
      passosNav, avisoTopo, vidro,
      h('div', { class: 'sk-cria-rodape' }, btVoltar, btSeguir)));
    // a luz acompanha o mouse: no fundo e, mais forte, dentro da tela (acendendo a grade); no toque fica parada em cima
    let luzQuadro = 0, luzX = 0, luzY = 0;
    raiz.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      luzX = e.clientX; luzY = e.clientY;
      if (luzQuadro) return;
      luzQuadro = requestAnimationFrame(() => {
        luzQuadro = 0;
        const r = vidro.getBoundingClientRect();
        raiz.style.setProperty('--fx', `${Math.round(luzX)}px`);
        raiz.style.setProperty('--fy', `${Math.round(luzY)}px`);
        vidro.style.setProperty('--mx', `${Math.round(luzX - r.left)}px`);
        vidro.style.setProperty('--my', `${Math.round(luzY - r.top)}px`);
      });
    });
    vidro.addEventListener('animationend', () => vidro.classList.remove('liga'));
    document.body.append(raiz);
    volta = h('button', { type: 'button', class: 'sk-cria-volta', hidden: true, onclick: () => abrir() }, icone('anterior'), h('span', { text: 'Voltar pra criação' }));
    document.body.append(volta);
    // Esc (e o voltar do celular) fecha sem querer com facilidade: no meio da criação, deixa o "Voltar pra criação"
    aoEsc(45, () => { if (!raiz || raiz.hidden) return false; fechar(comecou()); return true; });
    raiz.addEventListener('input', lembrar);
    // a mesa mandou (ou trocou) a criação: repinta
    window.addEventListener('sk-criacao-mesa', () => { if (raiz && !raiz.hidden) pintar(); });
  }
  let avisoT = 0;
  function avisar(t) { if (!avisoTopo) return; avisoTopo.textContent = t; avisoTopo.hidden = false; clearTimeout(avisoT); avisoT = setTimeout(() => { avisoTopo.hidden = true; }, 9000); }
  const focarTitulo = () => { const t = corpo.querySelector('h3'); if (t) t.focus(); };

  function abrir() {
    if (!raiz) montar();
    openMenu(false);
    retomar = false;
    volta.hidden = true;
    raiz.hidden = false;
    document.body.classList.add('sk-criando');
    pintar();
    varrer();
    requestAnimationFrame(focarTitulo); // no título, e não no primeiro botão, que já abria aceso como se tivesse sido escolhido
  }
  function fechar(manter = false) {
    if (!raiz) return;
    raiz.hidden = true;
    document.body.classList.remove('sk-criando');
    if (manter) volta.hidden = false;
  }
  // trocar de passo atravessa o túnel (passagem.js); tocar de novo enquanto passa pula direto
  function ir(n) {
    const P = window.__criacaoPassagem, pulou = !!(P && P.ativa());
    if (pulou) P.pular();
    const de = est.passo, novo = Math.max(0, Math.min(passos().length - 1, n));
    const anima = !!(P && raiz && !raiz.hidden && !est.editando && novo !== de && !pulou);
    const velho = anima ? [...corpo.childNodes].map((c) => c.cloneNode(true)) : null, rolou = corpo.scrollTop;
    est.editando = false; est.passo = novo; pintar(); corpo.scrollTop = 0;
    if (anima) {
      if (novo > de) est.desgaste = Math.min(8, est.desgaste + 1);
      if (hudMoldura) hudMoldura.desgaste(est.desgaste);
      P.tocar({ raiz, vidro, corpo, velho, rolou, de: de + 1, para: novo + 1, total: passos().length, desgaste: est.desgaste });
    } else varrer();
    focarTitulo();
  }
  // trocou de passo (ou abriu): a moldura pisca como tela ligando
  function varrer() { vidro.classList.remove('liga'); void vidro.offsetWidth; vidro.classList.add('liga'); }

  // os passos devolvem listas com buracos (null quando uma parte não aparece)
  const limpos = (l) => l.flat(Infinity).filter((x) => x != null && x !== false);
  function pintar() {
    pintarTela();
    lembrar();
    if (D.naoCoube()) avisar('A mudança não coube neste aparelho e some quando a página recarregar. Libere espaço (fotos das Anotações e do quadro ocupam mais)' + (maisAVista() ? ' ou toque no + dos passos → Salvar arquivo.' : '.'));
  }
  function pintarTela() {
    livroBox = null;
    const pode = D.podeEditar() && !!window.__criacaoEtapas;
    if (est.editando && !pode) est.editando = false;
    btVoltar.hidden = false;
    if (est.editando) {
      passosNav.hidden = true;
      corpo.replaceChildren(...limpos(window.__criacaoEtapas.editor({ repintar: pintarMantendo, livro: livroEscolhido, verLivro: visor, avisar })));
      btVoltar.replaceChildren(icone('anterior'), h('span', { text: 'Voltar pra criação' }));
      btVoltar.disabled = false; btSeguir.hidden = true;
      return;
    }
    const ps = passos();
    if (!ps.length) {
      passosNav.hidden = true; btVoltar.hidden = true; btSeguir.hidden = true;
      corpo.replaceChildren(...limpos(criacaoVazia(pode)));
      return;
    }
    passosNav.hidden = false; btSeguir.hidden = false;
    btVoltar.replaceChildren(icone('anterior'), h('span', { text: 'Voltar' }));
    est.passo = Math.max(0, Math.min(est.passo, ps.length - 1));
    passosNav.style.setProperty('--n', ps.length);
    passosNav.style.setProperty('--prog', ((est.passo + 1) / ps.length).toFixed(4));
    // pro mestre, um + no fim dos passos: etapa nova dele, que já abre no Configurar pra montar
    const mais = mestreAqui();
    passosNav.classList.toggle('com-mais', mais);
    passosNav.classList.toggle('muitos', ps.length > 5); // no celular, os nomes só cabem com poucos passos
    passosNav.replaceChildren(...limpos([ps.map((p, i) => h('li', { class: i === est.passo ? 'on' : i < est.passo ? 'feito' : null },
      h('button', { type: 'button', 'aria-current': i === est.passo ? 'step' : null, title: p.nome, onclick: () => ir(i) }, h('b', { text: String(i + 1) }), h('span', { text: p.nome })))),
      mais ? h('li', { class: 'sk-cria-passo-mais' }, h('button', { type: 'button', title: 'Montar uma etapa sua (só o mestre vê)', 'aria-label': 'Pôr uma etapa nova', onclick: etapaNova }, h('b', { text: '+' }))) : null]));
    // só etapas em branco no aparelho: em vez da tela vazia, o caminho pra criação pronta
    const soBranco = pode && D.vazia() && D.faltando() && D.origem().startsWith('local');
    corpo.replaceChildren(...limpos([ps[est.passo].fn(), soBranco ? [h('p', { class: 'sk-cria-txt', text: 'Esta criação só tem etapas em branco.' }), h('div', { class: 'sk-cria-linha' }, botaoPronta())] : null]));
    btVoltar.disabled = est.passo === 0;
    const fim = est.passo === ps.length - 1;
    btSeguir.replaceChildren(h('span', { text: fim ? 'Preencher a ficha' : 'Próximo' }), icone(fim ? 'concluido' : 'proximo'));
  }
  // o + dos passos só aparece na tela estreita (criacao.css): os avisos só mandam tocar nele quando dá pra ver
  const maisAVista = () => { const b = passosNav.querySelector('.sk-cria-passo-mais'); return !!b && b.getClientRects().length > 0; };
  // etapa nova do mestre: entra na criação deste aparelho (antes do Pronto) e abre no Configurar, já aberta pra pôr os
  // blocos; numa sessão, vai pra mesa quando ele mandar (Mandar pra mesa, ali no Configurar)
  function etapaNova() {
    const c = D.local(), e = { id: `e${Date.now().toString(36)}`, nome: 'Nova etapa', texto: '', conds: [], blocos: [] };
    c.etapas.push(e); D.mudou();
    window.__criacaoEtapas.abrir(e.id);
    est.editando = true; window.__criacaoEtapas.sortearTema();
    pintar(); varrer();
    // vai direto pro nome da etapa nova, pra já dar o nome
    const det = [...corpo.querySelectorAll('details.sk-cria-et[open]')].pop(), nome = det && det.querySelector('[aria-label="Nome da etapa"]');
    if (nome) { nome.focus({ preventScroll: true }); nome.select(); det.scrollIntoView({ block: 'center' }); } else focarTitulo();
  }
  // traz a criação pronta do sistema de volta; as etapas da pessoa ficam
  const botaoPronta = () => h('button', { type: 'button', class: 'sk-cria-bt pri', onclick: () => { if (D.repor()) { est.passo = 0; pintar(); focarTitulo(); } } }, h('span', { text: 'Trazer a criação pronta' }));
  function pintarMantendo() { const y = corpo.scrollTop; pintar(); corpo.scrollTop = y; }
  const titulo = (t, txt) => [h('h3', { tabindex: '-1', text: t }), txt ? h('p', { class: 'sk-cria-txt', text: txt }) : null];
  function criacaoVazia(pode) {
    const daMesa = D.origem() === 'mesa';
    return [...titulo('Criação vazia', daMesa ? 'O mestre da mesa ainda não montou a criação de personagem.'
      : (D.faltando() ? 'Esta criação está sem nenhuma etapa. Traga a criação pronta de volta ou monte a sua.' : 'Nada vem pronto: quem monta a criação é o mestre.') + ' Cada etapa criada no Configurar vira um passo pro player, com roleta, escolha, texto livre, pontos pra dividir, valor fixo e página do livro. No fim, o passo Pronto preenche a ficha.'),
    pode ? h('div', { class: 'sk-cria-linha' }, D.faltando() ? botaoPronta() : null, h('button', { type: 'button', class: D.faltando() ? 'sk-cria-bt' : 'sk-cria-bt pri', onclick: () => { est.editando = true; window.__criacaoEtapas.sortearTema(); pintar(); focarTitulo(); } }, h('span', { text: 'Montar no Configurar' }))) : null];
  }
  // referências ao livro: cada botão mostra a página aqui mesmo (do PDF carregado em Livros)
  function noLivro(refs) {
    livroBox = h('div', { class: 'sk-cria-livro', 'aria-live': 'polite' });
    return h('div', { class: 'sk-cria-refs' },
      h('p', { class: 'sk-cria-refs-tit', text: 'No livro de regras' }),
      h('div', { class: 'sk-cria-refs-bts' }, refs.map(([nome, pag]) => h('button', { type: 'button', class: 'sk-cria-ref', onclick: (e) => verPagina(pag, e.currentTarget) }, h('span', { text: nome }), h('b', { text: 'pág. ' + pag })))),
      livroBox);
  }

  // ---------- sortear: decide e põe no guia na hora ----------
  function botaoSorte(rot, txt, fn, mini = true) {
    return h('button', { type: 'button', class: `sk-cria-bt sk-sorte-bt${mini ? ' mini' : ''}`, 'aria-label': rot, title: 'Sortear', onclick: fn },
      icone('sortear'), h('span', { text: txt }));
  }
  // cada coisa sorteável: { sortear() → s, aplicar(s) } (o botão clicado continua com o foco)
  function sortear(lista) {
    if (!lista.length) return;
    const ativo = document.activeElement, rot = ativo && ativo.getAttribute && ativo.getAttribute('aria-label');
    lista.forEach((f) => f.aplicar(f.sortear()));
    if (raiz && !raiz.hidden && !est.editando) {
      pintarMantendo();
      const alvo = rot && corpo.querySelector(`.sk-sorte-bt[aria-label="${CSS.escape(rot)}"]`);
      if (alvo) alvo.focus({ preventScroll: true });
    }
  }

  // ---------- as tabelas do livro (do PDF da pessoa, lidas na hora e guardadas só na memória) ----------
  const lidas = {}; // `${livro}:${página impressa}` → tabelas da página · 'lendo' · null (não deu)
  // o bloco igual no modelo do sistema (mesma etapa, mesmo id e tipo): as criações guardadas e as da mesa de antes de
  // uma mudança no modelo pegam dele o que não têm (a página do livro, o "Sobre" das opções, as linhas de uma roleta)
  function blocoDoModelo(e, b) {
    const m = SISTEMA.criacao && SISTEMA.criacao.modelo, me = m && (m.etapas || []).find((x) => x.id === e.id);
    return (me && (me.blocos || []).find((x) => x.id === b.id && x.tipo === b.tipo)) || null;
  }
  function refDe(e, b) {
    if (b.livro) return b.livro;
    const mb = blocoDoModelo(e, b);
    return (mb && mb.livro) || null;
  }
  // opção sem "Sobre": o da mesma opção no modelo (pelo nome)
  function comSobre(e, b, op) {
    if (op.sobre) return op;
    const mb = blocoDoModelo(e, b), o = mb && (mb.opcoes || []).map(opcao).find((x) => x.txt === op.txt);
    return o && o.sobre ? { ...op, sobre: o.sobre } : op;
  }
  // a tabela (objeto) · 'lendo' · 'falta' (ainda não leu) · null (sem livro ou não achou)
  function tabelaDe(ref) {
    const L = ref && livroEscolhido();
    if (!L) return null;
    const t = lidas[`${L}:${ref.pag}`];
    if (t === undefined) return 'falta';
    return Array.isArray(t) ? t[ref.tab] || null : t;
  }
  function linhasDoLivro(ref) {
    const t = ref && tabelaDe(ref);
    if (!t || typeof t !== 'object') return [];
    return t.linhas.map((l) => {
      let txt;
      if (ref.campos) {
        const ps = ref.campos.map((c, k) => [c, String(l.cols[k] || '').trim()]).filter(([c, v]) => c && v);
        txt = [ps.map(([c, v]) => `${curtoCampo(c)} ${v}`).join(' · '), ...ps.map(([c, v]) => `${c} = ${v}`)].join(' | ');
      } else txt = ref.col < 0 ? l.cols.filter(Boolean).join(' — ') : String(l.cols[ref.col] || '');
      return { de: l.de, ate: l.ate, txt: txt.trim() };
    }).filter((l) => l.txt);
  }
  const curtoCampo = (c) => rotuloCampo(c).replace(/\s*\(.*\)$/, ''); // "CAR (COOL)" → "CAR"
  // as linhas da roleta: as dela, as do modelo (quando ele traz) ou as lidas do PDF
  const linhasDe = (e, b) => {
    if (b.linhas.length) return b.linhas;
    const mb = blocoDoModelo(e, b);
    return mb && mb.linhas && mb.linhas.length ? mb.linhas : linhasDoLivro(refDe(e, b));
  };
  async function lerDoLivro(refs) {
    const L = livroEscolhido();
    if (!L || !window.__livroItensPag || typeof tabelasDaPagina !== 'function') return;
    const pags = [...new Set(refs.map((r) => r.pag))].filter((p) => lidas[`${L}:${p}`] === undefined);
    if (!pags.length) return;
    pags.forEach((p) => { lidas[`${L}:${p}`] = 'lendo'; });
    await Promise.all(pags.map(async (p) => {
      try { lidas[`${L}:${p}`] = tabelasDaPagina(await window.__livroItensPag(L, await paginaNoPdf(L, p))); } catch { lidas[`${L}:${p}`] = null; }
    }));
    if (raiz && !raiz.hidden && !est.editando) pintarMantendo();
  }

  // ---------- peças dos blocos ----------
  // os valores à mão de uma tabela de atributos (um número por campo)
  function numeros(chave, campos, rotulo) {
    const v = (est.ex[`${chave}#n`] = est.ex[`${chave}#n`] || {});
    return h('div', { class: 'sk-cria-nums', role: 'group', 'aria-label': rotulo }, campos.map((c) => {
      const i = h('input', { class: 'sk-cria-in mini num', type: 'number', min: 0, max: 20, inputmode: 'numeric', value: v[c] == null ? '' : String(v[c]), 'aria-label': `${rotulo}: ${curtoCampo(c)}` });
      i.addEventListener('input', () => { v[c] = i.value; });
      return h('label', { class: 'sk-cria-num' }, h('span', { text: curtoCampo(c) }), i);
    }));
  }
  // roleta: nome, Girar, as linhas pra marcar e "Outra coisa" (o texto da pessoa); sem linhas, um campo pra escrever
  function cartaoRoleta(e, t, chave, sorteaveis) {
    const nome = t.nome || 'Roleta', ref = refDe(e, t), ls = linhasDe(e, t), campos = ref && ref.campos;
    const itens = ls.map((l) => ({ n: l.de === l.ate ? String(l.de) : `${l.de}-${l.ate}`, txt: opcao(l.txt).txt }));
    // o que a pessoa escreveu antes de a tabela aparecer vira "Outra coisa"
    if (est.lpN[chave] == null && est.lp[chave] && itens.length) { est.lpN[chave] = -1; est.ex[`${chave}#o`] = est.lp[chave]; }
    if (est.lpN[chave] == null && campos && itens.length && Object.values(est.ex[`${chave}#n`] || {}).some((x) => String(x).trim())) est.lpN[chave] = -1;
    const escrever = (ph) => {
      if (campos) return numeros(chave, campos, nome);
      const i = h('input', { class: 'sk-cria-in sk-cria-res', type: 'text', maxlength: 400, placeholder: ph, 'aria-label': itens.length ? `${nome}: outra coisa` : nome,
        value: (itens.length ? est.ex[`${chave}#o`] : est.lp[chave]) || '' });
      i.addEventListener('input', () => { est.lp[chave] = i.value; if (itens.length) est.ex[`${chave}#o`] = i.value; });
      return i;
    };
    if (!itens.length) {
      const st = ref ? tabelaDe(ref) : null;
      const nota = !ref ? 'sem tabela' : !livroEscolhido() ? 'sem o livro' : st === 'lendo' || st === 'falta' ? 'lendo o livro…' : 'tabela não achada';
      return h('div', { class: 'sk-cria-rcard vazio' }, h('div', { class: 'sk-cria-rtopo' }, h('b', { text: nome }), h('small', { text: nota })), escrever('Escreva aqui'));
    }
    // o dado: o do bloco; na tabela lida do livro, o da própria tabela (a última linha)
    const lado = t.linhas.length ? D.ladoMax(t) : Math.max(...ls.map((l) => l.ate)), atual = est.lpN[chave], outra = atual === -1;
    const saiu = est.lpR[chave];
    const res = h('span', { class: 'sk-cria-sr', 'aria-live': 'polite', text: !saiu ? '' : atual >= 0 ? `Saiu ${saiu} no 1d${lado}` : atual == null ? `Saiu ${saiu} no 1d${lado}: nenhuma linha tem esse número` : '' });
    const sorte = {
      sortear: () => { const r = D.d(lado), l = D.linhaDo({ linhas: ls }, r); return { r, i: l ? ls.indexOf(l) : -1 }; },
      aplicar: ({ r, i }) => {
        est.lpR[chave] = r;
        if (i < 0) { delete est.lpN[chave]; est.lp[chave] = ''; return; }
        est.lpN[chave] = i; est.lp[chave] = itens[i].txt;
      },
    };
    sorteaveis.push(sorte);
    const marcar = (i) => {
      if (est.lpN[chave] === i) { delete est.lpN[chave]; est.lp[chave] = ''; }
      else { est.lpN[chave] = i; est.lp[chave] = i >= 0 ? itens[i].txt : est.ex[`${chave}#o`] || ''; }
      delete est.lpR[chave];
      repintarFoco('.sk-cria-opc');
    };
    const rotOutra = campos ? 'Outros números' : 'Outra coisa';
    // linhas do mestre: lápis e + (as do livro não: são lidas do PDF de cada um)
    const doMestre = t.linhas.length > 0, mestre = mestreAqui() && doMestre;
    const ops = h('div', { class: 'sk-cria-opcs sk-cria-linhas', role: 'radiogroup', 'aria-label': nome },
      itens.flatMap((it, i) => {
        const on = atual === i, rot = `${nome}: ${it.n} · ${it.txt}`, ch = `${chave}#${i}`, op = opcao(ls[i].txt);
        const botao = h('button', { type: 'button', role: 'radio', class: 'sk-cria-opc sk-cria-lin' + (on ? ' on' : ''), 'aria-checked': String(on), 'aria-label': rot, onclick: () => marcar(i) },
          h('b', { text: it.n }), op.sobre && on ? h('span', { class: 'sk-cria-lin-txt' }, ...nomeESobre({ ...op, txt: it.txt })) : h('span', { text: it.txt }));
        const mais = on && temMais({ ...op, sobre: '' });
        return [opcaoComMais(ch, botao, rot, mestre, mais), editandoOp(ch) || mais ? painelOpcao({ ...op, sobre: editandoOp(ch) ? op.sobre : '', livro: null }, mestre && {
          salvar: (n, ex, sobre) => gravarOpcao(e.id, t.id, (bl) => {
            if (!bl.linhas[i]) return;
            bl.linhas[i].txt = montarOpcao(n, ex, sobre);
            if (est.lpN[chave] === i) est.lp[chave] = n;
          }),
          apagar: () => gravarOpcao(e.id, t.id, (bl) => {
            bl.linhas.splice(i, 1);
            if (est.lpN[chave] === i) { delete est.lpN[chave]; est.lp[chave] = ''; } else if (est.lpN[chave] > i) est.lpN[chave]--;
          }),
        }, editandoOp(ch)) : null];
      }),
      h('button', { type: 'button', role: 'radio', class: 'sk-cria-opc sk-cria-lin sk-cria-outra' + (outra ? ' on' : ''), 'aria-checked': String(outra), 'aria-label': `${nome}: ${rotOutra}`, onclick: () => marcar(-1) },
        h('b', { text: '+' }), h('span', { text: rotOutra })),
      mestre ? portalMais(nome, () => {
        abertaOp.k = `${chave}#${t.linhas.length}`; abertaOp.editando = true; abertaOp.nova = true;
        gravarOpcao(e.id, t.id, (bl) => { const u = bl.linhas[bl.linhas.length - 1], de = u ? u.ate + 1 : 1; bl.linhas.push({ de, ate: de, txt: 'Nova linha' }); });
      }) : null);
    return h('div', { class: 'sk-cria-rcard' }, h('div', { class: 'sk-cria-rtopo' }, h('b', { text: nome }), botaoSorte(`Girar: ${nome}`, `Girar 1d${lado}`, () => sortear([sorte]))),
      ops, outra ? escrever('Escreva a sua') : null, res);
  }
  // texto livre que segue uma roleta (ex.: a língua, das línguas da região que saiu): as opções pra marcar + "Outra coisa"
  function livreSegue(e, b, k, ref) {
    const nome = b.nome || 'Escreva';
    const rb = e.blocos.find((x) => x.id === ref.segue && x.tipo === 'roleta'), kr = rb && chaveBl(e, rb), i = kr != null ? est.lpN[kr] : null;
    const linha = rb && i != null && i >= 0 && linhasDe(e, rb)[i], t = tabelaDe(ref);
    const cel = linha && t && typeof t === 'object' && t.linhas.find((l) => l.de === linha.de);
    const ops = cel ? String(cel.cols[ref.col] || '').split(/\s*[,;]\s*/).map((x) => x.trim()).filter(Boolean) : [];
    const campo = (ph) => {
      const inp = h('input', { class: 'sk-cria-in', type: 'text', maxlength: 400, placeholder: ph, 'aria-label': ops.length ? `${nome}: outra coisa` : nome, value: (ops.length ? est.ex[`${k}#o`] : est.ex[k]) || '' });
      inp.addEventListener('input', () => { est.ex[k] = inp.value; if (ops.length) est.ex[`${k}#o`] = inp.value; });
      return inp;
    };
    if (!ops.length) return h('label', { class: 'sk-cria-campo' }, h('span', { text: nome }), campo(t && livroEscolhido() && rb ? `Marque a ${rb.nome || 'linha'} primeiro, ou escreva` : b.dica || 'Escreva aqui'));
    const v = est.ex[k] || '', outra = est.ex[`${k}#outra`] === true || (!!v && !ops.includes(v));
    const marcar = (x) => {
      if (x == null) { const on = !outra; est.ex[`${k}#outra`] = on; est.ex[k] = on ? est.ex[`${k}#o`] || '' : ''; }
      else { est.ex[`${k}#outra`] = false; est.ex[k] = v === x && !outra ? '' : x; }
      repintarFoco('.sk-cria-opc');
    };
    return h('section', { class: 'sk-cria-grupo' }, h('div', { class: 'sk-cria-gtopo' }, h('h4', { text: nome })),
      h('div', { class: 'sk-cria-opcs', role: 'radiogroup', 'aria-label': nome },
        ops.map((o) => { const on = !outra && v === o; return h('button', { type: 'button', role: 'radio', class: 'sk-cria-opc' + (on ? ' on' : ''), 'aria-checked': String(on), 'aria-label': `${nome}: ${o}`, onclick: () => marcar(o) }, o); }),
        h('button', { type: 'button', role: 'radio', class: 'sk-cria-opc sk-cria-outra' + (outra ? ' on' : ''), 'aria-checked': String(outra), 'aria-label': `${nome}: Outra coisa`, onclick: () => marcar(null) }, 'Outra coisa')),
      outra ? campo('Escreva a sua') : null);
  }
  function stepper(valor, min, max, podeMais, mudar, rotulo) {
    const v = h('output', { class: 'sk-cria-v', text: String(valor) });
    const menos = h('button', { type: 'button', class: 'sk-cria-st', 'aria-label': `Diminuir ${rotulo}`, disabled: valor <= min || null, onclick: () => mudar(-1) }, icone('menos'));
    const mais = h('button', { type: 'button', class: 'sk-cria-st', 'aria-label': `Aumentar ${rotulo}`, disabled: valor >= max || !podeMais || null, onclick: () => mudar(1) }, icone('mais'));
    return h('span', { class: 'sk-cria-stepper' }, menos, v, mais);
  }
  // repinta mantendo o foco no mesmo botão (os botões são refeitos)
  function repintarFoco(sel) {
    const ativo = document.activeElement, rot = ativo && ativo.getAttribute('aria-label');
    pintarMantendo();
    const alvo = rot && corpo.querySelector(`${sel}[aria-label="${CSS.escape(rot)}"]`);
    if (alvo && !alvo.disabled) { alvo.focus(); return; }
    // chegou no limite: o foco vai pro botão do outro lado
    const oposto = rot && (rot.startsWith('Aumentar') ? rot.replace(/^Aumentar/, 'Diminuir') : rot.replace(/^Diminuir/, 'Aumentar'));
    const outro = oposto && corpo.querySelector(`${sel}[aria-label="${CSS.escape(oposto)}"]`);
    if (outro) outro.focus();
  }
  function contador(usados, total, oque) {
    const sobra = total - usados;
    return h('p', { class: 'sk-cria-cont' + (sobra < 0 ? ' passou' : sobra === 0 ? ' certo' : ''), role: 'status' },
      h('b', { text: `${usados} de ${total}` }), ` ${oque} · `, h('span', { text: sobra === 0 ? 'todos usados' : sobra > 0 ? `faltam ${sobra}` : `passou ${-sobra}` }),
      h('i', { class: 'sk-cria-medidor', 'aria-hidden': 'true', style: `--p:${total > 0 ? Math.max(0, usados / total).toFixed(4) : 0}` }));
  }
  // perícias aparecem em ordem alfabética (o sistema diz quais campos são: SISTEMA.criacao.alfabetica); os atributos
  // ficam na ordem da ficha. Só muda o que se vê: a criação guardada e as respostas (por campo) não mudam de ordem
  const porNome = (a, b) => (a.nome || rotuloCampo(a.campo)).localeCompare(b.nome || rotuloCampo(b.campo), 'pt');
  const emOrdem = (itens) => { const alf = SISTEMA.criacao && SISTEMA.criacao.alfabetica; return alf && itens.every((it) => alf(it.campo)) ? itens.slice().sort(porNome) : itens; };
  // pontos: cada campo de min a max; gasta valor × custo
  // o mínimo pode ser do item (ex.: as perícias básicas começam em 2)
  const ptsLim = (b, it) => { const min = Math.max(0, it && it.min != null ? +it.min : +b.min || 0); return [min, Math.max(min, +b.max || 0)]; };
  const ptsVal = (e, b) => { const v = est.ex[chaveBl(e, b)] || {}; return (it) => { const [min, max] = ptsLim(b, it); return Math.max(min, Math.min(max, v[it.campo] == null ? min : +v[it.campo])); }; };
  const ptsUsados = (e, b) => { const val = ptsVal(e, b); return b.itens.filter((it) => it.campo).reduce((s, it) => s + val(it) * (it.custo || 1), 0); };
  // pontos ao acaso: cada item começa no mínimo e ganha um ponto por vez (uns com mais sorte que outros) até acabar
  // o total ou todos chegarem no máximo
  function ptsSortear(b) {
    const itens = b.itens.filter((it) => it.campo), v = {}, peso = new Map();
    let resta = b.total;
    for (const it of itens) { v[it.campo] = ptsLim(b, it)[0]; resta -= v[it.campo] * (it.custo || 1); peso.set(it, 0.3 + Math.random()); }
    for (let n = 0; n < 10000; n++) {
      const cands = itens.filter((it) => v[it.campo] < ptsLim(b, it)[1] && (it.custo || 1) <= resta);
      if (!cands.length) break;
      let x = Math.random() * cands.reduce((s, it) => s + peso.get(it), 0);
      const it = cands.find((c) => (x -= peso.get(c)) <= 0) || cands[cands.length - 1];
      v[it.campo]++; resta -= it.custo || 1;
    }
    return v;
  }

  // ---------- as opções: o complemento, o lápis e o + do mestre ----------
  // Marcar uma opção abre embaixo o complemento dela: o "Sobre" (SOBRE = …) e o que mais ela põe na ficha (sem nada
  // disso, não abre). Quem pode mexer na criação (o mestre; sozinho, o dono dela) vê o lápis em cada opção e um + no
  // fim da lista: muda ali mesmo, sem abrir o Configurar (na sessão, a mesa recebe na hora: dados.js editar).
  const mestreAqui = () => D.podeEditar() && !!window.__criacaoEtapas;
  const abertaOp = { k: null, editando: false, nova: false }; // nova: veio do + (Cancelar tira)
  // o bloco certo (pelos ids), na criação que for: a deste aparelho ou a cópia da mesa
  const acharBl = (c, eid, bid) => { const e = c.etapas.find((x) => x.id === eid); return e && e.blocos.find((x) => x.id === bid); };
  async function gravarOpcao(eid, bid, fn) {
    const ok = await D.editar((c) => { const b = acharBl(c, eid, bid); if (b) fn(b, c); });
    if (!ok) avisar('Não deu pra mandar a mudança pra mesa.' + (maisAVista() ? ' Toque no + dos passos → Mandar pra mesa.' : ' Confira a internet e mude de novo.'));
    if (raiz && !raiz.hidden && !est.editando) pintarMantendo();
  }
  // um quadradinho de opção: o botão (marcar) e, pro mestre, o lápis
  const editandoOp = (chave) => abertaOp.k === chave && abertaOp.editando;
  // a opção marcada mostra o complemento quando tem algum
  const temMais = (op) => !!String(op.sobre || '').trim() || op.extras.some(([c]) => acharCampo(c));
  // o nome da opção e, embaixo em letra menor, o "Sobre" dela (fica sempre à vista: a pessoa lê antes de escolher)
  const nomeESobre = (op) => (op.sobre ? [h('span', { class: 'sk-cria-opc-nome', text: op.txt }), h('small', { class: 'sk-cria-opc-sobre', text: op.sobre })] : [op.txt]);
  function opcaoComMais(chave, botao, rot, temLapis, aberta) {
    const ed = editandoOp(chave);
    return h('div', { class: 'sk-cria-opcw' + (ed ? ' aberta editando' : aberta ? ' aberta' : '') }, botao,
      temLapis ? h('span', { class: 'sk-cria-opcmais' },
        h('button', { type: 'button', class: 'sk-cria-mini lapis', title: 'Editar (só o mestre vê)', 'aria-label': `Editar: ${rot}`, 'aria-expanded': String(ed),
          onclick: () => { abertaOp.k = ed ? null : chave; abertaOp.editando = !ed; repintarFoco('.sk-cria-mini'); } }, icone('editar'))) : null);
  }
  // o painel embaixo da opção aberta (ocupa a linha toda da grade)
  function painelOpcao({ txt, sobre, extras, livro }, edicao, ed) {
    if (ed && edicao) {
      const nome = h('input', { class: 'sk-cria-in', type: 'text', maxlength: 200, value: txt, 'aria-label': 'Nome da opção' });
      const desc = h('textarea', { class: 'sk-cria-in sk-cria-area', rows: 3, maxlength: 500, 'aria-label': 'Sobre a opção' }); desc.value = sobre || '';
      const ficha = h('input', { class: 'sk-cria-in', type: 'text', maxlength: 300, value: extras.map(([c, v]) => `${c} = ${v}`).join(' | '),
        placeholder: 'CAMPO = valor | OUTRO CAMPO = valor', 'aria-label': 'O que mais vai pra ficha' });
      const fechar = () => { const nova = abertaOp.nova; abertaOp.k = null; abertaOp.editando = false; abertaOp.nova = false; if (nova) edicao.apagar(); else pintarMantendo(); };
      return h('div', { class: 'sk-cria-mais editar', role: 'group', 'aria-label': `Editar: ${txt}` },
        h('label', { class: 'sk-cria-campo' }, h('span', { text: 'Nome' }), nome),
        h('label', { class: 'sk-cria-campo' }, h('span', { text: 'Sobre (aparece embaixo do nome da opção)' }), desc),
        edicao.semFicha ? null : h('label', { class: 'sk-cria-campo' }, h('span', { text: 'O que mais vai pra ficha (opcional)' }), ficha),
        h('div', { class: 'sk-cria-linha' },
          h('button', { type: 'button', class: 'sk-cria-bt mini pri', onclick: () => {
            const n = nome.value.trim();
            if (!n) { nome.focus(); return; }
            const ex = ficha.value.split('|').map((r) => /^(.+?)\s*=\s*(.*)$/.exec(r.trim())).filter(Boolean).map((m) => [m[1].trim(), m[2].trim()]);
            abertaOp.editando = false; abertaOp.nova = false;
            edicao.salvar(n, edicao.semFicha ? extras : ex, desc.value);
          } }, h('span', { text: 'Salvar' })),
          h('button', { type: 'button', class: 'sk-cria-bt mini', onclick: async () => {
            if (!(await confirmar(`Tirar a opção "${txt}"?`, 'Tirar'))) return;
            abertaOp.k = null; abertaOp.editando = false; abertaOp.nova = false; edicao.apagar();
          } }, h('span', { text: 'Tirar a opção' })),
          h('button', { type: 'button', class: 'sk-cria-bt mini', onclick: fechar }, h('span', { text: 'Cancelar' }))));
    }
    const vai = extras.filter(([c]) => acharCampo(c)).map(([c, v]) => `${rotuloCampo(acharCampo(c))}: ${v}`);
    return h('div', { class: 'sk-cria-mais', role: 'note' },
      sobre ? h('p', { class: 'sk-cria-txt sk-cria-bltxt', text: sobre }) : null,
      vai.length ? h('p', { class: 'sk-cria-mais-ficha' }, h('b', { text: 'Vai pra ficha: ' }), vai.join(' · ')) : null,
      livro ? h('p', { class: 'sk-cria-mais-ficha', text: `Da tabela do livro, pág. ${livro}.` }) : null,
      !sobre && !vai.length && !livro ? h('p', { class: 'sk-cria-mais-ficha' }, mestreAqui() ? ['Ainda sem mais nada. No lápis ', icone('editar'), ' dá pra escrever sobre esta opção.'] : 'Sem mais nada sobre esta opção.') : null);
  }
  // o + do mestre no fim da lista
  const portalMais = (rot, fn) => h('button', { type: 'button', class: 'sk-cria-opc sk-cria-novo', title: 'Pôr mais uma opção (só o mestre vê)', 'aria-label': `Pôr opção: ${rot}`, onclick: fn }, '+');
  // condições de etapa que olham esta escolha: trocar o nome da opção (ou tirar) acompanha
  function trocarNasConds(c, chave, de, para) {
    for (const e of c.etapas) for (const cd of e.conds) if (cd.bloco === chave) cd.valores = cd.valores.flatMap((v) => (v === de ? (para ? [para] : []) : [v]));
  }

  // ---------- uma etapa do mestre ----------
  function passoEtapa(e) {
    const sorteaveis = [], refs = [];
    const partes = blocosValendo(e).map((b) => {
      const k = chaveBl(e, b);
      switch (b.tipo) {
        case 'texto': return b.txt.trim() ? h('p', { class: 'sk-cria-txt sk-cria-bltxt', text: b.txt }) : null;
        case 'roleta': return cartaoRoleta(e, b, k, sorteaveis);
        case 'escolha': {
          const v = est.ex[k] || '', nome = b.nome || 'Escolha';
          let bt = null;
          if (b.opcoes.length > 1) {
            const sorte = { sortear: () => opcao(b.opcoes[D.d(b.opcoes.length) - 1]), aplicar: (o) => { est.ex[k] = o.txt; } };
            sorteaveis.push(sorte);
            bt = botaoSorte(`Sortear: ${nome}`, 'Sortear', () => sortear([sorte]));
          }
          const mestre = mestreAqui() && k !== 'papel:jeito'; // o Jeito de criar não tem lápis nem +
          const grade = b.opcoes.flatMap((o, i) => {
            const op = comSobre(e, b, opcao(o)), on = v === op.txt, ch = `${k}#${i}`;
            const botao = h('button', { type: 'button', role: 'radio', class: 'sk-cria-opc' + (on ? ' on' : ''), 'aria-checked': on ? 'true' : 'false', 'aria-label': op.txt,
              onclick: () => { est.ex[k] = on ? '' : op.txt; repintarFoco('.sk-cria-opc'); } }, ...nomeESobre(on ? op : { ...op, sobre: '' }));
            const mais = on && temMais({ ...op, sobre: '' });
            // no PC o resumo da marcada sai do botão e fica numa linha embaixo da lista (criacao.css mostra um ou outro)
            const embaixo = on && op.sobre && !editandoOp(ch) ? h('p', { class: 'sk-cria-sobre-pc', 'aria-hidden': 'true', text: op.sobre }) : null;
            return [opcaoComMais(ch, botao, op.txt, mestre, mais), embaixo, editandoOp(ch) || mais ? painelOpcao(editandoOp(ch) ? op : { ...op, sobre: '' }, mestre && {
              salvar: (n, ex, sobre) => gravarOpcao(e.id, b.id, (bl, c) => {
                const velho = opcao(bl.opcoes[i] || '').txt;
                if (bl.opcoes[i] == null) return;
                bl.opcoes[i] = montarOpcao(n, ex, sobre);
                if (velho !== n) { trocarNasConds(c, k, velho, n); if (est.ex[k] === velho) est.ex[k] = n; }
              }),
              apagar: () => gravarOpcao(e.id, b.id, (bl, c) => {
                const velho = opcao(bl.opcoes[i] || '').txt;
                bl.opcoes.splice(i, 1); trocarNasConds(c, k, velho, null); if (est.ex[k] === velho) est.ex[k] = '';
              }),
            }, editandoOp(ch)) : null];
          });
          const comResumo = b.opcoes.some((o) => comSobre(e, b, opcao(o)).sobre);
          if (mestre) grade.push(portalMais(nome, () => {
            abertaOp.k = `${k}#${b.opcoes.length}`; abertaOp.editando = true; abertaOp.nova = true;
            gravarOpcao(e.id, b.id, (bl) => { bl.opcoes.push('Nova opção'); });
          }));
          return h('section', { class: 'sk-cria-grupo' }, h('div', { class: 'sk-cria-gtopo' }, h('h4', { text: nome }), bt),
            grade.filter(Boolean).length ? h('div', { class: 'sk-cria-opcs' + (comResumo ? ' com-resumo' : ''), role: 'radiogroup', 'aria-label': b.nome || 'Escolha' }, grade) : null,
            !b.opcoes.length && !mestre ? h('p', { class: 'sk-cria-txt', text: 'O mestre ainda não pôs as opções.' }) : null);
        }
        case 'livre': {
          const ref = refDe(e, b);
          if (ref && ref.segue) return livreSegue(e, b, k, ref);
          const i = h('input', { class: 'sk-cria-in', type: 'text', maxlength: 400, placeholder: b.dica || 'Escreva aqui', 'aria-label': b.nome || 'Texto livre', value: est.ex[k] || '' });
          i.addEventListener('input', () => { est.ex[k] = i.value; });
          return h('label', { class: 'sk-cria-campo' }, h('span', { text: b.nome || 'Escreva' }), i);
        }
        case 'pontos': return cartaoPontos(e, b, k, sorteaveis);
        case 'porOpcao': return cartaoPorOpcao(e, b, k, sorteaveis);
        case 'valor': return b.campo && String(b.valor).trim() ? h('p', { class: 'sk-cria-val' }, h('span', { text: `Vai pra ficha: ${rotuloCampo(b.campo)} ${b.modo === 'somar' ? '+' : '='} ${b.valor}` })) : null;
        case 'pagina': refs.push([b.nome || 'Página', b.pag]); return null;
        default: return null;
      }
    });
    // mais de uma coisa pra sortear: um botão pra todas
    const tudo = sorteaveis.length > 1 ? h('div', { class: 'sk-cria-linha' }, botaoSorte('Sortear tudo', 'Sortear tudo', () => sortear(sorteaveis), false)) : null;
    // as tabelas que vêm do livro: lê as que faltam; sem o PDF, um aviso só (não um por tabela)
    const semLinhas = (b) => !b.linhas.length && !((blocoDoModelo(e, b) || {}).linhas || []).length;
    const doLivro = blocosValendo(e).map((b) => ((b.tipo === 'roleta' && semLinhas(b)) || b.tipo === 'livre' ? refDe(e, b) : null)).filter(Boolean);
    if (doLivro.some((r) => tabelaDe(r) === 'falta')) lerDoLivro(doLivro);
    const semLivro = (doLivro.length || blocosValendo(e).some((b) => b.tipo === 'porOpcao')) && !livroEscolhido()
      ? h('p', { class: 'sk-cria-txt sk-cria-semlivro', text: 'Pondo o PDF do livro na página 6 · Livros, as tabelas aparecem aqui pra marcar. Ele fica só no seu aparelho.' }) : null;
    return [...titulo(e.nome || 'Etapa', e.texto.trim() || null), semLivro, tudo, ...juntarKits(partes), refs.length ? noLivro(refs) : null];
  }
  function cartaoPontos(e, b, k, sorteaveis) {
    const itens = b.itens.filter((it) => it.campo), val = ptsVal(e, b), sobra = b.total - ptsUsados(e, b), nome = b.nome || 'Pontos';
    let bt = null;
    if (itens.length) {
      const sorte = { sortear: () => ptsSortear(b), aplicar: (v) => { est.ex[k] = v; } };
      sorteaveis.push(sorte);
      bt = botaoSorte(`Sortear: ${nome}`, 'Sortear', () => sortear([sorte]));
    }
    return h('section', { class: 'sk-cria-grupo' }, h('div', { class: 'sk-cria-gtopo' }, b.nome ? h('h4', { text: b.nome }) : h('span'), bt),
      contador(ptsUsados(e, b), b.total, 'pontos'),
      emOrdem(itens).map((it) => {
        const nv = val(it), custo = it.custo || 1, rot = it.nome || rotuloCampo(it.campo), [min, max] = ptsLim(b, it);
        return h('div', { class: 'sk-cria-per' + (nv > min ? ' tem' : '') },
          h('span', { class: 'sk-cria-pn' }, rot, custo > 1 ? h('i', { class: 'x2', text: 'x' + custo }) : null),
          h('span', { class: 'sk-cria-base', text: b.modo === 'somar' ? `soma ${nv}` : '' }),
          stepper(nv, min, max, sobra >= custo, (dd) => { (est.ex[k] = est.ex[k] || {})[it.campo] = Math.max(min, Math.min(max, nv + dd)); repintarFoco('.sk-cria-st'); }, rot));
      }));
  }

  // ---------- tabela do livro por opção (as perícias, armas, equipamento e cyberware de cada Papel) ----------
  // Lida do PDF da pessoa na hora (gradeDaPagina, pdf.js), da página livro.pag até livro.ate; a coluna é a da opção
  // que a pessoa marcou na escolha (b.escolha = 'etapa:bloco'). O sistema diz em que campo cada coisa cai
  // (SISTEMA.criacao.porOpcao: pericia, custo, seguir, itens).
  const grades = {}; // `${livro}:${página impressa}` → grade da página · 'lendo' · null
  const porOp = () => (SISTEMA.criacao && SISTEMA.criacao.porOpcao) || {};
  function escolhaDe(chave) {
    const [eid, bid] = String(chave || '').split(':'), e = cfg().etapas.find((x) => x.id === eid);
    return (e && e.blocos.find((x) => x.id === bid && x.tipo === 'escolha')) || null;
  }
  const pagsDe = (r) => Array.from({ length: Math.max(1, (r.ate || r.pag) - r.pag + 1) }, (_, i) => r.pag + i);
  // o que a tabela tem pra opção marcada: { itens, niveis, perda } · 'lendo' · 'falta' · null (sem livro, sem a coluna)
  function colunaDe(b) {
    const L = livroEscolhido(), op = est.ex[b.escolha];
    if (!L || !b.livro || !op) return null;
    for (const p of pagsDe(b.livro)) {
      const g = grades[`${L}:${p}`];
      if (g === undefined) return 'falta';
      if (g === 'lendo') return 'lendo';
      if (g && g[op]) return g[op];
    }
    return null;
  }
  async function lerGrades(b) {
    const L = livroEscolhido(), es = escolhaDe(b.escolha);
    if (!L || !b.livro || !es || !window.__livroItensPag || typeof gradeDaPagina !== 'function') return;
    const nomes = es.opcoes.map((o) => opcao(o).txt), pags = pagsDe(b.livro).filter((p) => grades[`${L}:${p}`] === undefined);
    if (!pags.length) return;
    pags.forEach((p) => { grades[`${L}:${p}`] = 'lendo'; });
    await Promise.all(pags.map(async (p) => {
      try { grades[`${L}:${p}`] = gradeDaPagina(await window.__livroItensPag(L, await paginaNoPdf(L, p)), nomes, porOp().seguir); } catch { grades[`${L}:${p}`] = null; }
    }));
    if (raiz && !raiz.hidden && !est.editando) pintarMantendo();
  }
  // o bloco de pontos que a coluna vira (perícias do Papel, no Edgerunners)
  function pontosDaColuna(b, col) {
    const P = porOp(), vistos = new Set();
    const itens = (col.itens.length ? col.itens : col.niveis.map((x) => x.nome)).map((nome) => {
      const campo = P.pericia ? P.pericia(nome) : null;
      if (!campo || vistos.has(campo)) return null;
      vistos.add(campo);
      return { campo, nome: nome.replace(/\s*\(x\d\)\s*/i, '').trim(), custo: P.custo ? P.custo(campo) : (/\(x2\)/i.test(nome) ? 2 : 1), min: null };
    }).filter(Boolean);
    return { ...b, tipo: 'pontos', modo: 'definir', itens };
  }
  // os itens com o "ou" resolvido (o que a pessoa marcou); null onde falta marcar
  const partesOu = (t) => t.split(/\s+ou\s+/i).map((x) => x.trim()).filter(Boolean);
  const itensMarcados = (k, col) => col.itens.map((t, i) => { const ps = partesOu(t); if (ps.length < 2) return t; const m = est.ex[`${k}#${i}`]; return m == null ? null : ps[m]; });
  function cartaoPorOpcao(e, b, k, sorteaveis) {
    const nome = b.nome || 'Tabela do livro', es = escolhaDe(b.escolha), op = est.ex[b.escolha];
    const caixa = (...kids) => h('section', { class: 'sk-cria-grupo sk-cria-porop' }, h('div', { class: 'sk-cria-gtopo' }, h('h4', { text: nome })), ...kids);
    const aviso = (t) => caixa(h('p', { class: 'sk-cria-txt', text: t }));
    if (!es) return mestreAqui() ? aviso('Falta dizer no Configurar de qual escolha é esta tabela.') : null;
    if (!op) return aviso(`Escolha ${es.nome || 'a opção'} primeiro.`);
    if (!livroEscolhido()) return null; // o aviso de pôr o PDF fica no topo da etapa
    const col = colunaDe(b);
    if (col === 'falta') { lerGrades(b); return aviso('Lendo o livro…'); }
    if (col === 'lendo') return aviso('Lendo o livro…');
    if (!col) return aviso(`Não achei ${op} na tabela da pág. ${b.livro.pag} do livro. Preencha direto na ficha.`);
    if (b.modo === 'pontos') return cartaoPontos(e, pontosDaColuna(b, col), k, sorteaveis);
    if (b.modo === 'niveis') {
      const P = porOp();
      return caixa(h('ul', { class: 'sk-cria-kit' }, col.niveis.slice().sort(porNome).map((x) => {
        const campo = P.pericia ? P.pericia(x.nome) : null;
        return h('li', { class: campo ? null : 'fora' }, h('span', { text: x.nome }), h('b', { text: String(x.nivel) }), campo ? null : h('small', { text: 'não tem na ficha' }));
      })), h('p', { class: 'sk-cria-mais-ficha', text: 'Vai pra ficha com esses níveis.' }));
    }
    // itens: o que tem "ou" vira escolha (sortear escolhe ao acaso); o resto já vem com a opção
    const fixos = [];
    const linhas = col.itens.map((t, i) => {
      const ps = partesOu(t);
      if (ps.length < 2) { fixos.push(h('li', null, h('span', { text: t }))); return null; }
      const ch = `${k}#${i}`, m = est.ex[ch];
      sorteaveis.push({ sortear: () => D.d(ps.length) - 1, aplicar: (v) => { est.ex[ch] = v; } });
      return h('li', { class: 'escolha' + (m == null ? ' falta' : '') }, h('div', { class: 'sk-cria-opcs', role: 'radiogroup', 'aria-label': `${nome}: ${ps.join(' ou ')}` },
        ps.map((p, j) => h('button', { type: 'button', role: 'radio', class: 'sk-cria-opc' + (m === j ? ' on' : ''), 'aria-checked': String(m === j), 'aria-label': p,
          onclick: () => { est.ex[ch] = m === j ? null : j; repintarFoco('.sk-cria-opc'); } }, p))));
    });
    const sec = caixa(h('ul', { class: 'sk-cria-kit' }, linhas.filter(Boolean), fixos));
    // juntarKits junta as tabelas de itens da etapa: as escolhas em cima, o que já vem num grupo fechado
    sec.__kit = { nome, escolhas: linhas.filter(Boolean), fixos,
      perda: col.perda ? h('p', { class: 'sk-cria-mais-ficha', text: `Perda de Humanidade: ${col.perda.hum} (EMP −${col.perda.emp}).` }) : null };
    return sec;
  }
  // as tabelas de itens de uma etapa (armas, equipamento, cyberware do Papel): as escolhas de todas juntas em cima e o
  // que já vem sem escolher num grupo só, fechado até a pessoa abrir (fica aberto entre um toque e outro)
  let ganhosAbertos = false;
  function juntarKits(partes) {
    const kits = partes.filter((x) => x && x.__kit);
    if (!kits.length) return partes;
    const sub = (t) => h('h5', { class: 'sk-cria-sub', text: t });
    const comEsc = kits.filter((x) => x.__kit.escolhas.length);
    const esc = comEsc.length ? h('section', { class: 'sk-cria-grupo sk-cria-porop' }, h('div', { class: 'sk-cria-gtopo' }, h('h4', { text: 'Suas escolhas' })),
      comEsc.map((x) => [comEsc.length > 1 ? sub(x.__kit.nome) : null, h('ul', { class: 'sk-cria-kit' }, x.__kit.escolhas)])) : null;
    const comFixo = kits.filter((x) => x.__kit.fixos.length || x.__kit.perda);
    let ganhos = null;
    if (comFixo.length) {
      ganhos = h('details', { class: 'sk-cria-grupo sk-cria-porop sk-cria-ganhos' }, h('summary', null, h('h4', { text: 'O que já vem com o Papel' })),
        comFixo.map((x) => [sub(x.__kit.nome), x.__kit.fixos.length ? h('ul', { class: 'sk-cria-kit' }, x.__kit.fixos) : null, x.__kit.perda]));
      ganhos.open = ganhosAbertos;
      ganhos.addEventListener('toggle', () => { ganhosAbertos = ganhos.open; });
    }
    const i = partes.indexOf(kits[0]);
    const out = partes.filter((x) => !kits.includes(x));
    out.splice(i, 0, esc, ganhos);
    return out;
  }

  // o que uma etapa manda pra ficha: [{ campo, nome, v, soma }]
  function valoresEtapa(e) {
    const out = [];
    for (const b of blocosValendo(e)) {
      const k = chaveBl(e, b);
      if (b.tipo === 'roleta') {
        const ref = refDe(e, b), ls = linhasDe(e, b), i = est.lpN[k];
        // tabela de atributos à mão ("Outros números", ou sem a tabela): um valor por campo
        if (ref && ref.campos && (i === -1 || !ls.length)) {
          const v = est.ex[`${k}#n`] || {};
          for (const c of ref.campos) if (String(v[c] == null ? '' : v[c]).trim()) out.push({ campo: c, nome: '', v: String(v[c]).trim() });
          continue;
        }
        out.push({ campo: b.campo, nome: b.nome, v: est.lp[k] });
        const l = i != null && i >= 0 && ls[i];
        if (l) for (const [c, v] of opcao(l.txt).extras) { const kk = acharCampo(c); if (kk) out.push({ campo: kk, nome: '', v }); }
      }
      else if (b.tipo === 'livre') out.push({ campo: b.campo, nome: b.nome, v: est.ex[k] });
      else if (b.tipo === 'escolha') {
        out.push({ campo: b.campo, nome: b.nome, v: est.ex[k] });
        const o = est.ex[k] && b.opcoes.map(opcao).find((x) => x.txt === est.ex[k]);
        if (o) for (const [c, v] of o.extras) { const kk = acharCampo(c); if (kk) out.push({ campo: kk, nome: '', v }); }
      } else if (b.tipo === 'porOpcao') {
        const col = colunaDe(b);
        if (!col || typeof col !== 'object') continue;
        const P = porOp();
        if (b.modo === 'pontos') {
          const vb = pontosDaColuna(b, col), val = ptsVal(e, vb);
          for (const it of vb.itens) out.push({ campo: it.campo, nome: it.nome, v: val(it) || '', vazio: true });
        } else if (b.modo === 'niveis') {
          for (const x of col.niveis) { const c = P.pericia ? P.pericia(x.nome) : null; if (c) out.push({ campo: c, nome: x.nome, v: x.nivel }); }
        } else if (P.itens) out.push(...P.itens(b.destino, itensMarcados(chaveBl(e, b), col).filter(Boolean), col.perda));
      } else if (b.tipo === 'pontos') {
        const val = ptsVal(e, b);
        // "o valor vai pro campo": zero apaga o campo (como no papel: perícia sem nível fica em branco)
        for (const it of b.itens) if (it.campo && !(b.modo === 'somar' && !val(it))) out.push({ campo: it.campo, nome: it.nome || rotuloCampo(it.campo), v: val(it) || '', soma: b.modo === 'somar', vazio: b.modo !== 'somar' });
      } else if (b.tipo === 'valor') out.push({ campo: b.campo, nome: '', v: b.valor, soma: b.modo === 'somar' });
    }
    return out.filter((x) => x.campo && (x.vazio || String(x.v == null ? '' : x.v).trim() !== ''));
  }
  function avisosEtapas() {
    const out = [];
    for (const e of etapasValendo()) for (const b of blocosValendo(e)) {
      const n = numDo(e.id);
      if (b.tipo === 'pontos' && b.itens.some((it) => it.campo)) {
        const sobra = b.total - ptsUsados(e, b);
        if (sobra > 0) out.push(`${sobra === 1 ? 'Sobrou 1 ponto' : `Sobraram ${sobra} pontos`} em ${b.nome || e.nome || 'pontos'} (passo ${n}).`);
      } else if (b.tipo === 'escolha' && b.opcoes.length && !est.ex[chaveBl(e, b)]) out.push(`Falta escolher: ${b.nome || 'escolha'} (passo ${n}).`);
      else if (b.tipo === 'porOpcao') {
        const col = colunaDe(b);
        if (!col || typeof col !== 'object') continue;
        if (b.modo === 'pontos') {
          const vb = pontosDaColuna(b, col), sobra = vb.total - ptsUsados(e, vb);
          if (sobra > 0) out.push(`${sobra === 1 ? 'Sobrou 1 ponto' : `Sobraram ${sobra} pontos`} em ${b.nome || e.nome || 'pontos'} (passo ${n}).`);
        } else if (b.modo === 'itens') {
          const faltam = itensMarcados(chaveBl(e, b), col).filter((x) => x === null).length;
          if (faltam) out.push(`Falta marcar ${faltam === 1 ? '1 opção' : `${faltam} opções`} em ${b.nome || 'itens'} (passo ${n}).`);
        }
      }
    }
    return out;
  }

  // ---------- Pronto ----------
  function passoPronto() {
    const avisos = avisosEtapas(), curto = (x) => (x.length > 60 ? x.slice(0, 58) + '…' : x);
    const resumo = etapasValendo().flatMap((e) => {
      const v = valoresEtapa(e);
      const cheios = emOrdem(v.filter((x) => String(x.v).trim() !== ''));
      return [h('dt', { text: e.nome || 'Etapa' }), h('dd', { text: cheios.length ? cheios.map((x) => `${x.nome || rotuloCampo(x.campo)}: ${x.soma ? '+' : ''}${curto(String(x.v))}`).join(' · ') : 'nada pra ficha' })];
    });
    return [...titulo('Pronto', fichaNova() ? 'Confira e preencha. Sai numa ficha nova, e a que estava aberta não muda.' : 'Confira e preencha a ficha. Depois dá pra mexer em tudo direto nela.'),
      avisos.length ? h('ul', { class: 'sk-cria-avisos' }, avisos.map((a) => h('li', { text: a }))) : null,
      h('dl', { class: 'sk-cria-resumo' }, resumo)];
  }

  // ---------- preencher a ficha ----------
  // troca; junta (campo com + no fim, Fluxo de Vida e Notas) com os outros blocos do mesmo campo; ou soma (números,
  // sobre o que já está na ficha quando a criação não pôs nada no campo). Devolve os campos mexidos.
  function dadosEtapas(o) {
    const mexeu = new Set();
    let ficha = null;
    const numero = (x) => /^\s*-?\d+([.,]\d+)?\s*$/.test(String(x));
    const n = (t) => parseFloat(String(t || 0).replace(',', '.'));
    for (const e of etapasValendo()) for (const x of valoresEtapa(e)) {
      const junta = x.campo.endsWith('+'), k = semMais(x.campo), lista = k === 'FLUXO DE VIDA' || k === 'NOTAS';
      const v = String(x.v).trim(), txt = lista && x.nome ? `${x.nome}: ${v}` : v;
      let antes = o[k];
      if (antes == null && x.soma) { ficha = ficha || fichaBase(); antes = ficha[k]; }
      antes = String(antes == null ? '' : antes).trim();
      if (x.soma && numero(v) && (!antes || numero(antes))) o[k] = String(Math.round((n(antes) + n(v)) * 100) / 100);
      else if ((x.soma || junta || lista) && antes) o[k] = antes + (lista ? '\n' : ' · ') + txt;
      else o[k] = txt;
      mexeu.add(k);
    }
    return mexeu;
  }
  function dados() {
    const o = {}, mexeu = dadosEtapas(o), regras = SISTEMA.criacao;
    // as contas do sistema que a ficha não faz sozinha (ex.: Pontos de Vida a partir do BODY no Cyberpunk RED)
    if (regras && regras.depois && mexeu.size) regras.depois(o, mexeu, fichaBase);
    for (const k of Object.keys(o)) if (k.startsWith('__')) delete o[k]; // contas do sistema (ex.: a Humanidade perdida)
    return o;
  }
  async function aplicar() {
    const novos = dados(), atual = collect(), nova = fichaNova();
    if (!Object.keys(novos).length) { avisar('Nada pra preencher ainda: as etapas não mandaram nenhum valor pra ficha.'); return; }
    if (nova) {
      btSeguir.disabled = true; // tocar duas vezes não cria duas fichas
      const ok = await window.__cmCriacao.criarFicha(novos);
      btSeguir.disabled = false;
      if (!ok) { avisar('Não deu pra criar a ficha nova agora. Suas respostas continuam aqui: tente de novo.'); return; }
    }
    const troca = !nova && Object.keys(novos).some((k) => String(atual[k] == null ? '' : atual[k]).trim() !== '' && String(atual[k]) !== novos[k]);
    if (troca && !(await confirmar('A ficha já tem coisas preenchidas. Trocar pelos valores da criação?', 'Preencher'))) return;
    if (!nova) { window.__fichaAplicar({ ...atual, ...novos }, Object.keys(novos)); save(); }
    fechar();
    zerar();
    lembrar();
    showPage(0);
    status.textContent = 'Ficha preenchida pela Criação rápida';
  }

  // ---------- a página do livro aqui dentro ----------
  // o número impresso no rodapé quase nunca é o número da página no PDF (capa, sumário…): procura perto a página
  // que começa ou termina com o número impresso e guarda o achado
  const achadas = {};
  // a página do PDF com o número impresso n: o deslocamento (PDF − impresso) que mais aparece nas páginas em volta,
  // pelo número no começo ou no fim do texto da página ("Página 54" no fim é chamada pra outra página: não conta).
  // Sem nenhum número por perto, a página n mesmo.
  const textos = {};
  async function paginaNoPdf(b, n) {
    const L = LIVROS[b], memo = (achadas[b] = achadas[b] || {});
    if (memo[n]) return memo[n];
    if (!L || !L.local || !window.__livroTextoPag) return n;
    const tx = (textos[b] = textos[b] || {});
    const ler = async (i) => (tx[i] = tx[i] || window.__livroTextoPag(b, i).then((t) => t.split(' ')));
    try {
      const votos = new Map();
      const de = Math.max(1, n - 6), ate = Math.min(L.paginas || n + 20, n + 20);
      await Promise.all(Array.from({ length: ate - de + 1 }, (_, k) => de + k).map(async (i) => {
        const t = await ler(i), num = (x) => (/^\d{1,4}$/.test(x || '') ? +x : null);
        const ini = num(t[0]), fim = /^p?á?gina$/i.test(t[t.length - 2] || '') || /^ágina$/i.test(t[t.length - 2] || '') ? null : num(t[t.length - 1]);
        for (const v of new Set([ini, fim])) if (v != null && Math.abs(v - n) <= 20 && i - v >= -5 && i - v <= 40) votos.set(i - v, (votos.get(i - v) || 0) + 1 / (1 + Math.abs(v - n) / 4));
      }));
      let off = null, melhor = 0;
      for (const [o, p] of votos) if (p > melhor) { melhor = p; off = o; }
      const i = off == null ? n : n + off;
      return (memo[n] = i >= 1 && (!L.paginas || i <= L.paginas) ? i : n);
    } catch { return n; }
  }
  // só os livros com o PDF no aparelho; o padrão é o maior que o sistema conhece (o livro básico, quase sempre)
  const livrosComPdf = () => Object.keys(LIVROS).filter((id) => LIVROS[id].local);
  function livroEscolhido() {
    const ids = livrosComPdf();
    if (!ids.length) return null;
    let b = null;
    try { b = localStorage.getItem('sk-cria-livro'); } catch { /* ok */ }
    if (b && ids.includes(b)) return b;
    const doSistema = ids.filter((id) => SISTEMA.livros && SISTEMA.livros[id]), pag = (id) => LIVROS[id].paginas || 0;
    return (doSistema.length ? doSistema : ids).slice().sort((x, y) => pag(y) - pag(x))[0];
  }
  function verPagina(n, bt) {
    if (!livroBox) return;
    corpo.querySelectorAll('.sk-cria-ref.on').forEach((x) => x.classList.remove('on'));
    if (bt) bt.classList.add('on');
    visor(livroBox, n);
  }
  // a página n (impressa) do livro escolhido dentro de box, com troca de livro, anterior/próxima e "Abrir no leitor"
  async function visor(box, n) {
    const b = livroEscolhido();
    if (!b) {
      box.replaceChildren(h('p', { class: 'sk-cria-sem', text: `Pra ver a página ${n} aqui, adicione o PDF do livro na página 6 · Livros da ficha. O arquivo fica só no seu aparelho.` }));
      return;
    }
    const ids = livrosComPdf();
    const sel = ids.length > 1 ? h('select', { class: 'sk-cria-sel', 'aria-label': 'Livro' }, ids.map((id) => h('option', { value: id, selected: id === b || null, text: LIVROS[id].nome }))) : h('b', { text: LIVROS[b].nome });
    if (ids.length > 1) sel.addEventListener('change', () => { try { localStorage.setItem('sk-cria-livro', sel.value); } catch { /* ok */ } visor(box, n); });
    const img = h('img', { class: 'sk-cria-pag', alt: `Página ${n} do livro` });
    const info = h('span', { class: 'sk-cria-pinfo', text: 'Procurando a página…' });
    let atual = n;
    const mostrar = (p) => { atual = Math.max(1, Math.min(LIVROS[b].paginas || p, p)); info.textContent = `pág. ${atual} do PDF`; setLivroSrc(img, b, atual); };
    const ant = h('button', { type: 'button', class: 'sk-cria-st', 'aria-label': 'Página anterior', onclick: () => mostrar(atual - 1) }, icone('anterior'));
    const prox = h('button', { type: 'button', class: 'sk-cria-st', 'aria-label': 'Próxima página', onclick: () => mostrar(atual + 1) }, icone('proximo'));
    const leitor = h('button', { type: 'button', class: 'sk-cria-bt mini', onclick: () => { if (!window.__livroAbrir) return; fechar(true); window.__livroAbrir(b, atual); } }, icone('livro'), h('span', { text: 'Abrir no leitor' }));
    box.replaceChildren(h('div', { class: 'sk-cria-lbar' }, sel, ant, info, prox, leitor), img);
    mostrar(await paginaNoPdf(b, n));
  }

  // ---------- menu ----------
  $('#btn-criar').addEventListener('click', () => { if (fichaNova() && !retomar) zerar(); abrir(); });
  // uma tabela do livro (página impressa e qual tabela dela), lida do PDF da pessoa; null sem o livro ou se não achou.
  // A Comunidade usa pras lesões críticas no Dano.
  async function tabelaDoLivro(pag, tab = 0) {
    if (!livroEscolhido()) return null;
    await lerDoLivro([{ pag }]);
    for (let i = 0; i < 150 && tabelaDe({ pag, tab }) === 'lendo'; i++) await new Promise((ok) => setTimeout(ok, 100)); // outro pedido lendo a mesma página
    const t = tabelaDe({ pag, tab });
    return t && typeof t === 'object' ? t : null;
  }
  window.__criacaoRapida = { abrir, fechar, pintar, estado: () => est, paginaNoPdf, livroEscolhido, dados, tabelaDoLivro };
})();
/* ================= impressão: materializa todas as páginas ================= */
// as cores da caneta das anotações são claras (o terminal é escuro): no papel, escurecem até dar pra ler no branco
function corNoPapel(cor) {
  let c = (cor.match(/^rgba?\(([^)]+)\)/) || [, ''])[1].split(/[\s,/]+/).slice(0, 3).map(Number);
  if (c.length < 3 || c.some(Number.isNaN)) return cor;
  const luz = () => { const [r, g, b] = c.map((n) => { n /= 255; return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  while (1.05 / (luz() + 0.05) < 4.5) c = c.map((n) => n * 0.92);
  return `rgb(${c.map(Math.round).join(', ')})`;
}
function buildPrintPages() {
  const root = el('div'); root.id = 'print-root';
  const notes = window.__notesPages ? window.__notesPages() : [];
  const boards = window.__boardPages ? window.__boardPages() : [];

  notes.forEach((pg, i) => {
    const sc = el('div', 'scaler print-pg');
    const sheet = el('section', 'sheet p4');
    const cab = el('div', 'phead'); cab.textContent = (notes.length > 1 ? `Anotações (${i + 1}/${notes.length})` : 'Anotações') + (pg.title ? ` — ${pg.title}` : '');
    sheet.append(cab);
    const pad2 = el('div', 'notepad');
    const ed = el('div', 'npedit');
    ed.innerHTML = notaLimpa(pg.html);
    ed.querySelectorAll('[style]').forEach((e) => { if (e.style.color) e.style.color = corNoPapel(e.style.color); });
    // a folha tem 1878 de largura por dentro da moldura; as margens do papel são as do .npedit (22)
    const med = { larg: 1878, gut: 22, dir: 22, lista: ed.querySelector('li') ? 32 : 0 }, fotos = (pg.imgs || []).map((im) => ({ ...im, ...lugarDaImagem(im, med) }));
    pad2.append(...vaosDasImagens(fotos.map((im) => ({ ...im, h: im.w * (im.prop || 1) })), med, 200), ed);
    for (const im of fotos) {
      const w = el('div', 'bimg');
      const img = el('img'); img.src = im.src; img.alt = '';
      w.append(img);
      w.style.left = `${im.x}px`; w.style.top = `${im.y}px`; w.style.width = `${im.w}px`;
      pad2.append(w);
    }
    sheet.append(pad2); sc.append(sheet); root.append(sc);
  });

  boards.forEach((pg, i) => {
    const sc = el('div', 'scaler print-pg');
    const sheet = el('section', 'sheet p5');
    const cab = el('div', 'phead'); cab.textContent = (boards.length > 1 ? `Quadro Livre (${i + 1}/${boards.length})` : 'Quadro Livre') + (pg.title ? ` — ${pg.title}` : '');
    sheet.append(cab);
    // a folha tem 1860 × 840; o quadro que cresce (mundo) entra inteiro, reduzido pra caber; as páginas de antes
    // (quadro nunca aberto) têm esse tamanho mesmo
    const bd = el('div', 'board');
    bd.dataset.fundo = pg.fundo || 'branco';
    bd.style.cssText = 'flex:none;width:1860px;height:840px;-webkit-print-color-adjust:exact;print-color-adjust:exact';
    let alvo = bd;
    if (pg.mundo) {
      alvo = el('div');
      alvo.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;transform-origin:0 0';
      bd.append(alvo);
      for (const [k, src] of Object.entries(pg.tiles || {})) {
        const [cx, cy] = k.split(',').map(Number), im = el('img');
        im.src = src; im.alt = '';
        im.style.cssText = `position:absolute;left:${cx * pg.T}px;top:${cy * pg.T}px;width:${pg.T}px;height:${pg.T}px`;
        alvo.append(im);
      }
    }
    if (pg.draw) {
      const im = el('img'); im.src = pg.draw; im.alt = '';
      im.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
      bd.append(im);
    }
    const centros = {};
    for (const it of (pg.items || [])) {
      const w = el('div', it.t === 'txt' ? `bimg btxt${it.nota ? ' nota' : ''}` : it.t === 'ping' ? 'bimg bping' : 'bimg');
      if (it.t === 'txt') {
        const ed2 = el('div', 'bedit');
        const [tit] = (it.text || '').split('\n', 1); // o título da nota vai até o primeiro Enter
        if (it.nota) { const t = el('span', 'btit'); t.textContent = tit; ed2.append(t, (it.text || '').slice(tit.length)); } else ed2.innerText = it.text || '';
        if (it.color && !it.nota) ed2.style.color = it.color;
        w.append(ed2);
      } else if (it.t === 'ping') {
        w.innerHTML = `<i class="qd-ping-alvo"></i><b>PING ${String(it.n || '').replace(/[^\w-]/g, '')}</b>`;
      } else {
        const img = el('img'); img.src = it.src; img.alt = '';
        w.append(img);
      }
      w.style.left = `${it.x}px`; w.style.top = `${it.y}px`;
      if (it.w && it.t !== 'ping') w.style.width = `${it.w}px`;
      alvo.append(w);
      if (it.id) centros[it.id] = w;
    }
    // o mundo: mede o que tem (pedaços e coisas) e reduz pra caber na folha
    if (pg.mundo) {
      requestAnimationFrame(() => {
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (const w of alvo.children) { if (!(w instanceof HTMLElement)) continue; x0 = Math.min(x0, w.offsetLeft); y0 = Math.min(y0, w.offsetTop); x1 = Math.max(x1, w.offsetLeft + w.offsetWidth); y1 = Math.max(y1, w.offsetTop + w.offsetHeight); }
        if (x0 === Infinity) return;
        const m = 20, e = Math.min(1, (1860 - 2 * m) / (x1 - x0), (840 - 2 * m) / (y1 - y0));
        alvo.style.transform = `translate(${m - x0 * e}px,${m - y0 * e}px) scale(${e})`;
      });
    }
    // os links, como linhas retas entre os centros (medidos depois de as coisas entrarem na página)
    if ((pg.links || []).length) {
      const NS = 'http://www.w3.org/2000/svg', sv = document.createElementNS(NS, 'svg');
      sv.setAttribute('viewBox', '0 0 1860 840');
      sv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:visible';
      if (pg.mundo) { sv.style.cssText = 'position:absolute;left:0;top:0;width:1px;height:1px;pointer-events:none;overflow:visible'; sv.removeAttribute('viewBox'); }
      alvo.prepend(sv);
      requestAnimationFrame(() => {
        const c = (w) => ({ x: w.offsetLeft + w.offsetWidth / 2, y: w.offsetTop + w.offsetHeight / 2 });
        for (const l of pg.links) {
          const a = centros[l.a], b = centros[l.b];
          if (!a || !b) continue;
          const p = c(a), q = c(b), ln = document.createElementNS(NS, 'line');
          ln.setAttribute('x1', p.x); ln.setAttribute('y1', p.y); ln.setAttribute('x2', q.x); ln.setAttribute('y2', q.y);
          ln.setAttribute('stroke', '#4de1ff'); ln.setAttribute('stroke-width', '3'); ln.setAttribute('stroke-dasharray', '14 9');
          sv.append(ln);
        }
      });
    }
    sheet.append(bd); sc.append(sheet); root.append(sc);
  });

  document.body.append(root);
  document.body.classList.add('pm');
}

window.addEventListener('beforeprint', () => { if (!$('#print-root')) buildPrintPages(); });
window.addEventListener('afterprint', () => { $('#print-root')?.remove(); document.body.classList.remove('pm'); });

// PWA


