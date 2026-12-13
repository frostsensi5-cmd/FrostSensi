# Frost Sensi ⛄

## Documentação do projeto

- [PRD.md](./PRD.md) — escopo, jornada, requisitos e critérios de aceite.
- [PROJECT_STATUS.md](./PROJECT_STATUS.md) — fase atual, verificações e próximos passos.
- [PENDENCIAS-PARA-O-CLIENTE.md](./PENDENCIAS-PARA-O-CLIENTE.md) — decisões e materiais ainda necessários.
- [FIREBASE_SETUP.md](./FIREBASE_SETUP.md) — passos para criar e conectar o Firebase.

Versão responsiva para jogadores de Free Fire. A tela exige login Google e bloqueia o conteúdo sem sessão. A configuração Firebase Web foi preenchida para testar a autenticação; o fluxo foi alterado para pop-up após o retorno à tela inicial. Os dados continuam locais até a integração Firestore.

## Abrir e publicar

- Abra `index.html` para uma prévia local. Para instalar e usar offline, publique a pasta por HTTPS.
- O projeto pode ser publicado no GitHub Pages: coloque o conteúdo desta pasta na raiz de publicação do repositório ou em uma pasta `docs`, conforme a configuração escolhida.
- Os caminhos são relativos, então o site pode funcionar tanto no domínio principal quanto em um endereço de projeto do GitHub Pages.
- Na primeira visita, o navegador baixa os arquivos estáticos da hospedagem. Depois que o cache do aplicativo for instalado, as telas podem abrir offline.
- O frontend pode continuar estático no GitHub Pages. Quando Firebase for configurado, perfil, aparelho, sensibilidades e histórico serão enviados ao Firebase para sincronização.

## O que está incluído

- Painel individual do jogador, perfil, avatar local, análise do aparelho e guias.
- Leitura limitada ao que o navegador reporta: sistema operacional, resolução reportada e proporção de pixels. Marca, modelo, RAM, processador, DPI e taxa de atualização são manuais.
- Gerador determinístico que explica cada regra, usa valores limitados a 0–200 e não declara uso de IA. RAM não decide a sensibilidade sozinha.
- Biblioteca local com edição, renomeação, favoritos, exclusão e comparação.
- Histórico e feedback individuais no mesmo navegador.
- Central Frost pessoal; o indicador mede cobertura de dados preenchidos, não chance de sucesso.
- Área VIP somente informativa. O app não cobra nem confirma compras ou licenças.
- Backup JSON para exportar e restaurar dados no mesmo aparelho ou manualmente em outro.
- PWA com `manifest.json`, ação de instalação compatível com Android e instruções para iPhone, além de cache dos arquivos estáticos.
- Créditos exibidos: patrocínio Egoísta, criador Oliver Manoel e parceria Pegasus Websites.

## Armazenamento atual e destino solicitado

Hoje, perfil, avatar, aparelho, configurações, preferências e histórico ficam no `localStorage` do navegador. Google Auth está sendo conectado; Firestore ainda não foi integrado. A foto do Google é exibida pela URL da conta; uma imagem escolhida manualmente fica local, sem Storage. Regras de base estão em `firestore.rules`, ainda sem implantação. Veja [FIREBASE_SETUP.md](./FIREBASE_SETUP.md) para o estado e os passos pendentes.

GitHub Pages pode servir o código e os arquivos estáticos, enquanto Firebase fornece autenticação e banco. É necessário configurar regras de segurança no Firebase; o frontend sozinho não protege dados.

## Limites atuais

O bloqueio por login está na primeira tela e o fluxo Google foi ajustado para pop-up. A autenticação ainda precisa ser confirmada após publicar a atualização. O painel administrativo de métricas gerais para `frostsensi5@gmail.com` ainda não existe no app e depende do Firestore e de uma função agregadora.

Para vender VIP ou confirmar pagamentos, seria necessário conversar com um serviço externo e validar a compra. Isso muda o requisito de privacidade e precisa de autorização explícita do cliente; por enquanto essa função permanece desativada.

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

