const MODO_TESTE = false;

const BACKEND_CONECTADO = true;

function resolverConfiguracaoApi() {
  const host = (window.location && window.location.hostname) || '';
  const protocolo = (window.location && window.location.protocol) || '';
  const ehLocal = !host || host === 'localhost' || host === '127.0.0.1' || protocolo === 'file:';

  if (window.__ELAS_CONFIG__ && typeof window.__ELAS_CONFIG__.apiUrl === 'string' && window.__ELAS_CONFIG__.apiUrl) {
    return {
      env: window.__ELAS_CONFIG__.env || (ehLocal ? 'dev' : 'prod'),
      apiUrl: window.__ELAS_CONFIG__.apiUrl.replace(/\/+$/, ''),
    };
  }
  const metaApi = document.querySelector('meta[name="elas-api-url"]');
  if (metaApi && metaApi.content) {
    return {
      env: ehLocal ? 'dev' : 'prod',
      apiUrl: metaApi.content.trim().replace(/\/+$/, ''),
    };
  }

  // Resolução automática por ambiente/hostname
  if (ehLocal) {
    return { env: 'dev', apiUrl: 'http://localhost:8080/api/v1' };
  }
  if (/staging|homolog|hml/i.test(host)) {
    return { env: 'staging', apiUrl: 'https://staging-api.elasporelas.org.br/api/v1' };
  }
  return { env: 'prod', apiUrl: 'https://api.elasporelas.org.br/api/v1' };
}

const _CONFIG_RESOLVIDA = resolverConfiguracaoApi();
const APP_ENV = _CONFIG_RESOLVIDA.env;
const API_URL = _CONFIG_RESOLVIDA.apiUrl;

document.addEventListener('DOMContentLoaded', () => {
  if (MODO_TESTE) {
    const selo = document.createElement('div');
    selo.className = 'test-badge';
    selo.setAttribute('role', 'note');
    selo.innerHTML = '<strong>Modo de teste</strong> · dados fictícios';
    document.body.appendChild(selo);
  } else {
    document.querySelectorAll('.demo-note, .map-demo, .chat-demo').forEach((el) => { el.hidden = true; });
  }
});
