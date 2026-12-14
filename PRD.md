# PRD — Frost Sensi

**Versão:** 1.0  
**Atualizado em:** 13 de dezembro de 2026  
**Estado:** protótipo implementa login Google e sincronização Firebase; ativação e aceite no domínio final continuam pendentes.

## Visão geral

Frost Sensi é um painel web para jogadores de Free Fire registrarem o próprio aparelho, testarem ajustes de sensibilidade e guardarem configurações e resultados. O frontend pode ser hospedado em site estático; Google Auth identifica a conta e Firestore guarda dados individuais e concessões VIP. O navegador mantém uma cópia local por conta para uso no aparelho.

## Problema e proposta de valor

O jogador quer organizar tentativas de ajuste no aparelho. O Frost Sensi oferece uma sequência individual: informar sintomas e dados opcionais do aparelho, receber uma sugestão baseada em regras visíveis, testar no modo de treinamento e guardar ou comparar os valores.

As sugestões são pontos de partida para teste. O projeto não afirma que os valores garantem desempenho ou que foram gerados por IA.

## Público e contexto de uso

- **Público principal:** jogadores de Free Fire que usam celular e desejam registrar ajustes pessoais.
- **Contexto:** navegador móvel ou desktop; o cache PWA pode manter a interface disponível offline após a primeira visita.
- **Conta:** a primeira tela deverá oferecer login somente com Google.
- **Administrador:** `frostsensi5@gmail.com`, pode ver o diretório mínimo de contas e conceder, editar ou remover VIP. Não acessa dados de jogo dos usuários.

## Objetivos

- Facilitar o registro, teste e comparação de sensibilidades pessoais.
- Tornar claros os limites das sugestões, da leitura do aparelho e do armazenamento de dados.
- Funcionar em hospedagem estática, incluindo GitHub Pages, usar Firebase para login e VIP e adaptar a interface a telas pequenas.

Não há meta numérica de conversão ou desempenho aprovada.

## Jornada principal

1. A pessoa abre a visão geral e escolhe ajustar a sensibilidade.
2. Informa o estilo de jogo e os sintomas; dados atuais e DPI são opcionais.
3. Lê os valores, as regras usadas e a orientação para testar no treinamento.
4. Registra como o ajuste se comportou e salva, revisa ou compara configurações.
5. Exporta um backup se quiser guardar ou transferir os dados manualmente.

## Escopo atual

- Visão geral, perfil e análise manual do aparelho.
- Gerador determinístico com critérios explicados.
- Biblioteca sincronizada por conta com edição, favoritos, renomeação, exclusão e comparação.
- Histórico e feedback individuais.
- Guias escritos, Central Frost individual e backup JSON.
- PWA com `manifest.json`, ação de instalação e cache dos arquivos estáticos para uso offline após a primeira visita online.
- Login Google, diretório de contas, concessões VIP e dados pessoais no Firestore fazem parte do escopo; dependem da publicação das regras e da ativação do serviço.
- Perfil de jogo, aparelho, sensibilidades, tema e histórico são sincronizados por conta; a cópia local serve como cache por usuário.
- Painel administrativo VIP com contas, status, plano, data de início, vencimento e contagens gerais.
- Tema claro e escuro, com preferência sincronizada por conta.
- Página de planos Mensal (R$ 35,00) e Anual (R$ 300,00), com contato por WhatsApp e sem checkout automático.
- Limite mensal do gerador: até 5 recomendações no plano grátis e 25 com VIP ativo. A contagem fica na conta e não é removida com o histórico.
- Identidade oficial fornecida: logo Frost Sensi, preto, azul elétrico e tons de gelo.
- Créditos conforme solicitação: patrocínios Egoísta e Rick, criador Oliver Manoel e parceria Pegasus Websites.

## Backend solicitado e ainda pendente

- Firestore e regras precisam ser publicados no projeto Firebase. Storage e Cloud Functions não fazem parte do escopo do painel VIP.
- Compra, pagamento, assinatura ou validação de licença.
- Telemetria ou analytics.

O login, nome/e-mail Google, perfil, configurações, histórico e registros VIP usam Firebase. O aviso de privacidade deve refletir esse escopo antes da publicação.

## Mapa de telas

- Visão geral
- Gerador de sensibilidade
- Minhas sensibilidades
- Histórico
- Comparar configurações
- Meu perfil
- Análise do aparelho
- Planos VIP
- Guias e tutoriais
- Central Frost
- Configurações e backup
- Administração VIP (somente administrador)

## Direção de arte e conteúdo

- Preservar o arquivo oficial do logo e suas proporções; não redesenhar a marca.
- Aplicar moldura azul de gelo ao logo nos pontos de uso. Usar o PNG original como favicon único da aba; o manifesto PWA usa um emblema SVG quadrado autossuficiente inspirado na coroa e no floco.
- Usar superfícies escuras, azul elétrico e ciano gelado em uma hierarquia contida.
- Priorizar leitura, navegação clara, respiro e ações de toque adequadas ao celular.
- Manter português brasileiro natural e não inventar preços, benefícios, avaliações, métricas ou garantias.

## Requisitos funcionais

- Perfil, aparelho, avatar manual, configurações, avaliações e histórico sincronizam no Firestore; o navegador conserva cópia local por UID.
- O Firestore guarda `userDirectory/{uid}`, `vipEntitlements/{uid}`, `players/{uid}` e as subcoleções pessoais `configs` e `history`. As regras separam acesso do jogador e do administrador.
- Somente a conta administradora verificada pode consultar a lista de contas e gerenciar concessões VIP.
- O administrador seleciona plano mensal ou anual e data de início; vencimento é calculado automaticamente em um ou doze meses.
- Login deverá usar somente o provedor Google.
- Backup exporta e restaura um arquivo JSON manualmente no dispositivo.
- O gerador permite ajustar a força da correção e o perfil do botão de disparo, para todas as contas, e apresenta os critérios usados.
- Cada plano tem um link de WhatsApp com uma mensagem preenchida que indica a opção escolhida e o preço.
- O gerador deve impedir novas recomendações ao alcançar a cota do mês: cinco grátis ou 25 VIP ativo. A cota renova no primeiro dia do mês seguinte.
- A interface deve permitir alternar entre tema claro e escuro e manter a escolha na conta.
- O menu e os fluxos principais precisam continuar utilizáveis por teclado e toque.

## Requisitos não funcionais e estados

- HTML, CSS, JavaScript Vanilla, SVG e arquivos locais; Firebase SDK é carregado do CDN oficial para Auth e Firestore.
- Caminhos relativos compatíveis com publicação na raiz ou em subpasta do GitHub Pages.
- Interface responsiva, foco visível, link para pular ao conteúdo, áreas de toque amplas e respeito a `prefers-reduced-motion`.
- Estados de vazio, erro, sucesso e confirmação devem explicar o próximo passo e indicar com clareza os dados que usam Firebase.
- Limites do `localStorage`, perda de dados ao limpar o navegador e ausência de criptografia adicional devem ser documentados.

## SEO e distribuição

- Título, idioma, descrição, tema, ícone e metadados sociais básicos no HTML inicial.
- Domínio canônico, URL absoluta de imagem social, `robots.txt` e `sitemap.xml` ficam pendentes até a definição do endereço público. Não inventar URLs.
- Hospedagem pretendida: GitHub Pages, ainda sem repositório, branch, endereço ou autorização de publicação confirmados.

## Arquitetura e integrações

- Aplicação estática: `index.html`, `style.css`, `frost-brand.css`, `auth.css`, `auth.js`, `firebase-config.js`, `script.js`, `manifest.json`, `sw.js` e assets locais.
- Firestore guarda perfil e dados do jogador em `players/{uid}`; a biblioteca e o histórico usam subcoleções. `localStorage` mantém cache local separado por conta; service worker guarda os arquivos da interface no cache do navegador.
- Nenhum provedor de pagamento ou analytics está configurado.

## Riscos e dependências

- Limpar o armazenamento do navegador ou perder o aparelho pode apagar registros sem backup.
- Regras de renovação e cancelamento dos planos ainda precisam ser definidas; a cota VIP de 25 recomendações por mês foi confirmada.
- Textos e vídeos do briefing que não estão presentes no protótipo precisam ser entregues pelo cliente.
- Publicação e compatibilidade PWA precisam ser verificadas no endereço final e em celulares reais.

## Critérios de aceite para produção

- [ ] Cliente aprova o logo, os créditos e a direção visual.
- [ ] Cliente valida as regras de sensibilidade e os dispositivos usados para calibrá-las.
- [ ] Cliente confirma se os planos incluem outros benefícios além da cota mensal e define regras de renovação/cancelamento para informar pelo WhatsApp.
- [ ] Fluxos de gerar, avaliar, salvar, editar, comparar, exportar, restaurar e apagar dados são validados.
- [ ] Navegação, foco, contraste, zoom e leitura são verificados por teclado e leitor de tela.
- [ ] Testes em Android e iPhone confirmam layout, instalação e abertura offline após cache.
- [ ] Repositório, endereço, configuração do GitHub Pages e domínio (se houver) são confirmados.
- [ ] Endereço final, privacidade, riscos de armazenamento local e backup são aprovados.

## Responsáveis

- **Créditos públicos:** Egoísta e Rick (patrocínios), Oliver Manoel (criador), Pegasus Websites (parceria).
- **Responsável por conteúdo, aceite final e publicação:** ainda não identificado no material disponível.
