# Frost Sensi — pendências para aprovação do cliente

## Escopo confirmado

- O app deve funcionar no celular e pode ser hospedado no GitHub Pages.
- Login apenas com Google. Perfil, aparelho, configurações e histórico são separados por usuário no Firestore, com cópia local por conta no aparelho.
- E-mail único do administrador informado: `frostsensi5@gmail.com`.
- O manifesto PWA e o cache da interface podem apoiar instalação e uso offline; login e consulta/gravação VIP no Firebase dependem de conexão.
- O visual segue uma estética premium de gelo e noite: preto, azul elétrico, cristais, brilho contido e navegação de alto contraste.
- O logo enviado foi incluído no painel, no destaque da página inicial e na identidade da aba do navegador; a paleta foi ajustada para o preto e o azul elétrico do logo.
- Créditos solicitados: patrocínios Egoísta e Rick, criador Oliver Manoel e parceria Pegasus Websites.

## Já existe no protótipo

- Identidade visual renovada em preto, azul elétrico e tons de gelo, com molduras nos logos do painel; o favicon usa o PNG original fornecido.
- Navegação reorganizada por tarefa, com menu móvel acessível por toque e teclado.
- Planos definidos: mensal por R$ 35,00 e anual por R$ 300,00. A chamada do WhatsApp já preenche uma mensagem para o plano escolhido.
- Painel administrativo concede, edita e remove VIP; início é informado pelo administrador e vencimento é calculado conforme a duração.
- Painel do jogador responsivo com perfil, avatar, aparelho, gerador, biblioteca, histórico, comparação, planos e status VIP, guias e Central Frost individual.
- Dados de perfil, aparelho, configurações, histórico e avatar comprimido sincronizados sob o UID Firebase; cache local isolado por conta e fila para alterações offline.
- Atalho de engrenagem nas configurações móveis; ícone do botão de navegação corrigido.
- Gerador com opções adicionais para todas as contas: intensidade da correção e perfil do botão de disparo.
- Cota mensal do gerador: 5 recomendações no grátis e 25 com VIP ativo; apagar o histórico não zera o contador.
- Status VIP destacado na tela inicial e no perfil.
- Geração determinística com regras visíveis, explicação, teste e feedback.
- Edição, renomeação, favoritos, exclusão e comparação de configurações.
- Cache local e opções para exportar e restaurar backup JSON.
- Tema claro/escuro; foto do cabeçalho corrigida para permanecer circular e ícones do menu com contraste maior.
- Painel VIP com status, conta, e-mail, plano, início, vencimento, busca e métricas de contas/VIPs.
- `manifest.json`, botão de instalação PWA, instruções para iPhone e cache de arquivos estáticos.
- Guia com os passos para criar o projeto Firebase e ligar o app Web.
- Créditos incluídos no painel e nos guias.

## Pendências para fechar com o cliente

### Decisões de produto

- [ ] Confirmar slogan, se houver, e enviar outros arquivos oficiais da marca.
- [ ] Aprovar a grafia e o local de exibição dos créditos: Egoísta, Rick, Oliver Manoel e Pegasus Websites; enviar logos, se houver.
- [ ] Definir a escala oficial de sensibilidade do Free Fire, os valores iniciais e os aparelhos/jogadores que serão usados para calibrar as regras. Os números atuais são apenas uma hipótese transparente para teste.
- [ ] Confirmar se os planos mensal e anual incluem outros benefícios além de 25 recomendações mensais e definir as regras de renovação/cancelamento para informar pelo WhatsApp.
- [ ] Confirmar o domínio GitHub Pages em **Authentication → Authorized domains** e testar login Google após publicar a atualização.
- [ ] Criar banco Firestore e publicar as regras de `firestore.rules`; o painel VIP já está implementado no frontend.
- [ ] Confirmar que a configuração Web existente em `firebase-config.js` pertence ao projeto Firebase escolhido.
- As regras permitem ao administrador `frostsensi5@gmail.com` ver o diretório mínimo de contas e as concessões VIP (nome, e-mail, plano e datas), sem acesso aos dados de jogo.
- O painel VIP usa somente Firestore; Storage e Cloud Functions não são necessários neste escopo.
- [ ] Decidir como tratar compartilhamento. No modo atual só há exportação manual de arquivo; não há feed público nem compartilhamento dentro do app.
- [ ] Enviar os roteiros, vídeos e arquivos de apresentação. Os guias escritos estão prontos; os vídeos do briefing ainda não foram produzidos.

### Publicação e validação

- [ ] Informar o repositório e a conta GitHub que publicarão o projeto, a branch/pasta de publicação e o endereço final.
- [ ] Definir se será usado domínio próprio e confirmar acesso às configurações de DNS, se aplicável.
- [ ] Publicar por HTTPS no GitHub Pages e validar o endereço final, inclusive quando o site estiver dentro de uma subpasta do repositório.
- [ ] Instalar e testar como PWA em Android e iPhone; verificar abertura offline após a primeira visita e comportamento quando o app for atualizado.
- [ ] Testar em celulares reais: menus, formulários, teclado, avatar, leitura, contraste, acessibilidade e diferentes tamanhos de tela.
- [ ] Testar os fluxos completos: gerar, avaliar, salvar, editar, favoritar, renomear, excluir, comparar, exportar, restaurar e apagar os dados.
- [ ] Aprovar o aviso de privacidade: dados da conta, jogo e registros VIP vão ao Firebase, com uma cópia local por conta no aparelho.
- [ ] Revisar as regras de segurança Firebase e testar Google Auth no endereço final do GitHub Pages.

## Limites que precisam ficar claros

- A tela exige login Google e bloqueia a entrada sem sessão. Para autenticar, Google Auth precisa estar ativo e o domínio final precisa estar autorizado.
- Para sincronizar entre aparelhos, o Firebase precisa estar ativo, com Firestore e regras publicados. Enquanto o serviço estiver indisponível, as alterações ficam na cópia local daquele aparelho.
- O painel só lista quem tiver feito login e tiver seu registro criado no diretório; VIPs são documentos no Firestore.
- O acesso administrativo é conferido pela interface e pelas regras Firestore; o painel lê apenas diretório e registros VIP.

## Próximo passo recomendado

Criar o Firestore, publicar `firestore.rules`, conferir Google Auth e autorizar o domínio GitHub Pages. Depois, publicar o site e testar uma concessão VIP com a conta administradora.

