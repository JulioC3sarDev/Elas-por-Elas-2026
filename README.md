# Elas por Elas — Front-End Web

Aplicação web (HTML5, CSS3 e JavaScript vanilla) da rede de apoio **Elas por Elas**.

## Como testar localmente

1. Suba o PostgreSQL e a API (`Elas-por-Elas-Back`) na porta `8080`.
2. Sirva esta pasta em `http://127.0.0.1:5500` (via Live Server do VS Code ou `python3 -m http.server 5500 --bind 127.0.0.1`).
3. Abra `http://127.0.0.1:5500/index.html`.

## Configuração de ambiente da API (`js/config.js`)

A URL da API varia automaticamente por ambiente:
- **Local (`localhost` / `127.0.0.1`):** `http://localhost:8080/api/v1`
- **Homologação (`staging` / `homolog`):** `https://staging-api.elasporelas.org.br/api/v1`
- **Produção (outros domínios):** `https://api.elasporelas.org.br/api/v1`
- **Override explícito:** via `<meta name="elas-api-url" content="https://...">`, `window.__ELAS_CONFIG__ = { apiUrl: '...' }`.

## Fluxos conectados à API (`BACKEND_CONECTADO = true`, `MODO_TESTE = false`)

- **Busca, mapa OSRM e voluntárias:** `GET /unidades`, `GET /profissionais`, rotas de carro/a pé com origem manual.
- **Autenticação e contas:** cadastro de usuária (`USER`), cadastro de voluntária (`VOLUNTARIA`), login com redirecionamento por perfil (`USER` → `meu-apoio.html`, `VOLUNTARIA` → `painel.html`, `ADMIN` → `admin.html`), recuperação e redefinição de senha (`html/esqueci-senha.html` e `html/redefinir-senha.html`) e troca de senha autenticada no painel.
- **Meu apoio:** listagem, salvamento e remoção de favoritos (`GET/POST/DELETE /meu-apoio`).
- **Painel da voluntária:** edição de perfil, pausa/reativação, desativação de conta, **Rodas ao vivo**, **Fila de denúncias**, **Alertas de risco** e **Escala semanal de turnos** (`/rodas/moderacao/*`).
- **Roda de conversa (`html/chat.html`):** salas, envio de mensagens com filtro anti-PII, detecção `190`/`188`, reações, denúncias e atualização periódica via API.
- **Painel administrativo (`html/admin.html`):** gestão de pontos de apoio com Map Picker.

A sessão (JWT) fica em `sessionStorage`, então a **Saída rápida** limpa a sessão imediatamente e substitui a página atual.

## Modo de demonstração

Os dados fictícios (`js/dados-exemplo.js` e `js/rodas-dados.js`) ficam reservados exclusivamente ao modo de demonstração (`MODO_TESTE = true`, `BACKEND_CONECTADO = false` em `js/config.js`).
