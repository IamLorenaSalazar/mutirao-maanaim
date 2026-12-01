# Mutirão Maanaim — Inscrição de voluntários

App de inscrição feito para celular, com painel da organização. Os dados ficam numa planilha do Google.

- **Voluntário:** digita o CPF e a data de nascimento, faz a inscrição em 7 passos curtos, e depois consulta, altera ou cancela pelo mesmo caminho.
- **Organização:** usa um link separado, `/interno/`, e entra com usuário (login) e senha.

### Os dois links

| Link | Para quem | Exemplo |
|---|---|---|
| `/` | Voluntários: divulgue no WhatsApp | `https://seu-site.netlify.app/` |
| `/interno/` | Só a organização: não divulgue | `https://seu-site.netlify.app/interno/` |

A página de inscrição não tem nenhum botão para o acesso interno. Quem é da organização também pode se inscrever como voluntário pelo link público. Os buscadores (Google) não mostram a página interna. Cada link pode ser adicionado à tela inicial do celular como um app separado.
- **Perfis:** Administrador (tudo), Visualizador (acompanha as inscrições e filtra por equipe) e outros que você criar no menu **Perfis**, liberando menu por menu (e ações como baixar Excel, ver CPF completo, mudar status e organizar vans). Quem não é Administrador só dá a outros os acessos que ele mesmo tem, e não muda o próprio perfil.

---

## 1. Preparar a planilha do Google (uma vez)

Crie uma planilha **vazia** no Google Sheets, por exemplo "Inscrições Mutirão". Não precisa criar abas nem colunas: o script de conexão faz isso (passo 4).

## 2. Como o app fala com a planilha

O jeito principal é um **script colado na própria planilha** (Apps Script), publicado como **App da Web**. O painel gera esse código já com um **token de segurança**, e só quem tem o token consegue ler e gravar. Não precisa de conta no Google Cloud.

O código fica em [scripts/conexao-apps-script.gs](scripts/conexao-apps-script.gs), mas **copie sempre pelo painel** (aba Conexão → "Copiar código do script"): é lá que o token é colocado.

**Alternativa (avançado):** conta de serviço do Google Cloud. Crie um projeto, ative a **Google Sheets API**, crie uma **conta de serviço** e baixe a chave **JSON**. Na aba Conexão, abra "Avançado", envie o JSON e compartilhe a planilha com o e-mail da conta como **Editor**.

## 3. Publicar no Netlify

O app tem uma parte de servidor (funções do Netlify), então precisa ser publicado por um repositório Git ou pela linha de comando. **Arrastar a pasta para o Netlify não funciona** com as funções.

**Opção A, pelo GitHub (recomendado):** envie esta pasta para um repositório no GitHub. No Netlify, escolha **Add new site → Import an existing project**, selecione o repositório e mantenha as opções que ele detectar (`npm run build` e pasta `dist`).

**Opção B, pela linha de comando:** na pasta do projeto, rode:

```powershell
npx netlify-cli deploy --build --prod
```

### Variáveis de ambiente

No Netlify, em **Site configuration → Environment variables**, crie só estas três:

| Variável | O que colocar |
|---|---|
| `SESSION_SECRET` | um texto aleatório com 40 caracteres ou mais (veja abaixo). **Não mude depois**: ele também protege a chave da planilha salva no painel. |
| `ADMIN_LOGIN` | usuário (login) do primeiro administrador, ex.: `admin` (letras sem acento, números, ponto, hífen ou sublinhado) |
| `ADMIN_SENHA_INICIAL` | senha provisória do primeiro administrador (8+ caracteres, com letras e números) |

Para gerar o `SESSION_SECRET`, rode no computador:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Depois de criar as variáveis, publique de novo (**Deploys → Trigger deploy**).

A conexão com a planilha **não** vai nas variáveis: ela é feita pelo painel, no passo seguinte. Se preferir, `GOOGLE_SHEET_ID`, `GOOGLE_SERVICE_ACCOUNT_EMAIL` e `GOOGLE_PRIVATE_KEY` ainda funcionam como alternativa, mas a conexão salva no painel tem prioridade.

### Opcional: inscrição e painel em dois sites separados

Dá para publicar o mesmo repositório **duas vezes** no Netlify: um site só com a inscrição (link para os voluntários) e outro só com o painel. Os dois usam a mesma planilha, a mesma conexão salva no painel, os mesmos limites anti-robô e a mesma contagem de visitas.

| | Site do painel (ex.: `mutirao-interno.netlify.app`) | Site da inscrição (ex.: `mutirao.netlify.app`) |
|---|---|---|
| O que publica | só `/interno/` (a raiz leva para lá) | só `/` (não tem login nem rotas do painel) |
| `SITE_ALVO` | `interno` | `publico` |
| `SESSION_SECRET` | o seu | **o mesmo** do site do painel |
| `ADMIN_LOGIN` e `ADMIN_SENHA_INICIAL` | sim | não precisa |
| `BLOBS_SITE_ID` | não | o **Site ID** do site do painel |
| `BLOBS_TOKEN` | não | um token de acesso pessoal do Netlify |

Passo a passo:

1. Crie o **site do painel** a partir do repositório, com as variáveis da coluna do painel. Faça o primeiro acesso e conecte a planilha (passo 4).
2. Copie o **Site ID** dele: Site configuration → General → Site details.
3. Crie um token em **User settings → Applications → Personal access tokens** (dê um nome como "mutirão inscrição"). Esse token dá acesso à sua conta do Netlify: guarde só na variável e não compartilhe.
4. Crie o **site da inscrição** a partir do **mesmo repositório**, com as variáveis da coluna da inscrição, e publique.

Cada push no repositório atualiza os dois sites. Se usar as variáveis `GOOGLE_*` em vez da conexão pelo painel, coloque-as nos dois sites.

Sem `SITE_ALVO`, o site continua publicando as duas páginas juntas, como na tabela "Os dois links".

## 4. Primeiro acesso e conexão com a planilha

1. Abra o link interno (`https://seu-site.netlify.app/interno/`) e entre com `ADMIN_LOGIN` e `ADMIN_SENHA_INICIAL`.
2. Como ainda não há planilha, o app abre em **modo de configuração**: o menu aparece completo, mas só a aba **Conexão** funciona até a planilha ser conectada. As inscrições ficam fechadas enquanto isso.
3. Na aba **Conexão**, siga o passo a passo da tela:
   - clique em **Copiar código do script** (o código já vem com o seu token);
   - na planilha, vá em **Extensões › Apps Script**, apague o que estiver lá, cole e **salve**;
   - clique em **Implantar › Nova implantação** → engrenagem → **App da Web**. **Executar como: Eu. Quem pode acessar: Qualquer pessoa.** Implante e autorize (se aparecer "App não verificado": **Avançado › Acessar (não seguro)**, é o seu próprio script);
   - copie a **URL do app da Web** (termina em `/exec`) e cole no painel;
   - clique em **Testar conexão**. O script cria as abas e colunas, e o app mostra o nome da planilha. Se algo estiver errado, o app diz o quê (token diferente, acesso não liberado para "Qualquer pessoa", URL errada…);
   - clique em **Salvar conexão**.
4. O app pede para entrar de novo, com o mesmo usuário e senha inicial. Na primeira entrada ele pede para você criar uma senha nova; a senha inicial deixa de valer.
5. Na aba **Eventos**, crie o mutirão: data, horários da van, lugares por van, avisos e link do grupo de WhatsApp. Com o evento **Aberto**, a inscrição já aparece para todos.
6. Em **Aparência**, envie o logo e ajuste as cores (o padrão é o azul-marinho e o vermelho da ICM).
7. Em **Usuários**, crie os responsáveis de equipe com o perfil **Visualizador**. O app mostra uma senha provisória; passe para a pessoa, que vai criar a própria senha no primeiro acesso.

**Sobre a aba Conexão:**
- Só o perfil **Administrador** vê e altera.
- A URL e o token (ou a chave da conta de serviço) ficam guardados criptografados no Netlify (Netlify Blobs), fora da planilha. O token não aparece de novo na tela.
- **Gerar código novo** (na aba Conexão) cria outro token: cole o código novo na planilha, salve e faça uma **nova implantação** antes de salvar no painel.
- **Trocar de planilha:** os dados da planilha antiga não são apagados nem copiados. O app passa a usar a nova, inclusive os usuários dela.
- **Acesso de emergência:** se um dia a planilha parar de responder (por exemplo, o script for apagado ou a implantação desativada), entre de novo com `ADMIN_LOGIN` e `ADMIN_SENHA_INICIAL`. Esse acesso só funciona enquanto a planilha estiver fora do ar, e só abre a aba Conexão.

## 5. Como usar a planilha

- **Status:** a coluna `status` da aba **Inscricoes** tem uma lista (Pendente, Confirmada, Recusada, Cancelada). Toda inscrição nova entra como **Pendente**. Você pode confirmar pela planilha ou pelo painel; o voluntário vê o resultado ao consultar pelo CPF.
- **Pode** ordenar, filtrar, colorir e adicionar colunas novas à direita.
- **Não** renomeie as abas nem os nomes da primeira linha. É por eles que o app encontra cada informação.
- **Não** apague linhas da aba Usuarios nem da aba Eventos pela planilha. Use o painel.
- O painel atualiza sozinho a cada 30 segundos. Mudanças feitas na planilha aparecem no app em até 30 segundos.

## 6. Organização das vans

Na aba **Vans**, escolha Ida (e o horário) ou Volta. Escreva o número da van ao lado de cada pessoa e toque em **Salvar**. O app avisa quando uma van passa do número de lugares. Depois, **Baixar Excel das vans** gera uma planilha com uma aba por horário de ida e uma aba da volta, já ordenadas por van e ponto de embarque.

## 6b. Perguntas extras no formulário

Na aba **Perguntas extras**, crie perguntas além das fixas, como tamanho de camiseta ou restrição alimentar.

- **Tipos de resposta:** texto curto, texto longo, número, sim ou não, escolher uma opção, escolher várias opções, data e telefone.
- **Onde aparece:** dentro de um dos passos (Seus dados, Igreja, Volta etc.) ou num passo próprio, "Mais informações", logo antes da conferência. Esse passo só aparece se tiver alguma pergunta nele.
- **Vale para:** todos os eventos ou só um.
- **Configurações da pergunta:** você define se a resposta é obrigatória e pode escondê-la sem apagar. Ao lado de cada pergunta aparece uma prévia de como o voluntário vai ver.
- **Na planilha:** cada pergunta vira uma coluna na aba **Inscricoes**, com nome começando por `x_` (ex.: `x_tamanho_da_camiseta`). O nome da coluna é criado uma vez e não muda, mesmo se você reescrever a pergunta.
- **Respostas já dadas:** apagar ou esconder uma pergunta só a tira do formulário. As respostas continuam na planilha.
- **No painel:** as respostas aparecem nos detalhes de cada inscrição e no Excel. As perguntas de opção ganham uma tabela de contagem no **Resumo**.
- **Formulário aberto no celular:** se alguém estiver com o formulário aberto quando você criar uma pergunta obrigatória, o app atualiza e leva a pessoa até a pergunta nova na hora de enviar.

## 6c. Usar como aplicativo no celular

O site já abre com cara de aplicativo: barra no topo com botão de voltar, uma pergunta por tela e o botão principal sempre embaixo. Para ter o ícone na tela inicial:

- **Android (Chrome):** abra o link, toque no menu ⋮ → **Adicionar à tela inicial** (ou **Instalar app**).
- **iPhone (Safari):** abra o link, toque em **Compartilhar** → **Adicionar à Tela de Início**.

Depois disso, ele abre em tela cheia, sem a barra de endereço. Os ícones ficam em `public/icones`. Para gerá-los de novo, rode `node scripts/gerar-icones.mjs`.

## 6d. Acompanhar visitas

No menu **Acompanhar visitas** (perfis com "Ver inscrições"):
- **Ao vivo** (atualiza a cada 5 s): quantas pessoas estão com o link aberto agora e em qual tela.
- **Caminho do dia:** abriram → CPF → formulário → conferir → enviaram, com a porcentagem de cada etapa.
- **Onde desistiram:** em qual passo as pessoas abandonaram.
- **Gráficos:** visitas e inscrições minuto a minuto (última hora) e por hora no dia.
- **Origem e aparelhos:** de onde vieram e com que aparelho, e quantas vezes alguém esperou na fila.
- **Dias anteriores:** escolha a data no topo.

**Dica:** divulgue o link com `?origem=whatsapp` no fim (ex.: `https://seu-site.netlify.app/?origem=whatsapp`) para a origem aparecer certinha. Use `?origem=instagram` e assim por diante para cada canal.

As visitas ficam guardadas no Netlify (Netlify Blobs), **não na planilha**, então não disputam a fila das inscrições. São **anônimas**: não há CPF, nome, IP nem cookies. Cada aba do navegador recebe um código aleatório.

## 7. Segurança e LGPD

- **Senhas:** guardadas de forma que nem quem abre a planilha consegue lê-las. Após 5 senhas erradas, o acesso fica bloqueado por 15 minutos. A sessão expira em 8 horas.
- **Acesso aos dados:** o voluntário só vê a própria inscrição, e só informando **CPF e data de nascimento**. O Visualizador não vê CPF completo nem data de nascimento.
- **Validação:** o servidor confere todos os dados de novo, mesmo que alguém tente burlar o site.
- **A planilha nunca fica exposta:** o navegador só fala com o site (`/api`). Quem fala com a planilha é o servidor do Netlify, por HTTPS, com o token. O token e a URL do script não aparecem no site.
- **Sem fórmulas vindas do formulário:** textos que começam com `=`, `+`, `-` ou `@` são limpos no servidor, e o script (versão 3) grava tudo como texto. Assim ninguém consegue plantar uma fórmula que mande dados da planilha para fora.
- **Contra robôs:** no máximo 60 inscrições novas por endereço de internet a cada 10 minutos, 60 consultas por endereço e 8 datas de nascimento erradas por CPF (depois disso, espera 15 minutos).
- **Link do grupo de WhatsApp:** só aparece para quem já se inscreveu.
- **Prazo:** depois que o evento é fechado, o voluntário não altera nem cancela sozinho; precisa falar com a organização.
- **Quem pode abrir a planilha:** só organizadores. Quem edita a planilha vê todos os dados e o token no Apps Script. Se alguém sair da equipe ou o token vazar, use **Gerar com token novo** na aba Conexão.
- **Variáveis do Netlify:** use uma `ADMIN_SENHA_INICIAL` forte e nunca troque a `SESSION_SECRET` depois de conectar a planilha (ela protege a conexão salva).
- **Depois do evento:** feche o evento e use **Eventos → Apagar dados pessoais**. Os números dos relatórios continuam.

## 8. Testar no computador

```powershell
npm install
```

```powershell
npm run dev
```

O arquivo `.env.local` já vem configurado para guardar os dados em `.data/planilha.json`, sem usar o Google. A senha do administrador de teste está anotada no próprio `.env.local`.

## 9. Muitas pessoas ao mesmo tempo

- **Uma gravação por vez:** a planilha grava uma inscrição de cada vez, para uma não apagar a outra. Quando muita gente envia junto, forma-se uma fila curta.
- **Novas tentativas automáticas:** o celular da pessoa tenta de novo sozinho, de forma espaçada, por até ~45 s. Enquanto isso aparece "Muitas pessoas enviando agora…", e os dados preenchidos ficam salvos no aparelho.
- **Sem inscrição em dobro:** cada envio tem um código próprio, e o script confere e grava de uma vez só. Nem a mesma pessoa enviando de dois celulares ao mesmo tempo gera duas inscrições.
- **Pode ordenar a planilha:** as alterações procuram a linha pelo código da inscrição (coluna `id`), não pela posição. Ordenar ou filtrar a planilha não faz uma alteração cair na linha errada.
- **Limites do Google:** cerca de 30 execuções simultâneas do script; o app espera e tenta de novo quando passa disso. Para milhares de pessoas se inscrevendo no mesmo minuto, vale migrar os dados para um banco de dados.

### Atualizar o script da planilha

Quando o app ganhar melhorias no script (como estas), atualize **mantendo a mesma URL**:

1. No painel, aba **Conexão**: clique em **Copiar código atualizado**. Ele já vem com o mesmo token. A aba avisa quando o script da planilha estiver desatualizado.
2. Na planilha: **Extensões › Apps Script**, apague tudo, cole e **salve**.
3. **Implantar › Gerenciar implantações** → ícone de lápis → em **Versão**, escolha **Nova versão** → **Implantar**. A URL e o token continuam os mesmos: não precisa mexer em mais nada.

(Só use **Gerar com token novo** se o código vazou ou se vai trocar de planilha. Nesse caso, depois de implantar, clique em **Salvar conexão** no painel.)
