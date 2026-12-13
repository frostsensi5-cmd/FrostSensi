# Frost Sensi — pendências para aprovação do cliente

## Escopo confirmado

- O app deve funcionar no celular e pode ser hospedado no GitHub Pages.
- Decisão atualizada: login apenas com Google e dados sincronizados pelo Firebase. Isso substitui a decisão anterior de manter tudo exclusivamente no aparelho.
- E-mail único do administrador informado: `frostsensi5@gmail.com`.
- O manifesto PWA e o cache da interface podem apoiar instalação e uso offline; a sincronização dos dados no Firebase dependerá de conexão.
- O visual segue uma estética premium de gelo e noite: preto, azul elétrico, cristais, brilho contido e navegação de alto contraste.
- O logo enviado foi incluído no painel, no destaque da página inicial e na identidade da aba do navegador; a paleta foi ajustada para o preto e o azul elétrico do logo.
- Créditos solicitados: patrocínio Egoísta, criador Oliver Manoel e parceria Pegasus Websites.

## Já existe no protótipo

- Identidade visual renovada em preto, azul elétrico e tons de gelo, com molduras nos logos do painel; o favicon usa o PNG original fornecido.
- Navegação reorganizada por tarefa, com menu móvel acessível por toque e teclado.
- Página VIP apresentada com clareza como “Planos previstos”; não há preços fictícios, checkout nem promessa de benefício ativo.
- Painel do jogador responsivo com perfil local, avatar, aparelho, gerador, biblioteca, histórico, comparação, VIP informativa, guias e Central Frost individual.
- Geração determinística com regras visíveis, explicação, teste e feedback.
- Edição, renomeação, favoritos, exclusão e comparação de configurações.
- Dados salvos no navegador e opções locais para exportar e restaurar backup JSON.
- `manifest.json`, botão de instalação PWA, instruções para iPhone e cache de arquivos estáticos.
- Guia com os passos para criar o projeto Firebase e ligar o app Web.
- Créditos incluídos no painel e nos guias.

## Pendências para fechar com o cliente

### Decisões de produto

- [ ] Aprovar a aplicação do logo recebido e confirmar slogan, se houver, e outros arquivos oficiais da marca.
- [ ] Aprovar a grafia e o local de exibição dos créditos: Egoísta, Oliver Manoel e Pegasus Websites; enviar logos, se houver.
- [ ] Definir a escala oficial de sensibilidade do Free Fire, os valores iniciais e os aparelhos/jogadores que serão usados para calibrar as regras. Os números atuais são apenas uma hipótese transparente para teste.
- [ ] Confirmar se a página “Planos previstos” deve permanecer como apresentação ou ser removida. Se for mantida, enviar preços, benefícios, duração, renovação e cancelamento. Sem conexão externa, o app não confirma compras, assinaturas ou licenças e não pode liberar benefícios pagos com segurança.
- [ ] Criar projeto Firebase e registrar o app Web; ativar Google Auth e Firestore. Ativar Storage se os avatares também forem sincronizados.
- [ ] Informar a configuração pública do app Web (`apiKey`, `authDomain`, `projectId`, `appId` etc.) e o domínio final do GitHub Pages. Não enviar chave de service account nem chave privada.
- Escopo do painel definido: `frostsensi5@gmail.com` verá somente métricas gerais, sem acesso aos perfis individuais.
- [ ] Criar uma função agregadora no Firebase para atualizar totais sem revelar documentos pessoais dos jogadores.
- [ ] Confirmar se, no primeiro login Google, o app deve migrar automaticamente os dados locais já existentes para a conta Firebase.
- [ ] Decidir como tratar compartilhamento. No modo atual só há exportação manual de arquivo; não há feed público nem compartilhamento dentro do app.
- [ ] Enviar os roteiros, vídeos e arquivos de apresentação. Os guias escritos estão prontos; os vídeos do briefing ainda não foram produzidos.

### Publicação e validação

- [ ] Informar o repositório e a conta GitHub que publicarão o projeto, a branch/pasta de publicação e o endereço final.
- [ ] Definir se será usado domínio próprio e confirmar acesso às configurações de DNS, se aplicável.
- [ ] Publicar por HTTPS no GitHub Pages e validar o endereço final, inclusive quando o site estiver dentro de uma subpasta do repositório.
- [ ] Instalar e testar como PWA em Android e iPhone; verificar abertura offline após a primeira visita e comportamento quando o app for atualizado.
- [ ] Testar em celulares reais: menus, formulários, teclado, avatar, leitura, contraste, acessibilidade e diferentes tamanhos de tela.
- [ ] Testar os fluxos completos: gerar, avaliar, salvar, editar, favoritar, renomear, excluir, comparar, exportar, restaurar e apagar os dados.
- [ ] Aprovar o aviso de privacidade atualizado: dados do jogador serão enviados ao Firebase para sincronização.
- [ ] Revisar as regras de segurança Firebase e testar Google Auth no endereço final do GitHub Pages.

## Limites que precisam ficar claros

- A tela agora exige login Google e bloqueia a entrada sem sessão, mas o botão fica desativado até o projeto Firebase ser criado e configurado.
- A versão deste pacote ainda salva os dados no navegador; o Firestore e a sincronização não estão ativos.
- A futura sincronização enviará dados à infraestrutura Firebase. O cache PWA offline não substitui o banco remoto.
- O acesso administrativo precisa ser garantido por regras Firebase, além da verificação de e-mail na interface; o painel deverá ler apenas métricas agregadas.

## Próximo passo recomendado

Criar o projeto Firebase, ativar Google Auth, compartilhar a configuração pública do app Web e informar o domínio GitHub Pages. O escopo do painel já está definido como métricas gerais, sem perfis individuais. Depois disso, ligar Firestore, publicar regras e decidir como migrar dados locais.

