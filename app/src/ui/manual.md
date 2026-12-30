# Manual do Leaf

O Leaf abre, mostra e edita arquivos **.md** (Markdown) e **.txt**, que são textos comuns. Você vê o documento já formatado, e o arquivo continua podendo ser aberto em qualquer outro programa.

Este manual é um documento como os outros: pode mexer nele à vontade para experimentar. Só vira arquivo se você salvar.

## Todos os atalhos

No Mac, use a tecla ⌘ no lugar do Ctrl.

| O que faz | Atalho |
| --- | --- |
| Abrir arquivo | Ctrl+O |
| Salvar | Ctrl+S |
| Salvar como | F12 |
| Imprimir | Ctrl+P |
| Localizar e substituir | Ctrl+F |
| Ir para o próximo achado, ou o anterior | F3 ou Shift+F3 |
| Desfazer | Ctrl+Z |
| Refazer | Ctrl+Y ou Ctrl+Shift+Z |
| Negrito | Ctrl+B |
| Itálico | Ctrl+I |
| Riscado | Ctrl+Shift+X |
| Marca-texto | Ctrl+Shift+H |
| Sublinhado | Ctrl+U |
| Sobrescrito | Ctrl+Shift+6 |
| Subscrito | Ctrl+Shift+5 |
| Limpar formatação | Ctrl+\ |
| Código | Ctrl+E |
| Link | Ctrl+K |
| Cabeçalho | Ctrl+Shift+2 |
| Lista numerada | Ctrl+Shift+7 |
| Lista | Ctrl+Shift+8 |
| Lista de tarefas | Ctrl+Shift+9 |
| Citação | Ctrl+Shift+. |
| Nota de rodapé | Ctrl+Shift+F |
| Abrir o menu do que inserir | / |
| Procurar um emoji | : e o nome |
| Escolher o texto inteiro | Ctrl+A |
| Escolher o texto e o título | Ctrl+Shift+A |
| Mudar o parágrafo, o item ou a tabela de lugar | Alt+↑ ou Alt+↓ |
| Mostrar ou esconder o sumário | Ctrl+Shift+E |
| Recolher ou abrir a seção | Ctrl+Shift+[ ou Ctrl+Shift+] |
| Recolher ou abrir todas as seções | Ctrl+Alt+[ ou Ctrl+Alt+] |
| Colar só o texto, sem a formatação | Ctrl+Shift+V |
| Esconder os sinais do Markdown | Esc |

Estes valem **só no Leaf instalado**, porque no navegador as mesmas teclas são dele:

| O que faz | Atalho |
| --- | --- |
| Nova aba | Ctrl+T |
| Arquivos recentes | Ctrl+Shift+O |
| Renomear o arquivo | F2 |
| Fechar a aba | Ctrl+W ou Ctrl+F4 |
| Reabrir a última aba fechada | Ctrl+Shift+T |
| Próxima aba, ou a anterior | Ctrl+Tab ou Ctrl+Shift+Tab |
| Ir a uma aba pela posição | Ctrl+1 a Ctrl+8 |
| Ir à última aba | Ctrl+9 |
| Mudar a aba de lugar | Ctrl+Shift+PageUp ou Ctrl+Shift+PageDown |
| Nova janela | Ctrl+N |
| Fechar a janela | Ctrl+Shift+W |
| Aumentar ou diminuir a tela (zoom) | Ctrl++ ou Ctrl+- |
| Voltar ao tamanho normal | Ctrl+0 |
| Tela cheia, ou sair dela | F11 |

## Abrir, salvar e fechar

- **Abrir:** Ctrl+O, ou "Abrir arquivo" no menu dos três tracinhos, no alto à direita. O Leaf abre .md, .markdown e .txt.
- **Com dois cliques:** no Leaf instalado, um .md ou .txt da pasta abre numa aba. Se o Windows abrir outro programa, clique no arquivo com o botão direito, vá em "Abrir com", "Escolher outro aplicativo", e marque o Leaf como "Sempre".
- **Salvar:** Ctrl+S. Na primeira vez de um documento novo, o Leaf pergunta onde guardar.
- **Salvar como:** F12, ou pelo menu. Você escolhe a pasta e o nome, e passa a trabalhar no arquivo novo. O de antes fica como estava.
- **Abrir e salvar sem mudar nada** devolve o arquivo igual.
- **Textos antigos:** o Leaf abre também os que não são UTF-8, o formato de hoje, com os acentos certos. O pé da tela avisa que, ao salvar, o arquivo passa para UTF-8.
- Ao fechar uma aba com mudanças por salvar, o Leaf pergunta antes. Ao fechar o Leaf instalado, não: ele guarda tudo sozinho (veja abaixo). Se outro programa mexeu no mesmo arquivo, ele também pergunta antes de gravar por cima.

Só no Leaf instalado:

- **Arquivos recentes:** no menu, ou Ctrl+Shift+O. São os últimos 15 que você abriu e que ainda existem.
- **Renomear:** F2, ou o botão direito na aba. Se já houver um arquivo com o nome, o Leaf não passa por cima dele.
- **Mover para outra pasta:** o botão direito na aba.

> [!IMPORTANT] Instalado ou no navegador
> No Leaf instalado no Windows, tudo se grava no próprio arquivo. No navegador, varia: no Chrome e no Edge do computador, o Leaf também grava no próprio arquivo e deixa escolher a pasta. No Firefox, no Safari e na maioria dos celulares isso não é permitido: salvar baixa uma cópia para a pasta de downloads.

## Salvamento automático

Só no Leaf instalado no Windows. Enquanto você escreve, o Leaf guarda sozinho uma cópia do que ainda não foi salvo. Pode fechar o Leaf sem salvar: na próxima vez, tudo abre de novo. O seu arquivo só muda com o Ctrl+S.

- **Onde ficam:** no menu, em **Salvamento automático**, você vê a pasta e pode escolher outra, como uma do Google Drive. Se a pasta sumir, o Leaf avisa e guarda neste computador até ela voltar.
- **A chave:** as cópias são criptografadas, e só a chave as abre. Clique em **Salvar a chave** e guarde o arquivo fora da pasta das cópias.
- **Em outro computador:** instale o Leaf, escolha a mesma pasta e clique em **Usar uma chave salva**.
- **Recuperar:** o que você fechou sem salvar, e o que já foi salvo, fica na lista por 30 dias.
- **Baixar tudo em .md:** grava os textos das cópias numa pasta, sem criptografia, para ler em qualquer programa.
- **Dois computadores:** se o mesmo texto mudar nos dois, o Leaf pergunta qual deve ficar. O outro vai para a lista de recuperar.

> Sem a chave e sem o computador em que ela está, ninguém recupera as cópias, nem quem fez o Leaf.

## Os documentos do SEMPER

Só no Leaf instalado. No menu, escolha **Entrar no SEMPER** e use o mesmo e-mail e a mesma senha do site. Se você usa as duas etapas, o Leaf pede o código do aplicativo. A senha não fica guardada.

As pastas do SEMPER aparecem à esquerda, com tudo o que você vê no site, menos as anotações arquivadas.

- **Abrir:** clique na anotação. Ela abre numa aba.
- **Salvar:** o Leaf salva sozinho no SEMPER pouco depois que você para de escrever. Ctrl+S salva na hora. No pé da janela aparece se já está salvo e, se não, por quê.
- **Criar:** o **+** ao lado de uma pasta faz uma anotação nela. Ela passa a existir no SEMPER quando você escreve algo. Sem título, fica lá como "Sem título".
- **Mudar de pasta:** botão direito na aba, "Mover para outra pasta".
- **Guardar uma cópia no computador:** F12. A aba continua sendo a do SEMPER.
- **Esconder as pastas:** no menu.

Se alguém mudar a mesma anotação enquanto você escreve, o Leaf pergunta qual fica antes de gravar.

### Sem internet

Ao entrar na conta, o Leaf oferece guardar neste computador todos os documentos que você vê no SEMPER. Você escolhe a pasta, que precisa estar vazia, e cria um PIN de quatro números. Dá para fazer isso depois, em **SEMPER sem internet**, no menu.

- **Abrir:** sem internet, o Leaf pede o PIN na barra das pastas. Os documentos comuns continuam abrindo sem ele.
- **Escrever:** o que você muda fica guardado neste computador e sobe sozinho quando a conexão volta. Pode fechar o Leaf antes disso: ele termina na próxima vez que abrir com internet. Se outra pessoa tiver mudado o mesmo texto, o Leaf pergunta qual fica.
- **Prazo:** depois de 15 dias sem conexão, é preciso conectar uma vez.
- **PIN errado:** cinco erros seguidos travam até conectar. Esqueceu? Com internet, troque o PIN na mesma janela.
- **Os arquivos** são criptografados, levam o código do documento no nome e só abrem no Leaf deste computador. Se você apagar um, nada muda no SEMPER, e o Leaf o baixa de novo. Mas o que nele ainda não tinha subido se perde.

Se você não guardar neste computador, **não feche o Leaf antes de a conexão voltar**: o que ainda não subiu se perde. O Leaf pergunta antes de fechar.

As abas do SEMPER não voltam sozinhas na próxima vez.

Responsável, etiquetas e itens ligados se mudam no site. **Sair do SEMPER**, no menu, tira os documentos dele da tela, apaga os que estavam guardados aqui e vale só para este computador.

## As abas

Cada documento fica numa aba. O **+** abre uma em branco, e o **x** fecha. Clicar numa aba com o botão do scroll do mouse também a fecha, mesmo que ela não esteja na frente. O ponto verde ao lado do nome quer dizer que há mudanças por salvar.

Quando há muitas abas, use a roda do mouse em cima delas para ver as outras, ou a **setinha** à esquerda, que lista todos os documentos abertos.

- **Mudar a ordem:** arraste a aba para o lado.
- **Botão direito na aba:** fechar, fechar as outras e reabrir a última fechada. No Leaf instalado, também renomear, mover para outra pasta, levar para uma nova janela, copiar o endereço e mostrar na pasta.
- **Reabrir** uma aba que você fechou sem salvar traz de volta o que estava escrito, enquanto a janela não for fechada.

## Duas janelas lado a lado

No Leaf instalado, aperte Ctrl+N para abrir outra janela, ou leve uma aba para uma janela nova pelo botão direito.

Para levar uma aba para uma janela que já está aberta, **arraste a aba e solte em cima da outra janela**, ou use o botão direito e "Levar para a janela". Vai tudo junto, também o que não foi salvo.

Para pôr as duas lado a lado, use a tecla Windows com a seta para a esquerda numa e para a direita na outra.

O mesmo arquivo não abre em duas janelas: o Leaf vai até a que já o tem. A largura do texto e o tema valem para todas.

## O endereço do arquivo

Logo abaixo das abas aparece onde o documento está, com o nome realçado. No Leaf instalado, é o caminho completo. No navegador, por segurança, ele só conta ao Leaf o **nome** do arquivo, e não a pasta. Por isso aparece "Pasta não informada". "Ainda sem arquivo" quer dizer que o documento nunca foi salvo.

## Onde clicar

- Clique ao lado do texto, fora da área em que se escreve: o cursor vai para a linha dessa altura.
- Clique abaixo da última linha escrita: o Leaf cria uma linha nova ali.

## Formatar o texto

Escolha um trecho com o mouse. Aparece uma barra com **negrito**, *itálico*, ~~riscado~~ e **três pontinhos**, que abrem as outras opções, cada uma com o atalho ao lado.

Sem nada escolhido, use o atalho: aperte Ctrl+B, por exemplo, e o que você escrever em seguida já sai em negrito. Aperte de novo a mesma opção para tirar a formatação.

**Limpar formatação** tira o negrito, a cor e os outros destaques do trecho escolhido ou, sem trecho, da linha inteira. Os títulos, as listas e os links ficam.

O sublinhado, o sobrescrito (m<sup>2</sup>) e o subscrito (H<sub>2</sub>O) não têm sinal próprio no Markdown. O Leaf os escreve no arquivo como o HTML faz, e o GitHub e o Obsidian também os mostram.

**Emojis:** escreva dois-pontos e o começo do nome, como `:foguete`, e escolha na lista.

Para o link, escolha o trecho, aperte Ctrl+K e escreva o endereço. Para abrir um link, segure o Ctrl e clique nele.

## Ver os sinais do Markdown

Dê **dois cliques** numa linha. Os sinais dela aparecem no próprio texto: o "##" do título, o "- [ ]" da tarefa, o "**" do negrito. Ali você pode apagar e escrever neles.

Eles se escondem quando você vai para outra linha ou aperta Esc.

## O menu "/"

Escreva **/** no começo de uma linha ou depois de um espaço. Abre a lista do que dá para inserir. Continue escrevendo para procurar pelo nome, ande com as setas e escolha com Enter.

| Opção | Sinal no arquivo |
| --- | --- |
| Título 1 a Título 6 | # a ###### |
| Texto comum | nenhum |
| Lista | - |
| Lista numerada | 1. |
| Lista de tarefas | - [ ] |
| Citação | > |
| Caixa: Nota, Dica, Importante, Atenção ou Cuidado | > [!NOTE] e outros |
| Nota de rodapé | [^1] |
| Tabela | traços e barras |
| Bloco de código | três crases |
| Linha divisória | --- |
| Emoji | : e o nome |

Quem já conhece os sinais pode escrevê-los direto.

## Listas e tarefas

- Enter cria o próximo item.
- Enter num item vazio sai da lista.
- Backspace no começo do item tira a bolinha.

- [x] Clique na caixinha para marcar
- [ ] e clique de novo para desmarcar

## Tabelas

Clique numa célula e escreva.

- **Tab** e **Shift+Tab** vão para a célula seguinte e para a anterior.
- **Enter** desce uma linha. Na última, cria outra.
- **As setas** para cima e para baixo mudam de linha, e **Esc** sai da tabela.
- Embaixo dela aparecem os botões + Linha, + Coluna, Tirar linha, Tirar coluna e Tirar tabela.
- Os três botões do meio alinham a coluna à esquerda, no centro ou à direita. Clicar de novo no que está marcado tira o alinhamento.
- Para mudar uma linha ou uma coluna de lugar, passe o mouse nela e arraste a alça que aparece na borda. Pelo teclado, use Alt e as setas. O cabeçalho fica sempre no alto.

Dentro da célula valem negrito, itálico, riscado, marca-texto, sublinhado, sobrescrito, subscrito, código e limpar formatação. As outras opções não valem ali.

## Copiar e colar com a formatação

O que você copia do Leaf vai com a formatação para o Word, o e-mail e outros programas. Num programa de texto simples, vai o Markdown.

O que você copia do Word, do Google Docs, do Excel ou de uma página entra no Leaf já formatado: negrito, títulos, listas, tabelas e links. Uma lista dentro de outra fica num nível só. Para colar só o texto, use **Ctrl+Shift+V**.

## Imprimir e exportar

No menu dos três tracinhos:

- **Imprimir** (Ctrl+P) abre a janela da impressora, em folha A4.
- **Exportar em PDF** grava o documento em PDF. No navegador esta opção não aparece: use Imprimir e escolha "Salvar como PDF".
- **Exportar em HTML** grava uma página que abre em qualquer navegador.

O arquivo exportado é uma cópia: o seu documento continua o mesmo. Ele sai sempre em fundo branco, com o texto todo, mesmo com seções recolhidas.

## O sumário e as seções

**Mostrar o sumário**, no menu, abre a lista dos títulos ao lado do texto. Clique num título para ir até ele.

Para recolher uma seção, passe o mouse no título e clique na setinha à esquerda. O texto dela vira três pontinhos: clique neles para abrir. Recolher muda só a tela, e não o arquivo.

## Mudar partes do texto de lugar

Passe o mouse num parágrafo, num item, numa tabela ou num título e arraste os pontinhos que aparecem à esquerda. Uma linha verde mostra onde ele vai cair, e Esc desiste. Um título recolhido leva a seção inteira. As listas numeradas são contadas de novo.

Pelo teclado, **Alt+↑** e **Alt+↓** mudam de lugar a parte em que o cursor está, ou todas as que você escolheu.

## Caixas de destaque e notas de rodapé

> [!TIP] O título da caixa é opcional
> Enter continua dentro da caixa.

A nota de rodapé[^1] põe um número no texto e abre o lugar dela no fim. Clique no número para ir até a nota, e no número da nota para voltar. Se você apagar o número, a nota do fim continua lá, e os números não mudam sozinhos.

## Localizar e substituir

Ctrl+F abre a busca no alto do texto. Ela procura só no que se vê: os sinais escondidos ficam de fora. Dá para diferenciar maiúsculas, procurar só a palavra inteira, e substituir um por um ou todos de uma vez. Esc fecha.

## A largura do texto

No menu dos três tracinhos: Estreita, Normal, Larga ou Janela inteira. A escolha vale para todos os documentos e fica guardada neste aparelho.

## A letra e o zoom

No mesmo menu você escolhe a **letra** (Lato, a do aparelho, com serifa ou de máquina), o **tamanho** e o **espaço entre as linhas**. Isso muda só como o texto aparece para você, e não o arquivo.

O **zoom** aumenta a tela inteira, com os menus: Ctrl++ e Ctrl+-, ou segure o Ctrl e gire a roda do mouse. Quando ele não está no normal, o pé da tela mostra quanto é; clique ali para voltar.

## O corretor ortográfico

As palavras com erro aparecem sublinhadas. Clique nelas com o botão direito para ver as sugestões. O corretor é o do Windows ou do navegador, nos idiomas que estiverem instalados nele. Para desligar, use **Corretor ortográfico** no menu. Ele não olha os blocos de código.

## O tema claro ou escuro

No mesmo menu: Automático, Claro ou Escuro. O automático segue o tema do seu aparelho ou do navegador. A escolha também fica guardada neste aparelho e não muda nada nos arquivos.

## As versões novas

O Leaf instalado procura versões novas no GitHub, onde ele é publicado, e as baixa sozinho. Quando uma está pronta, o pé da tela avisa, e ela se instala quando você fecha o programa. Nada do que você escreve é enviado.

## Licença

No menu, **Sobre o Leaf** mostra a versão que você está usando, o autor e a licença.

Copyright (C) 2026 Mateus Freitas Gonçalves. O Leaf é software livre, sob a [licença AGPL-3.0](https://github.com/Crime-Organization/leaf/blob/main/LICENSE), e vem sem garantia nenhuma. O código está em [github.com/Crime-Organization/leaf](https://github.com/Crime-Organization/leaf).

## No celular ou no tablet

A barra de formatação fica no alto, com todas as opções. Um toque numa linha já mostra os sinais dela.

## O que o Leaf não faz

- Não grava sozinho no seu arquivo: use Ctrl+S. O salvamento automático do Leaf instalado guarda uma cópia à parte. No navegador, ele não existe.
- No navegador, não reabre as abas depois que você fecha a janela ou recarrega a página.
- Não abre uma pasta inteira: os arquivos se abrem um por um. No navegador, também não mostra a pasta do arquivo.
- Não mostra imagens.
- Não faz uma lista dentro de outra.
- Só abre os documentos do SEMPER sem internet se você os guardou neste computador.
- No navegador, F12 é também a tecla das ferramentas de desenvolvedor do navegador. Com o Leaf aberto, ela salva; as ferramentas continuam no Ctrl+Shift+I.

[^1]: Esta é a nota de rodapé do exemplo.
