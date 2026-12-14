# Frost Sensi ⛄

## Documentação do projeto

- [PRD.md](./PRD.md) — escopo, jornada, requisitos e critérios de aceite.
- [PROJECT_STATUS.md](./PROJECT_STATUS.md) — fase atual, verificações e próximos passos.
- [PENDENCIAS-PARA-O-CLIENTE.md](./PENDENCIAS-PARA-O-CLIENTE.md) — decisões e materiais ainda necessários.
- [FIREBASE_SETUP.md](./FIREBASE_SETUP.md) — passos para criar e conectar o Firebase.

Versão responsiva para jogadores de Free Fire. A tela exige login Google e bloqueia o conteúdo sem sessão. O tema claro/escuro pode ser escolhido em Configurações. O painel de administração permite gerenciar VIPs para `frostsensi5@gmail.com`.

## Abrir e publicar

- Abra `index.html` para uma prévia local. Para instalar e usar offline, publique a pasta por HTTPS.
- O projeto pode ser publicado no GitHub Pages: coloque o conteúdo desta pasta na raiz de publicação do repositório ou em uma pasta `docs`, conforme a configuração escolhida.
- Os caminhos são relativos, então o site pode funcionar tanto no domínio principal quanto em um endereço de projeto do GitHub Pages.
- Na primeira visita, o navegador baixa os arquivos estáticos da hospedagem. Depois que o cache do aplicativo for instalado, as telas podem abrir offline.
- O frontend pode continuar estático no GitHub Pages. Firebase é usado para autenticação, diretório de contas e concessões VIP; dados de jogo continuam no navegador.

## O que está incluído

- Painel individual do jogador, perfil, avatar local, análise do aparelho e guias.
- Leitura limitada ao que o navegador reporta: sistema operacional, resolução reportada e proporção de pixels. Marca, modelo, RAM, processador, DPI e taxa de atualização são manuais.
- Gerador determinístico que explica cada regra, usa valores limitados a 0–200 e não declara uso de IA. RAM não decide a sensibilidade sozinha.
- Biblioteca local com edição, renomeação, favoritos, exclusão e comparação.
- Histórico e feedback individuais no mesmo navegador.
- Central Frost pessoal; o indicador mede cobertura de dados preenchidos, não chance de sucesso.
- Planos mensal (R$ 35,00) e anual (R$ 300,00), com botão de WhatsApp que prepara uma mensagem com o plano escolhido.
- Administração VIP com nome, e-mail, plano, data de início, vencimento calculado, status e métricas gerais. O administrador registra manualmente a ativação depois de confirmar o pagamento.
- O plano atribuído aparece também no perfil do jogador e na página de planos.
- Temas claro e escuro, salvos no aparelho.
- Backup JSON para exportar e restaurar dados no mesmo aparelho ou manualmente em outro.
- PWA com `manifest.json`, ação de instalação compatível com Android e instruções para iPhone, além de cache dos arquivos estáticos.
- Créditos exibidos: patrocínio Egoísta, criador Oliver Manoel e parceria Pegasus Websites.

## Armazenamento atual e destino solicitado

Perfil, avatar enviado manualmente, aparelho, configurações, preferências e histórico ficam no `localStorage` do navegador. Firebase mantém o login Google, o diretório mínimo de contas e os registros VIP em `userDirectory` e `vipEntitlements`. A foto Google é exibida pela URL do provedor, sem Firebase Storage. As regras preparadas em `firestore.rules` precisam ser publicadas no projeto. Veja [FIREBASE_SETUP.md](./FIREBASE_SETUP.md) para instruções.

GitHub Pages serve o código estático, enquanto Firebase fornece autenticação e Firestore. O painel VIP usa Firestore no plano Spark e não depende de Storage ou Cloud Functions. As regras no Firebase são essenciais: esconder o botão na interface não protege os dados.

## Limites atuais

O bloqueio por login está na primeira tela e o fluxo Google usa pop-up. O painel VIP está implementado, mas depende da criação do Firestore e da publicação de `firestore.rules`. As contas entram na lista depois do primeiro login após a implantação.

Os botões de planos apenas abrem uma conversa de WhatsApp com mensagem preenchida. O pagamento é combinado por lá; depois da confirmação, o administrador concede o VIP no painel. Não há checkout nem confirmação automática de pagamento.

## Regra inicial do gerador

| Entrada | Ajuste da sensibilidade-base |
| --- | ---: |
| Agressivo / rush | Base Geral 162 |
| Equilibrado | Base Geral 149 |
| Precisão / controle | Base Geral 135 |
| Mira fica no peito | +7 |
| Passa da cabeça | −8 |
| Mira instável | −5 |
| Mira pesada | +6 |
| Rápida demais | −7 |
| DPI acima de 520 / abaixo de 300 | −4 / +4 |

Quando não há valores atuais, as demais categorias usam deslocamentos fixos relativos à Geral: Ponto vermelho −8, 2x −20, 4x −34, AWM −55 e Olhadinha −5. O botão de disparo mantém o valor informado ou começa em 48%. Esses critérios são uma hipótese transparente para testes, não uma recomendação comprovada de desempenho.

## Créditos

O logo original fornecido foi aplicado ao menu lateral, ao destaque da página inicial e agora é a única fonte de favicon PNG para evitar conflito com um ícone SVG antigo. O manifesto PWA mantém um emblema vetorial quadrado inspirado na coroa e no floco. A identidade visual usa preto, azul elétrico e tons de gelo. Os arquivos estão em `assets/frost-sensi-logo.png`, `favicon.svg`, `manifest.json` e `frost-brand.css`.

- Patrocínio: Egoísta
- Criador: Oliver Manoel
- Parceria: Pegasus Websites

