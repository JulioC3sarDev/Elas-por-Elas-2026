const CENTRO_PERNAMBUCO = [-8.0476, -34.8770];

const $ = (sel) => document.querySelector(sel);
const normalizar = (t) => (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const escapar = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));
const iniciais = (n) => {
  const p = (n || '').trim().split(/\s+/).filter(Boolean);
  if (!p.length) return 'AD';
  return (p[0][0] + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
};

const dialog = $('.js-dialog');
const dialogBody = $('.js-dialog-body');
function abrirJanela(html) {
  dialogBody.innerHTML = `<button type="button" class="vol-dialog__close js-close" aria-label="Fechar">×</button>${html}`;
  dialog.showModal();
}
dialog.addEventListener('click', (e) => {
  if (e.target.closest('.js-close') || e.target === dialog) dialog.close();
});

let unidades = [];
let tiposServico = [];
let mapaPicker = null;
let marcadorPicker = null;

function mostrarAviso(html, erro = true) {
  const box = $('.js-adm-notice');
  box.hidden = false;
  box.className = `pn-status ${erro ? 'pn-status--wait' : 'pn-status--ok'} adm-notice js-adm-notice`;
  box.innerHTML = html;
}

function esconderAviso() {
  $('.js-adm-notice').hidden = true;
}

const ABAS = ['pontos', 'cadastrar'];
function mostrarAba() {
  const hash = location.hash.slice(1);
  const aba = ABAS.includes(hash) ? hash : 'pontos';
  ABAS.forEach((a) => { document.getElementById(`tab-${a}`).hidden = a !== aba; });
  document.querySelectorAll('.pn-nav__link[data-tab]').forEach((l) => {
    const ativo = l.dataset.tab === aba;
    l.classList.toggle('is-active', ativo);
    if (ativo) l.setAttribute('aria-current', 'page'); else l.removeAttribute('aria-current');
  });
  if (aba === 'cadastrar') {
    iniciarMapaPicker();
    setTimeout(() => { if (mapaPicker) mapaPicker.invalidateSize(); }, 60);
  }
  window.scrollTo({ top: 0 });
}
window.addEventListener('hashchange', mostrarAba);

function iniciarMapaPicker() {
  if (mapaPicker || typeof L === 'undefined') return;
  mapaPicker = L.map('adm-mapa-picker', { zoomControl: true, scrollWheelZoom: true }).setView(CENTRO_PERNAMBUCO, 12);
  L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', {
    maxZoom: 19,
    attribution: 'Tiles &copy; <a href="https://www.esri.com/">Esri</a>, HERE, Garmin, OpenStreetMap contributors',
  }).addTo(mapaPicker);

  mapaPicker.on('click', (e) => {
    definirPin(e.latlng.lat, e.latlng.lng, false);
  });
}

function definirPin(lat, lng, centralizar = true) {
  const latNum = Number(lat);
  const lngNum = Number(lng);
  if (Number.isNaN(latNum) || Number.isNaN(lngNum)) return;

  $('#u-lat').value = latNum.toFixed(6);
  $('#u-lng').value = lngNum.toFixed(6);
  $('#u-coords-erro').textContent = '';

  iniciarMapaPicker();
  if (!mapaPicker) return;

  if (!marcadorPicker) {
    marcadorPicker = L.marker([latNum, lngNum], { draggable: true }).addTo(mapaPicker);
    marcadorPicker.on('dragend', () => {
      const pos = marcadorPicker.getLatLng();
      $('#u-lat').value = pos.lat.toFixed(6);
      $('#u-lng').value = pos.lng.toFixed(6);
    });
  } else {
    marcadorPicker.setLatLng([latNum, lngNum]);
  }
  if (centralizar) mapaPicker.setView([latNum, lngNum], 15);
}

function limparPin() {
  $('#u-lat').value = '';
  $('#u-lng').value = '';
  $('#u-coords-erro').textContent = '';
  if (marcadorPicker) {
    marcadorPicker.remove();
    marcadorPicker = null;
  }
}

function preencherOpcoesEstaticas() {
  const selCatForm = $('#u-categoria');
  const selCatFiltro = $('#adm-cat-filtro');
  Object.entries(CATEGORIAS_POSTO).forEach(([cat, { nome }]) => {
    selCatForm.add(new Option(nome, cat));
    selCatFiltro.add(new Option(nome, cat));
  });

  const listaCidades = $('#adm-lista-cidades');
  Object.keys(BAIRROS).forEach((cidade) => listaCidades.appendChild(new Option(cidade)));

  $('.js-adm-modes').innerHTML = Object.entries(MODALIDADES)
    .map(([v, nome]) => `<label class="fs-chip"><input type="checkbox" name="modalidades" value="${v}"${v === 'PRESENCIAL' || v === 'TELEFONE' ? ' checked' : ''}><span>${nome}</span></label>`)
    .join('');
}

function atualizarDatalistBairros(cidade) {
  const listaBairros = $('#adm-lista-bairros');
  listaBairros.innerHTML = '';
  (BAIRROS[cidade] || []).forEach((b) => listaBairros.appendChild(new Option(b)));
}

function renderizarTiposServico() {
  $('.js-adm-services').innerHTML = tiposServico.map((ts) => `
    <label class="check">
      <input type="checkbox" name="tipoServicoIds" value="${escapar(ts.id)}">
      <span>${escapar(ts.nome)}</span>
    </label>`).join('');
}

function atualizarEstatisticas() {
  $('.js-adm-count').textContent = unidades.length || '';
  $('.js-stat-total').textContent = unidades.length;
  $('.js-stat-mapa').textContent = unidades.filter((u) => u.latitude != null && u.longitude != null).length;
  $('.js-stat-cidades').textContent = new Set(unidades.map((u) => (u.cidade || '').trim()).filter(Boolean)).size;
}

function renderizarLista() {
  const termo = normalizar($('#adm-busca').value);
  const catFiltro = $('#adm-cat-filtro').value;

  const filtradas = unidades.filter((u) => {
    const cat = u.categoria && CATEGORIAS_POSTO[u.categoria] ? u.categoria : 'CENTRO_REFERENCIA';
    return (!catFiltro || cat === catFiltro)
      && (!termo || normalizar(`${u.nome} ${u.bairro} ${u.cidade} ${u.endereco}`).includes(termo));
  });

  const ul = $('.js-adm-list');
  if (!filtradas.length) {
    ul.innerHTML = `<li class="pn-empty">${unidades.length ? 'Nenhum ponto encontrado com esse filtro.' : 'Nenhum ponto de apoio cadastrado ainda. Clique em "+ Novo ponto de apoio" para começar.'}</li>`;
    return;
  }

  ul.innerHTML = filtradas.map((u) => {
    const catInfo = CATEGORIAS_POSTO[u.categoria] || CATEGORIAS_POSTO.CENTRO_REFERENCIA;
    const temMapa = u.latitude != null && u.longitude != null;
    const tags = (u.servicos || []).map((s) => `<li>${escapar(s.nome)}</li>`).join('');
    return `
      <li class="adm-item">
        <div class="adm-item__head">
          <span class="adm-item__cat" style="--pin:${catInfo.cor}">${escapar(catInfo.nome)}</span>
          <span class="adm-item__geo${temMapa ? ' is-ok' : ''}">
            ${temMapa ? `No mapa (${Number(u.latitude).toFixed(4)}, ${Number(u.longitude).toFixed(4)})` : 'Sem coordenadas no mapa'}
          </span>
        </div>
        <h2 class="adm-item__title">${escapar(u.nome)}</h2>
        <p class="adm-item__meta">
          ${escapar(u.endereco || 'Endereço não informado')}${u.bairro ? ` · ${escapar(u.bairro)}` : ''} · <strong>${escapar(u.cidade)}</strong>
        </p>
        <p class="adm-item__meta">
          ${u.telefone ? `Tel.: ${escapar(u.telefone)} · ` : ''}${escapar(u.horarioFuncionamento || 'Horário não informado')}
        </p>
        ${tags ? `<ul class="result-card__tags adm-item__tags">${tags}</ul>` : ''}
        <div class="adm-item__actions">
          <button type="button" class="btn btn--outline adm-btn" data-editar="${escapar(u.id)}">Editar</button>
          <button type="button" class="pn-danger adm-btn-del" data-excluir="${escapar(u.id)}">Excluir</button>
        </div>
      </li>`;
  }).join('');
}

function resetarFormulario() {
  const form = $('.js-unidade-form');
  form.reset();
  $('#u-id').value = '';
  $('.js-form-titulo').textContent = 'Cadastrar ponto de apoio';
  $('.js-submit-unidade').textContent = 'Cadastrar ponto de apoio';
  $('.js-cancelar-edicao').hidden = true;
  $('.js-adm-status').textContent = '';
  form.querySelectorAll('.field__error').forEach((el) => { el.textContent = ''; });
  form.querySelectorAll('[aria-invalid]').forEach((el) => el.removeAttribute('aria-invalid'));
  form.querySelectorAll('[name="modalidades"]').forEach((c) => {
    c.checked = c.value === 'PRESENCIAL' || c.value === 'TELEFONE';
  });
  form.querySelectorAll('[name="tipoServicoIds"]').forEach((c) => { c.checked = false; });
  limparPin();
}

function preencherEdicao(unidade) {
  resetarFormulario();
  $('#u-id').value = unidade.id;
  $('#u-nome').value = unidade.nome || '';
  $('#u-categoria').value = unidade.categoria && CATEGORIAS_POSTO[unidade.categoria] ? unidade.categoria : 'CENTRO_REFERENCIA';
  $('#u-horario').value = unidade.horarioFuncionamento || '';
  $('#u-descricao').value = unidade.descricao || '';
  $('#u-cidade').value = unidade.cidade || '';
  atualizarDatalistBairros(unidade.cidade || '');
  $('#u-bairro').value = unidade.bairro || '';
  $('#u-endereco').value = unidade.endereco || '';
  $('#u-telefone').value = unidade.telefone || '';
  $('#u-site').value = unidade.site || '';

  const mods = new Set(unidade.modalidades || []);
  document.querySelectorAll('[name="modalidades"]').forEach((c) => { c.checked = mods.has(c.value); });

  const srvIds = new Set((unidade.servicos || []).map((s) => s.id));
  document.querySelectorAll('[name="tipoServicoIds"]').forEach((c) => { c.checked = srvIds.has(c.value); });

  $('.js-form-titulo').textContent = 'Editar ponto de apoio';
  $('.js-submit-unidade').textContent = 'Salvar alterações';
  $('.js-cancelar-edicao').hidden = false;

  location.hash = '#cadastrar';
  mostrarAba();
  if (unidade.latitude != null && unidade.longitude != null) {
    setTimeout(() => definirPin(unidade.latitude, unidade.longitude, true), 80);
  }
}

async function recarregarUnidades() {
  unidades = await listarUnidades();
  unidades.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  atualizarEstatisticas();
  renderizarLista();
}

function validarFormulario() {
  let ok = true;
  const nome = $('#u-nome');
  const cidade = $('#u-cidade');
  const categoria = $('#u-categoria');
  const latStr = $('#u-lat').value.trim();
  const lngStr = $('#u-lng').value.trim();

  const marcar = (input, idErro, msg) => {
    $(`#${idErro}`).textContent = msg;
    if (msg) {
      input.setAttribute('aria-invalid', 'true');
      if (ok) input.focus();
      ok = false;
    } else {
      input.removeAttribute('aria-invalid');
    }
  };

  marcar(nome, 'u-nome-erro', nome.value.trim().length < 3 ? 'Informe o nome do ponto de apoio.' : '');
  marcar(categoria, 'u-categoria-erro', !categoria.value ? 'Escolha uma categoria.' : '');
  marcar(cidade, 'u-cidade-erro', !cidade.value.trim() ? 'Informe o município.' : '');

  let erroCoords = '';
  if ((latStr && !lngStr) || (!latStr && lngStr)) {
    erroCoords = 'Informe tanto a latitude quanto a longitude, ou deixe ambas vazias.';
  } else if (latStr && lngStr) {
    const lat = Number(latStr);
    const lng = Number(lngStr);
    if (Number.isNaN(lat) || lat < -90 || lat > 90 || Number.isNaN(lng) || lng < -180 || lng > 180) {
      erroCoords = 'Coordenadas inválidas. Latitude deve estar entre -90 e 90 e longitude entre -180 e 180.';
    }
  }
  $('#u-coords-erro').textContent = erroCoords;
  if (erroCoords) ok = false;

  return ok;
}

function montarPayload() {
  const form = $('.js-unidade-form');
  const latStr = $('#u-lat').value.trim();
  const lngStr = $('#u-lng').value.trim();
  const textoOuNulo = (id) => {
    const v = $(id).value.trim();
    return v || null;
  };
  return {
    nome: $('#u-nome').value.trim(),
    descricao: textoOuNulo('#u-descricao'),
    cidade: $('#u-cidade').value.trim(),
    bairro: textoOuNulo('#u-bairro'),
    endereco: textoOuNulo('#u-endereco'),
    telefone: textoOuNulo('#u-telefone'),
    site: textoOuNulo('#u-site'),
    tipoServicoIds: [...form.querySelectorAll('[name="tipoServicoIds"]:checked')].map((c) => c.value),
    categoria: textoOuNulo('#u-categoria'),
    horarioFuncionamento: textoOuNulo('#u-horario'),
    modalidades: [...form.querySelectorAll('[name="modalidades"]:checked')].map((c) => c.value),
    latitude: latStr ? Number(latStr) : null,
    longitude: lngStr ? Number(lngStr) : null,
  };
}

function ligarEventos() {
  $('#adm-busca').addEventListener('input', renderizarLista);
  $('#adm-cat-filtro').addEventListener('change', renderizarLista);

  $('#u-cidade').addEventListener('input', (e) => atualizarDatalistBairros(e.target.value.trim()));

  $('#u-telefone').addEventListener('input', (e) => {
    const d = e.target.value.replace(/\D/g, '').slice(0, 11);
    let v = d;
    if (d.length > 2) v = `(${d.slice(0, 2)}) ${d.slice(2)}`;
    if (d.length > 6) v = `(${d.slice(0, 2)}) ${d.slice(2, d.length - 4)}-${d.slice(-4)}`;
    e.target.value = v;
  });

  const sincronizarMapaPelosCampos = () => {
    const lat = $('#u-lat').value.trim();
    const lng = $('#u-lng').value.trim();
    if (!lat || !lng) return;
    const latNum = Number(lat);
    const lngNum = Number(lng);
    if (!Number.isNaN(latNum) && !Number.isNaN(lngNum) && latNum >= -90 && latNum <= 90 && lngNum >= -180 && lngNum <= 180) {
      definirPin(latNum, lngNum, true);
    }
  };
  $('#u-lat').addEventListener('change', sincronizarMapaPelosCampos);
  $('#u-lng').addEventListener('change', sincronizarMapaPelosCampos);
  $('.js-limpar-pin').addEventListener('click', limparPin);

  $('.js-novo-ponto').addEventListener('click', () => {
    resetarFormulario();
  });

  $('.js-cancelar-edicao').addEventListener('click', () => {
    resetarFormulario();
    location.hash = '#pontos';
  });

  $('.js-adm-list').addEventListener('click', (e) => {
    const btnEdit = e.target.closest('[data-editar]');
    if (btnEdit) {
      const u = unidades.find((x) => x.id === btnEdit.dataset.editar);
      if (u) preencherEdicao(u);
      return;
    }
    const btnDel = e.target.closest('[data-excluir]');
    if (btnDel) {
      const u = unidades.find((x) => x.id === btnDel.dataset.excluir);
      if (!u) return;
      abrirJanela(`
        <h2 id="dlg-title" class="vol-dialog__name">Excluir ponto de apoio?</h2>
        <p><strong>${escapar(u.nome)}</strong> será removido permanentemente da busca e do mapa.</p>
        <div class="vol-card__actions">
          <button type="button" class="btn btn--outline vol-btn js-close">Cancelar</button>
          <button type="button" class="btn btn--coral vol-btn js-confirm-del-unidade" data-id="${escapar(u.id)}">Excluir ponto</button>
        </div>`);
    }
  });

  document.addEventListener('click', async (e) => {
    const btn = e.target.closest('.js-confirm-del-unidade');
    if (!btn) return;
    btn.disabled = true;
    try {
      await excluirUnidade(btn.dataset.id);
      dialog.close();
      await recarregarUnidades();
      mostrarAviso('<span class="pn-status__icon" aria-hidden="true">✓</span><div><strong>Ponto de apoio excluído.</strong></div>', false);
    } catch (erro) {
      btn.disabled = false;
      dialogBody.insertAdjacentHTML('beforeend', `<p role="alert" class="field__error">${escapar(erro.message)}</p>`);
    }
  });

  $('.js-unidade-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    esconderAviso();
    if (!validarFormulario()) return;

    const id = $('#u-id').value;
    const botao = $('.js-submit-unidade');
    const status = $('.js-adm-status');
    botao.disabled = true;
    status.textContent = id ? 'Salvando alterações…' : 'Cadastrando ponto de apoio…';

    try {
      const corpo = montarPayload();
      const salvo = id ? await atualizarUnidade(id, corpo) : await criarUnidade(corpo);
      await recarregarUnidades();
      resetarFormulario();
      location.hash = '#pontos';
      mostrarAviso(
        `<span class="pn-status__icon" aria-hidden="true">✓</span>
         <div><strong>${id ? 'Ponto de apoio atualizado!' : 'Ponto de apoio cadastrado!'}</strong>
         <p>${escapar(salvo.nome)} já está disponível na busca${salvo.latitude != null && salvo.longitude != null ? ' e no <a href="mapa.html"><strong>mapa público</strong></a>' : ''}.</p></div>`,
        false,
      );
    } catch (erro) {
      status.textContent = erro.message;
    } finally {
      botao.disabled = false;
    }
  });
}

async function iniciarAdmin() {
  if (!BACKEND_CONECTADO || MODO_TESTE) {
    mostrarAviso('<span class="pn-status__icon" aria-hidden="true">!</span><div><strong>Back-end desconectado.</strong><p>Ative <code>BACKEND_CONECTADO = true</code> em <code>js/config.js</code> para gerenciar pontos de apoio.</p></div>');
    return;
  }

  const sessao = Sessao.obter();
  if (!sessao) {
    window.location.replace('login.html?voltar=admin.html');
    return;
  }

  const usuaria = sessao.usuaria;
  $('.js-admin-name').textContent = usuaria.nome || usuaria.email;
  $('.js-admin-initials').textContent = iniciais(usuaria.nome || usuaria.email);

  if (usuaria.role !== 'ADMIN') {
    document.querySelectorAll('.pn-tab').forEach((t) => { t.hidden = true; });
    mostrarAviso(
      `<span class="pn-status__icon" aria-hidden="true">!</span>
       <div><strong>Acesso restrito a administradores.</strong>
       <p>Sua conta atual possui perfil <code>${escapar(usuaria.role)}</code>. Entre com uma conta <code>ADMIN</code> para cadastrar ou editar pontos de apoio.</p>
       <p><a href="login.html?voltar=admin.html"><strong>Trocar de conta</strong></a> · <a href="mapa.html">Voltar ao mapa</a></p></div>`,
    );
    return;
  }

  preencherOpcoesEstaticas();
  ligarEventos();
  mostrarAba();

  try {
    const [servicosApi, unidadesApi] = await Promise.all([listarTiposServico(), listarUnidades()]);
    tiposServico = servicosApi;
    unidades = unidadesApi.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    renderizarTiposServico();
    atualizarEstatisticas();
    renderizarLista();
  } catch (erro) {
    mostrarAviso(`<span class="pn-status__icon" aria-hidden="true">!</span><div><strong>Não foi possível carregar os dados.</strong><p>${escapar(erro.message)}</p></div>`);
  }
}

iniciarAdmin();
