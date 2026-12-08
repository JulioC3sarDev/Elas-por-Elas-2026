const POSTOS = SERVICOS.filter((s) => s.lat && s.lng);
const CENTRO_RECIFE = [-8.0476, -34.8770];

const lista = document.querySelector('.js-list');
const contador = document.querySelector('.js-count');
const inputBusca = document.getElementById('busca-posto');
const selMunicipio = document.getElementById('municipio-mapa');
const boxFiltros = document.querySelector('.map-filters');
const btnLocalizar = document.querySelector('.js-locate');
const btnMaisProximo = document.querySelector('.js-route-nearest');
const btnMarcarOrigem = document.querySelector('.js-pick-origin');
const statusLocal = document.querySelector('.js-locate-status');
const legenda = document.querySelector('.js-legend');
const mapaEl = document.getElementById('mapa');

const cardRota = document.querySelector('.js-route-card');
const badgeRota = document.querySelector('.js-route-badge');
const nomeRota = document.querySelector('.js-route-name');
const metricasRota = document.querySelector('.js-route-metrics');
const linkGmapsRota = document.querySelector('.js-route-gmaps');
const btnLimparRota = document.querySelector('.js-route-clear');
const botoesModoRota = document.querySelectorAll('.map-route__mode');

let posicaoUsuaria = null;
let marcadorUsuaria = null;
let escolhendoOrigem = false;
let destinoPendente = null;
let categoriaAtiva = '';
let selecionadoId = null;

let rotaCamada = null;
let rotaDestinoId = null;
let rotaEhMaisProximo = false;
let modoRota = 'driving';
let rotaReqSeq = 0;

const normalizar = (t) => (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const escapar = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

function distanciaKm([lat1, lng1], [lat2, lng2]) {
  const rad = (g) => (g * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLng = rad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
const formatarKm = (km) => (km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(1).replace('.', ',')} km`);
const formatarMetros = (m) => formatarKm(m / 1000);
function formatarDuracao(segundos) {
  const min = Math.max(1, Math.round(segundos / 60));
  if (min < 60) return `~${min} min`;
  const h = Math.floor(min / 60);
  const resto = min % 60;
  return resto ? `~${h}h ${resto} min` : `~${h}h`;
}

function urlGoogleMaps(posto, modo = modoRota) {
  const params = new URLSearchParams({
    api: '1',
    destination: `${posto.lat},${posto.lng}`,
    travelmode: modo === 'foot' ? 'walking' : 'driving',
  });
  if (posicaoUsuaria) {
    params.set('origin', `${posicaoUsuaria[0]},${posicaoUsuaria[1]}`);
  }
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

const ICONES = {
  DELEGACIA: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  CENTRO_REFERENCIA: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
  DEFENSORIA: '<path d="M12 3v18"/><path d="M5 7h14"/><path d="M5 7 2 14a3 3 0 0 0 6 0Z"/><path d="m19 7-3 7a3 3 0 0 0 6 0Z"/>',
  SAUDE: '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/>',
  ASSISTENCIA: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/>',
};
const svg = (cat) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONES[cat]}</svg>`;

const mapa = L.map('mapa', { zoomControl: false, scrollWheelZoom: true }).setView(CENTRO_RECIFE, 13);
L.control.zoom({ position: 'bottomright' }).addTo(mapa);

// O CARTO passou a exigir API key; este provedor de ruas não exige.
L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', {
  maxZoom: 19,
  attribution: 'Tiles &copy; <a href="https://www.esri.com/">Esri</a>, HERE, Garmin, OpenStreetMap contributors',
}).addTo(mapa);

function iconePino(cat, ativo = false) {
  const cor = CATEGORIAS_POSTO[cat].cor;
  return L.divIcon({
    className: '',
    html: `<span class="map-pin${ativo ? ' is-active' : ''}" style="--pin:${cor}">${svg(cat)}</span>`,
    iconSize: [48, 58],
    iconAnchor: [24, 56],
    popupAnchor: [0, -50],
  });
}

function htmlPopup(p) {
  return `
    <div class="map-popup">
      <span class="map-popup__cat" style="--pin:${CATEGORIAS_POSTO[p.categoriaPosto].cor}">${CATEGORIAS_POSTO[p.categoriaPosto].nome}</span>
      <strong>${escapar(p.nome)}</strong>
      <span>${escapar(p.endereco)} · ${escapar(p.bairro)}</span>
      <span class="map-popup__hours">${escapar(p.horario)}</span>
      <div class="map-popup__actions">
        <a href="tel:${p.telefone.replace(/\D/g, '')}">Ligar</a>
        <button type="button" class="map-popup__route js-route-to" data-id="${escapar(p.id)}">Traçar rota</button>
        <a href="${urlGoogleMaps(p)}" target="_blank" rel="noopener" class="map-popup__gmaps">Google Maps</a>
      </div>
      ${botaoSalvar(p)}
    </div>`;
}

const marcadores = new Map();
POSTOS.forEach((p) => {
  const m = L.marker([p.lat, p.lng], { icon: iconePino(p.categoriaPosto), title: p.nome, alt: p.nome })
    .bindPopup(() => htmlPopup(p), { maxWidth: 320, autoPanPadding: [24, 24] })
    .on('click', () => selecionar(p.id, false));
  marcadores.set(p.id, m);
});

// O Leaflet bloqueia a propagação dos cliques no popup, então os botões do popup são ligados aqui.
mapa.on('popupopen', (e) => {
  const el = e.popup.getElement();
  const botaoSalvarPopup = el.querySelector('.js-save');
  if (botaoSalvarPopup) botaoSalvarPopup.addEventListener('click', () => alternarSalvo(botaoSalvarPopup));
  const botaoRotaPopup = el.querySelector('.js-route-to');
  if (botaoRotaPopup) {
    botaoRotaPopup.addEventListener('click', () => {
      const posto = POSTOS.find((p) => String(p.id) === String(botaoRotaPopup.dataset.id));
      if (posto) tracarRota(posto);
    });
  }
});

Object.entries(CATEGORIAS_POSTO).forEach(([cat, { nome, cor }]) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'map-filter';
  b.dataset.cat = cat;
  b.setAttribute('aria-pressed', 'false');
  b.style.setProperty('--pin', cor);
  b.innerHTML = `<span class="map-filter__dot"></span>${nome}`;
  boxFiltros.appendChild(b);

  legenda.insertAdjacentHTML('beforeend', `<span><i style="--pin:${cor}"></i>${nome}</span>`);
});

boxFiltros.addEventListener('click', (e) => {
  const botao = e.target.closest('.map-filter');
  if (!botao) return;
  categoriaAtiva = botao.dataset.cat;
  boxFiltros.querySelectorAll('.map-filter').forEach((b) => {
    const ativo = b === botao;
    b.classList.toggle('is-active', ativo);
    b.setAttribute('aria-pressed', ativo);
  });
  atualizar(true);
});

[...new Set(POSTOS.map((p) => p.municipio))].sort((a, b) => a.localeCompare(b, 'pt-BR'))
  .forEach((m) => selMunicipio.add(new Option(m, m)));

inputBusca.addEventListener('input', () => atualizar(false));
selMunicipio.addEventListener('change', () => atualizar(true));

function postosFiltrados() {
  const termo = normalizar(inputBusca.value);
  const itens = POSTOS.filter((p) =>
    (!categoriaAtiva || p.categoriaPosto === categoriaAtiva)
    && (!selMunicipio.value || p.municipio === selMunicipio.value)
    && (!termo || normalizar(`${p.nome} ${p.bairro} ${p.municipio}`).includes(termo)));

  const referencia = posicaoUsuaria || [mapa.getCenter().lat, mapa.getCenter().lng];
  return itens
    .map((p) => ({ ...p, km: distanciaKm(referencia, [p.lat, p.lng]) }))
    .sort((a, b) => a.km - b.km);
}

function atualizar(enquadrar) {
  const itens = postosFiltrados();
  const ids = new Set(itens.map((p) => p.id));

  marcadores.forEach((m, id) => {
    if (ids.has(id)) m.addTo(mapa); else m.remove();
  });

  contador.textContent = `${itens.length} ${itens.length === 1 ? 'posto' : 'postos'}`;

  lista.innerHTML = itens.length ? itens.map((p) => `
    <li>
      <button type="button" class="map-item${p.id === selecionadoId ? ' is-selected' : ''}" data-id="${escapar(p.id)}">
        <span class="map-item__icon" style="--pin:${CATEGORIAS_POSTO[p.categoriaPosto].cor}">${svg(p.categoriaPosto)}</span>
        <span class="map-item__body">
          <span class="map-item__cat">${CATEGORIAS_POSTO[p.categoriaPosto].nome}</span>
          <strong>${escapar(p.nome)}</strong>
          <span class="map-item__addr">${escapar(p.endereco)} · ${escapar(p.bairro)}, ${escapar(p.municipio)}</span>
          <span class="map-item__meta">
            <span>${escapar(p.horario)}</span>
            ${posicaoUsuaria ? `<span class="map-item__km">${formatarKm(p.km)}</span>` : ''}
          </span>
        </span>
      </button>
      <div class="map-item__actions">
        <a href="tel:${p.telefone.replace(/\D/g, '')}" class="map-action">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/></svg>
          ${escapar(p.telefone)}
        </a>
        <button type="button" class="map-action map-action--route js-route-to" data-id="${escapar(p.id)}">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 11 19-9-9 19-2-8-8-2z"/></svg>
          Traçar rota
        </button>
        <a href="${urlGoogleMaps(p)}" target="_blank" rel="noopener" class="map-action map-action--gmaps">
          Google Maps
        </a>
        ${botaoSalvar(p)}
      </div>
    </li>`).join('')
    : `<li class="map-empty">Nenhum posto encontrado com esses filtros.<br>
         Para orientação, ligue <a href="tel:180"><strong>180</strong></a>.</li>`;

  if (enquadrar && itens.length) {
    const alvo = selMunicipio.value ? itens : itens.slice(0, 5);
    const pontos = alvo.map((p) => [p.lat, p.lng]);
    if (posicaoUsuaria) pontos.push(posicaoUsuaria);
    mapa.fitBounds(pontos, { padding: [48, 48], maxZoom: 15 });
  }
}

lista.addEventListener('click', (e) => {
  const btnRota = e.target.closest('.js-route-to');
  if (btnRota) {
    const posto = POSTOS.find((p) => String(p.id) === String(btnRota.dataset.id));
    if (posto) tracarRota(posto);
    return;
  }
  const item = e.target.closest('.map-item');
  if (item) selecionar(item.dataset.id, true);
});

function selecionar(id, voar) {
  if (selecionadoId && marcadores.has(selecionadoId)) {
    const antigo = POSTOS.find((p) => String(p.id) === String(selecionadoId));
    if (antigo) marcadores.get(selecionadoId).setIcon(iconePino(antigo.categoriaPosto));
  }
  const p = POSTOS.find((x) => String(x.id) === String(id));
  if (!p) return;
  selecionadoId = p.id;
  const m = marcadores.get(p.id);
  m.setIcon(iconePino(p.categoriaPosto, true));
  if (voar) {
    mapa.closePopup();
    mapa.once('moveend', () => m.openPopup());
    mapa.flyTo([p.lat, p.lng], 15, { duration: 0.6 });
  }
  lista.querySelectorAll('.map-item').forEach((el) =>
    el.classList.toggle('is-selected', String(el.dataset.id) === String(p.id)));
  const ativo = lista.querySelector('.map-item.is-selected');
  if (ativo && !voar) ativo.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function definirOrigem(coords, rotulo = 'Você está aqui') {
  posicaoUsuaria = coords;
  if (marcadorUsuaria) marcadorUsuaria.remove();
  marcadorUsuaria = L.marker(posicaoUsuaria, {
    icon: L.divIcon({ className: '', html: '<span class="map-me"></span>', iconSize: [22, 22], iconAnchor: [11, 11] }),
    title: rotulo,
    draggable: true,
  }).addTo(mapa).bindTooltip(rotulo);

  marcadorUsuaria.on('dragend', () => {
    const pos = marcadorUsuaria.getLatLng();
    posicaoUsuaria = [pos.lat, pos.lng];
    atualizar(false);
    if (rotaDestinoId) {
      const dest = POSTOS.find((p) => String(p.id) === String(rotaDestinoId));
      if (dest) tracarRota(dest, { maisProximo: rotaEhMaisProximo });
    }
  });
  atualizar(false);
}

function alternarEscolhaOrigem(ativo) {
  escolhendoOrigem = ativo;
  btnMarcarOrigem.classList.toggle('is-active', ativo);
  btnMarcarOrigem.setAttribute('aria-pressed', ativo);
  mapaEl.classList.toggle('is-picking-origin', ativo);
  if (ativo) {
    statusLocal.textContent = 'Clique em qualquer lugar do mapa para marcar seu ponto de partida.';
  } else {
    destinoPendente = null;
  }
}

function obterLocalizacao(forcarAtualizacao = false) {
  if (posicaoUsuaria && !forcarAtualizacao) return Promise.resolve(posicaoUsuaria);
  return new Promise((resolve) => {
    if (!('geolocation' in navigator)) {
      statusLocal.textContent = 'GPS indisponível. Clique em "Marcar origem no mapa" para escolher sua partida.';
      resolve(null);
      return;
    }
    statusLocal.textContent = 'Buscando sua localização…';
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        definirOrigem([pos.coords.latitude, pos.coords.longitude], 'Você está aqui');
        statusLocal.textContent = 'Mostrando os postos mais perto de você.';
        resolve(posicaoUsuaria);
      },
      () => {
        statusLocal.textContent = 'Não foi possível usar o GPS. Clique em "Marcar origem no mapa" para escolher sua partida.';
        resolve(null);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 300000 },
    );
  });
}

function limparRota() {
  rotaReqSeq += 1;
  if (rotaCamada) {
    rotaCamada.remove();
    rotaCamada = null;
  }
  rotaDestinoId = null;
  rotaEhMaisProximo = false;
  cardRota.hidden = true;
}

function atualizarBotoesModo() {
  botoesModoRota.forEach((b) => {
    const ativo = b.dataset.modo === modoRota;
    b.classList.toggle('is-active', ativo);
    b.setAttribute('aria-pressed', ativo);
  });
}

async function consultarOsrm(origem, destino, modo) {
  const [origLat, origLng] = origem;
  const coords = `${origLng},${origLat};${destino.lng},${destino.lat}`;
  const endpoints = modo === 'foot'
    ? [
      { url: `https://routing.openstreetmap.de/routed-foot/route/v1/foot/${coords}?overview=full&geometries=geojson`, estimarPe: false },
      { url: `https://router.project-osrm.org/route/v1/driving/${coords}?overview=full&geometries=geojson`, estimarPe: true },
    ]
    : [
      { url: `https://router.project-osrm.org/route/v1/driving/${coords}?overview=full&geometries=geojson`, estimarPe: false },
      { url: `https://routing.openstreetmap.de/routed-car/route/v1/driving/${coords}?overview=full&geometries=geojson`, estimarPe: false },
    ];

  for (const ep of endpoints) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const resp = await fetch(ep.url, { signal: controller.signal });
      clearTimeout(timer);
      if (!resp.ok) continue;
      const dados = await resp.json();
      const rota = dados.routes && dados.routes[0];
      if (!rota || !rota.geometry || !Array.isArray(rota.geometry.coordinates)) continue;
      const duracao = ep.estimarPe ? rota.distance / 1.25 : rota.duration;
      return {
        pontos: rota.geometry.coordinates.map(([lng, lat]) => [lat, lng]),
        distancia: rota.distance,
        duracao,
        porRuas: true,
      };
    } catch (e) {
      clearTimeout(timer);
    }
  }
  return null;
}

function desenharLinhaRota(pontos, porRuas) {
  if (rotaCamada) rotaCamada.remove();
  const cor = modoRota === 'foot' ? '#B9553F' : '#4A1D7E';
  const contorno = L.polyline(pontos, {
    color: '#FFFFFF',
    weight: 9,
    opacity: 0.9,
    lineCap: 'round',
    lineJoin: 'round',
  });
  const traco = L.polyline(pontos, {
    color: cor,
    weight: 5,
    opacity: 0.95,
    dashArray: !porRuas ? '10 10' : (modoRota === 'foot' ? '2 10' : null),
    lineCap: 'round',
    lineJoin: 'round',
  });
  rotaCamada = L.layerGroup([contorno, traco]).addTo(mapa);
  mapa.fitBounds(traco.getBounds(), { padding: [56, 56], maxZoom: 16 });
}

async function tracarRota(posto, { maisProximo = false } = {}) {
  const origem = await obterLocalizacao(false);
  if (!origem) return;

  const reqId = ++rotaReqSeq;
  rotaDestinoId = posto.id;
  rotaEhMaisProximo = maisProximo;

  if (marcadores.has(posto.id)) marcadores.get(posto.id).addTo(mapa);
  selecionar(posto.id, false);
  mapa.closePopup();

  badgeRota.textContent = maisProximo ? 'Ponto mais próximo' : 'Rota no mapa';
  nomeRota.textContent = posto.nome;
  metricasRota.textContent = 'Calculando trajeto pelas ruas…';
  linkGmapsRota.href = urlGoogleMaps(posto, modoRota);
  atualizarBotoesModo();
  cardRota.hidden = false;

  const resultado = await consultarOsrm(origem, posto, modoRota);
  if (reqId !== rotaReqSeq) return;

  const rotuloModo = modoRota === 'foot' ? 'a pé' : 'de carro';
  if (resultado) {
    desenharLinhaRota(resultado.pontos, true);
    metricasRota.textContent = `${formatarMetros(resultado.distancia)} · ${formatarDuracao(resultado.duracao)} ${rotuloModo}`;
  } else {
    const km = distanciaKm(origem, [posto.lat, posto.lng]);
    desenharLinhaRota([origem, [posto.lat, posto.lng]], false);
    metricasRota.textContent = `${formatarKm(km)} em linha reta · rota por ruas indisponível, use o Google Maps`;
  }
}

async function tracarRotaMaisProximo(forcarLocalizacao = false) {
  const origem = await obterLocalizacao(forcarLocalizacao);
  if (!origem) return;
  if (forcarLocalizacao) selMunicipio.value = '';
  const itens = postosFiltrados();
  if (!itens.length) {
    statusLocal.textContent = 'Nenhum posto encontrado com os filtros atuais.';
    return;
  }
  await tracarRota(itens[0], { maisProximo: true });
}

btnLocalizar.addEventListener('click', () => tracarRotaMaisProximo(true));
btnMaisProximo.addEventListener('click', () => tracarRotaMaisProximo(false));
btnLimparRota.addEventListener('click', limparRota);

btnMarcarOrigem.addEventListener('click', () => {
  alternarEscolhaOrigem(!escolhendoOrigem);
});

mapa.on('click', (e) => {
  if (!escolhendoOrigem) return;
  const alvo = destinoPendente;
  alternarEscolhaOrigem(false);
  definirOrigem([e.latlng.lat, e.latlng.lng], 'Seu ponto de partida');
  statusLocal.textContent = 'Ponto de partida marcado no mapa (você pode arrastar o ponto azul).';
  if (alvo) {
    tracarRota(alvo);
  } else {
    tracarRotaMaisProximo(false);
  }
});

botoesModoRota.forEach((b) => {
  b.addEventListener('click', () => {
    if (modoRota === b.dataset.modo) return;
    modoRota = b.dataset.modo;
    atualizarBotoesModo();
    const destino = POSTOS.find((p) => String(p.id) === String(rotaDestinoId));
    if (destino) tracarRota(destino, { maisProximo: rotaEhMaisProximo });
  });
});

mapa.on('moveend', () => { if (!posicaoUsuaria) atualizar(false); });

atualizar(false);
