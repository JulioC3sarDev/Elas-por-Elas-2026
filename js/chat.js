const SUGESTOES = ['Brisa', 'Margarida', 'Lótus', 'Hortênsia', 'Camélia', 'Íris', 'Dália', 'Gardênia', 'Acácia', 'Magnólia'];

const RESPOSTAS = [
  'Obrigada por dividir isso com a gente 💜',
  'Estou com você. Leva o tempo que precisar.',
  'Você foi muito forte em falar sobre isso.',
  'Passei por algo parecido. Fica mais leve com o tempo, prometo.',
  'Você não está sozinha nessa.',
];

const USAR_API_RODAS = BACKEND_CONECTADO && !MODO_TESTE;

const telaEntrada = document.querySelector('.js-join');
const formEntrada = document.querySelector('.js-join-form');
const inputApelido = document.getElementById('apelido');
const checkConcordo = document.getElementById('concordo');
const boxSugestoes = document.querySelector('.js-suggest');

const app = document.querySelector('.js-app');
const listaSalas = document.querySelector('.js-rooms');
const listaMsgs = document.querySelector('.js-messages');
const tituloSala = document.querySelector('.js-room-title');
const descSala = document.querySelector('.js-room-desc');
const digitando = document.querySelector('.js-typing');
const nomeDigitando = document.querySelector('.js-typing-name');
const alerta = document.querySelector('.js-alert');
const composer = document.querySelector('.js-composer');
const campoMsg = document.getElementById('mensagem');
const dialogRegras = document.querySelector('.js-rules-dialog');

let apelido = '';
let salaAtual = 'acolhimento';
let intervaloAtualizacao = null;
let sincronizando = false;
let rodas = USAR_API_RODAS ? Object.create(null) : RODAS;
const minhasMensagensIds = new Set();
const apoiadasIds = new Set();
const ocultadasIds = new Set();

const escapar = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));
const formatarHora = (iso) => {
  const data = iso ? new Date(iso) : new Date();
  return Number.isNaN(data.getTime())
    ? new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
    : data.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
};

const CORES = ['#7B4FC4', '#2E7D5B', '#C2185B', '#B9553F', '#2F6FB0', '#8E44AD'];
function corDe(nome) {
  let h = 0;
  for (const ch of String(nome || '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return CORES[h % CORES.length];
}

const DADOS_PESSOAIS = [
  /\(?\b\d{2}\)?\s?9?\d{4}[-\s]?\d{4}\b/,
  /[^\s@]+@[^\s@]+\.[^\s@]+/,
  /\b(rua|r\.|av\.?|avenida|travessa|tv\.|estrada|rodovia)\s+\S+/i,
  /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/,
];
const RISCO_VIDA = /(me matar|suic[ií]d|tirar (a )?minha vida|n[aã]o quero mais viver|acabar com tudo|me machucar)/i;
const PERIGO_AGORA = /(estou em perigo|ele est[aá] aqui|vai me bater|me amea[cç]ou agora|socorro)/i;

function mostrarAlerta(html, tipo = 'aviso') {
  alerta.className = `chat-alert js-alert chat-alert--${tipo}`;
  alerta.innerHTML = `${html}<button type="button" class="chat-alert__close" aria-label="Fechar aviso">×</button>`;
  alerta.hidden = false;
}
alerta.addEventListener('click', (e) => {
  if (e.target.closest('.chat-alert__close')) alerta.hidden = true;
});

function sugerirApelidos() {
  boxSugestoes.innerHTML = '';
  [...SUGESTOES].sort(() => Math.random() - 0.5).slice(0, 5).forEach((nome) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chat-suggest__item';
    b.textContent = nome;
    b.addEventListener('click', () => {
      inputApelido.value = nome;
      document.getElementById('apelido-erro').textContent = '';
      inputApelido.removeAttribute('aria-invalid');
    });
    boxSugestoes.appendChild(b);
  });
}
sugerirApelidos();

function adaptarMensagemApi(m) {
  return {
    id: m.id,
    autora: m.autora,
    mod: Boolean(m.moderacao),
    texto: m.texto,
    apoios: Number(m.apoios || 0),
    sinalRisco: m.sinalRisco || null,
    hora: formatarHora(m.criadoEm),
    minha: minhasMensagensIds.has(m.id),
  };
}

async function sincronizarRodasApi({ silencioso = false } = {}) {
  if (!USAR_API_RODAS || sincronizando) return;
  sincronizando = true;
  try {
    const lista = await listarRodasApi();
    const atualizadas = Object.create(null);
    lista.forEach((r) => {
      atualizadas[r.slug] = {
        nome: r.nome,
        desc: r.descricao,
        cor: /^#[0-9a-f]{6}$/i.test(r.corHex) ? r.corHex : '#7B4FC4',
        online: null,
        mensagens: (r.mensagens || []).map(adaptarMensagemApi),
      };
    });
    rodas = atualizadas;
    if (!rodas[salaAtual]) salaAtual = lista[0]?.slug;
    renderizarSalaAtual({ manterPosicao: silencioso });
  } catch (erro) {
    if (!silencioso) {
      mostrarAlerta(`<strong>Servidor indisponível no momento.</strong> ${escapar(erro.message)}`, 'urgente');
    }
  } finally {
    sincronizando = false;
  }
}

formEntrada.addEventListener('submit', async (e) => {
  e.preventDefault();
  const valor = inputApelido.value.trim();
  let ok = true;

  const erroApelido = document.getElementById('apelido-erro');
  if (valor.length < 2) {
    erroApelido.textContent = 'Escolha um apelido com pelo menos 2 letras.';
    ok = false;
  } else if (DADOS_PESSOAIS.some((r) => r.test(valor)) || /\d{4,}/.test(valor)) {
    erroApelido.textContent = 'O apelido não pode ter telefone, e-mail ou números longos.';
    ok = false;
  } else if (APELIDOS.some((n) => n.toLowerCase() === valor.toLowerCase()) || /modera/i.test(valor)) {
    erroApelido.textContent = 'Esse apelido já está em uso na roda. Escolha outro.';
    ok = false;
  } else {
    erroApelido.textContent = '';
  }
  inputApelido.setAttribute('aria-invalid', erroApelido.textContent ? 'true' : 'false');

  const erroConcordo = document.getElementById('concordo-erro');
  erroConcordo.textContent = checkConcordo.checked ? '' : 'Para entrar, confirme que leu os combinados.';
  if (!checkConcordo.checked) ok = false;

  if (!ok) {
    (erroApelido.textContent ? inputApelido : checkConcordo).focus();
    return;
  }

  apelido = valor;
  document.querySelector('.js-me').textContent = apelido;
  telaEntrada.hidden = true;
  app.hidden = false;
  desenharSalas();
  if (USAR_API_RODAS) {
    await sincronizarRodasApi();
    if (intervaloAtualizacao) clearInterval(intervaloAtualizacao);
    intervaloAtualizacao = setInterval(() => sincronizarRodasApi({ silencioso: true }), 4000);
  } else {
    abrirSala('acolhimento');
  }
  campoMsg.focus();
});

function desenharSalas() {
  listaSalas.innerHTML = Object.entries(rodas).map(([id, s]) => `
    <li>
      <button type="button" class="chat-room${id === salaAtual ? ' is-active' : ''}" data-sala="${escapar(id)}" style="--room:${s.cor}"
              ${id === salaAtual ? 'aria-current="true"' : ''}>
        <span class="chat-room__dot"></span>
        <span class="chat-room__body">
          <strong>${escapar(s.nome)}</strong>
          ${s.online ? `<small>${s.online} online</small>` : ''}
        </span>
      </button>
    </li>`).join('');
}

listaSalas.addEventListener('click', (e) => {
  const b = e.target.closest('.chat-room');
  if (b) abrirSala(b.dataset.sala);
});

function renderizarSalaAtual({ manterPosicao = false } = {}) {
  const sala = rodas[salaAtual];
  if (!sala) {
    desenharSalas();
    tituloSala.textContent = 'Nenhuma roda disponível';
    descSala.textContent = '';
    listaMsgs.replaceChildren();
    return;
  }
  const noFim = listaMsgs.scrollHeight - listaMsgs.scrollTop - listaMsgs.clientHeight < 60;
  tituloSala.textContent = sala.nome;
  descSala.textContent = sala.desc;
  desenharSalas();
  listaMsgs.innerHTML = '';
  sala.mensagens.forEach((m) => adicionarMensagem(m, false));
  if (!manterPosicao || noFim) rolarParaFim();
}

function abrirSala(id) {
  salaAtual = id;
  alerta.hidden = true;
  renderizarSalaAtual({ manterPosicao: false });
}

function adicionarMensagem(m, guardar = true) {
  if (guardar) rodas[salaAtual].mensagens.push(m);
  const minha = Boolean(m.minha);
  const li = document.createElement('li');
  li.className = `chat-msg${minha ? ' chat-msg--me' : ''}${m.mod ? ' chat-msg--mod' : ''}`;
  if (m.id) li.dataset.msgId = m.id;

  if (m.id && ocultadasIds.has(m.id)) {
    li.innerHTML = '<div class="chat-msg__bubble"><p class="chat-msg__hidden">Mensagem ocultada para você. A moderação vai revisar.</p></div>';
    listaMsgs.appendChild(li);
    return;
  }

  const cor = m.mod ? '#4A1D7E' : corDe(m.autora);
  const jaApoiou = Boolean(m.id && apoiadasIds.has(m.id));
  const contApoio = Number(m.apoios || 0);
  const rotuloApoio = jaApoiou
    ? `💜 Apoiado${contApoio > 0 ? ` (${contApoio})` : ''}`
    : `💜 Apoiar${contApoio > 0 ? ` (${contApoio})` : ''}`;

  li.innerHTML = `
    <span class="chat-msg__avatar" style="--av:${cor}" aria-hidden="true">${m.mod ? '★' : escapar(m.autora[0].toUpperCase())}</span>
    <div class="chat-msg__bubble">
      <span class="chat-msg__name">${m.mod ? 'Moderação Elas por Elas' : escapar(minha ? `${m.autora} (você)` : m.autora)}</span>
      <p>${escapar(m.texto)}</p>
      <span class="chat-msg__meta">
        <time>${m.hora || formatarHora()}</time>
        ${!minha && !m.mod ? `
          <button type="button" class="chat-msg__act js-support" data-id="${escapar(m.id || '')}" aria-pressed="${jaApoiou}">${rotuloApoio}</button>
          <button type="button" class="chat-msg__act js-report" data-id="${escapar(m.id || '')}">Denunciar</button>` : ''}
      </span>
    </div>`;
  listaMsgs.appendChild(li);
  if (!m.hora) m.hora = li.querySelector('time').textContent;
}

function rolarParaFim() {
  listaMsgs.scrollTop = listaMsgs.scrollHeight;
}

listaMsgs.addEventListener('click', async (e) => {
  const apoio = e.target.closest('.js-support');
  if (apoio) {
    const id = apoio.dataset.id;
    if (USAR_API_RODAS && id) {
      if (apoiadasIds.has(id)) return;
      apoio.disabled = true;
      try {
        const atualizada = await apoiarMensagemRodaApi(id);
        apoiadasIds.add(id);
        apoio.setAttribute('aria-pressed', 'true');
        apoio.textContent = `💜 Apoiado (${atualizada.apoios})`;
      } catch (erro) {
        mostrarAlerta(`<strong>Não foi possível registrar o apoio.</strong> ${escapar(erro.message)}`);
      } finally {
        apoio.disabled = false;
      }
      return;
    }
    const ativo = apoio.getAttribute('aria-pressed') === 'true';
    apoio.setAttribute('aria-pressed', !ativo);
    apoio.textContent = ativo ? '💜 Apoiar' : '💜 Apoiado';
  }

  const den = e.target.closest('.js-report');
  if (den) {
    const id = den.dataset.id;
    const bolha = den.closest('.chat-msg__bubble');
    if (USAR_API_RODAS && id) {
      den.disabled = true;
      try {
        await denunciarMensagemRodaApi(id, 'Violação dos combinados da roda');
        ocultadasIds.add(id);
        bolha.innerHTML = '<p class="chat-msg__hidden">Mensagem ocultada para você e enviada para revisão da moderação.</p>';
      } catch (erro) {
        den.disabled = false;
        mostrarAlerta(`<strong>Não foi possível enviar a denúncia.</strong> ${escapar(erro.message)}`, 'urgente');
      }
      return;
    }
    bolha.innerHTML = '<p class="chat-msg__hidden">Mensagem ocultada para você. A moderação vai revisar.</p>';
  }
});

document.querySelector('.js-quick').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (b) enviar(b.textContent);
});

campoMsg.addEventListener('input', () => {
  campoMsg.style.height = 'auto';
  campoMsg.style.height = `${Math.min(campoMsg.scrollHeight, 140)}px`;
});
campoMsg.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    composer.requestSubmit();
  }
});

composer.addEventListener('submit', (e) => {
  e.preventDefault();
  enviar(campoMsg.value);
});

function mostrarAlertaRisco(sinal) {
  if (sinal === 'PERIGO_AGORA') {
    mostrarAlerta('<strong>Se você está em perigo agora, ligue <a href="tel:190">190</a>.</strong> Se puder, use a Saída rápida no canto da tela.', 'urgente');
  } else if (sinal === 'RISCO_VIDA') {
    mostrarAlerta('<strong>Você não precisa passar por isso sozinha.</strong> Ligue <a href="tel:188">188</a> (CVV), 24h e gratuito. Em perigo, ligue <a href="tel:190">190</a>.', 'urgente');
  }
}

async function enviar(textoBruto) {
  const texto = textoBruto.trim();
  if (!texto) return;

  if (DADOS_PESSOAIS.some((r) => r.test(texto))) {
    mostrarAlerta('<strong>Por segurança, não envie telefone, e-mail, CPF ou endereço na roda.</strong> Edite a mensagem e tente de novo.');
    campoMsg.focus();
    return;
  }

  if (USAR_API_RODAS) {
    const botaoEnviar = composer.querySelector('button[type="submit"]');
    const slug = salaAtual;
    if (botaoEnviar.disabled || !rodas[slug]) return;
    botaoEnviar.disabled = true;
    try {
      const resp = await publicarMensagemRodaApi(slug, apelido, texto);
      if (resp.mensagem?.id) minhasMensagensIds.add(resp.mensagem.id);
      if (rodas[slug]) {
        const mensagens = new Map(rodas[slug].mensagens.map((m) => [m.id, m]));
        [resp.mensagem, resp.respostaAutomatica].filter(Boolean).forEach((m) => {
          mensagens.set(m.id, adaptarMensagemApi(m));
        });
        rodas[slug].mensagens = [...mensagens.values()];
      }
      if (slug === salaAtual) renderizarSalaAtual();
      campoMsg.value = '';
      campoMsg.style.height = 'auto';
      alerta.hidden = true;
      if (resp.sinalRisco) mostrarAlertaRisco(resp.sinalRisco);
      rolarParaFim();
    } catch (erro) {
      mostrarAlerta(`<strong>Mensagem não enviada.</strong> ${escapar(erro.message)}`, 'urgente');
    } finally {
      botaoEnviar.disabled = false;
    }
    return;
  }

  adicionarMensagem({ autora: apelido, texto, minha: true });
  campoMsg.value = '';
  campoMsg.style.height = 'auto';
  alerta.hidden = true;
  rolarParaFim();

  if (PERIGO_AGORA.test(texto)) {
    mostrarAlertaRisco('PERIGO_AGORA');
    responder('Moderação', 'Estamos aqui com você. Se estiver em perigo agora, ligue 190. Sua segurança vem primeiro.', true);
    return;
  }
  if (RISCO_VIDA.test(texto)) {
    mostrarAlertaRisco('RISCO_VIDA');
    responder('Moderação', 'Obrigada por confiar na roda. O que você sente importa. Por favor, ligue 188 (CVV) agora: é gratuito e funciona 24h. Estamos aqui.', true);
    return;
  }

  if (!MODO_TESTE) return;
  const quem = APELIDOS[Math.floor(Math.random() * APELIDOS.length)];
  const fala = RESPOSTAS[Math.floor(Math.random() * RESPOSTAS.length)];
  responder(quem, fala, false);
}

function responder(autora, texto, mod) {
  const sala = salaAtual;
  nomeDigitando.textContent = mod ? 'A moderação' : autora;
  digitando.hidden = false;
  setTimeout(() => {
    digitando.hidden = true;
    if (salaAtual !== sala) { rodas[sala].mensagens.push({ autora, texto, mod, hora: formatarHora() }); return; }
    adicionarMensagem({ autora, texto, mod });
    rolarParaFim();
  }, mod ? 900 : 1600);
}

document.querySelector('.js-open-rules').addEventListener('click', () => dialogRegras.showModal());
dialogRegras.addEventListener('click', (e) => {
  if (e.target.closest('.js-close-rules') || e.target === dialogRegras) dialogRegras.close();
});

document.querySelector('.js-leave').addEventListener('click', () => {
  if (intervaloAtualizacao) clearInterval(intervaloAtualizacao);
  window.location.replace('inicio.html');
});
