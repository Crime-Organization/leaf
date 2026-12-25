# Como trabalhar neste repositório

Instruções para quem mexer no Leaf, humano ou agente.

## O que nunca fazer

- **Não editar o repositório `Crime-Organization/semper`.** Sem push, sem merge no `main`, sem pull request. O SEMPER tem dados reais de clientes sob a LGPD e um erro lá não tem desfazer.
- Quando algo precisar mudar no SEMPER (por exemplo, a coluna `versao` em `anotacoes`), siga a seção [Trabalhar no SEMPER](#trabalhar-no-semper) abaixo. O trabalho fica no seu ramo, aqui, e quem envia ao GitHub é o Claude Code.
- Não aplicar migração no banco de produção do SEMPER. Isso é sempre do dono, pelo roteiro dele.
- Nunca gravar segredo, chave `service_role`, token ou dado de cliente neste repositório. **Ele é público.**

## Trabalhar no SEMPER

Regras do dono, valem sempre que a tarefa for no repositório do SEMPER.

**Pasta e ramo**

1. Pasta de trabalho própria (**git worktree**) e ramo próprio, saído de `origin/main`. Nunca no checkout principal.
2. **Nunca** trabalhar dentro de `C:\Claude_Code\SEMPER\exportacoes\ambiente-local` — aquelas pastas são do Claude Code.

**O que pode e o que não pode**

3. Pode fazer commit no seu ramo. **Nunca** fazer push, merge no `main` ou abrir pull request. **Nunca** mexer em issue, comentário ou no quadro de tarefas. Os envios ao GitHub são do Claude Code.
4. Testes permitidos, dentro de `app`:
   - `npm run verificar` (tipos, lint e testes);
   - `npx playwright test <specs> --workers=2`, com o servidor numa porta de **8095 a 8099**;
   - testes de banco: só num banco de rascunho próprio, em pasta separada com `project_id` próprio (ex.: `deepseek`) e portas `560xx` no `supabase/config.toml`.
5. **Nunca** rodar `supabase db reset` em `C:\Claude_Code\SEMPER` nem nos bancos `semper`, `semper-local` e `semper-historico` do Docker.

**Segurança**

6. Nunca rodar nada contra o Supabase de produção (`uzafzwqjpxxiovfunxfm`), nem consulta. Nunca publicar o site nem rodar as rotinas do GitHub.
7. Não ler os arquivos de `exportacoes` que têm dados de clientes (planilhas, `.csv`, importações). Para testar, usar o banco fictício (`npm run teste`) ou dados inventados.
8. Nunca gravar segredo, chave ou dado de cliente no código.

**Convivência**

9. Não fechar processos que não são meus (node, vite, chrome, playwright, docker).
10. Não mudar configuração global (`git config --global`, `gh auth`, PATH).

**Ao terminar cada tarefa**

11. Escrever um resumo curto: o ramo e a pasta, o que mudou, os testes que rodou com os números (quantos passaram e falharam), o que não testou, e se há migração nova.
12. Na dúvida sobre algo que não tem desfazer, parar e perguntar ao Mateus.

**Portas deste projeto:** o Leaf usa **8100** (dev) e **8101** (preview), fora da faixa 8095–8099 reservada aos testes de tela do SEMPER.

## Antes de enviar ao `main`

- Código de outra pessoa só entra com o aceite do [Termo de Contribuição](TERMO-DE-CONTRIBUICAO.md) marcado no pedido, com o nome completo. Sem ele, não juntar nem copiar o trecho para cá ou para o SEMPER.
- `npm run verificar` passa (tipos, lint e testes).
- Todo código novo tem teste, no padrão **Dado / Quando / Então**.
- Nunca apagar, pular (`.skip`) ou afrouxar um teste para ele passar, nem desligar regra de lint.

## Convenções (as mesmas do SEMPER, para os dois lados falarem a mesma língua)

- Nomes de arquivos, funções, variáveis e mensagens em **português**, com as palavras de quem usa: documento, pasta, etiqueta, anotação.
- **Sem número mágico:** número com significado ganha nome, num lugar só, com comentário dizendo o que é.
- **Sem cadeia de `if`:** quando o código escolhe pelo tipo ou estado de algo, use uma tabela (`Record<Tipo, …>`), não `if`/`else if`/`switch` em escada.
- Regra de negócio fica em `app/src/regras/`, **pura** (sem tela, sem banco, sem `document`), com teste unitário. A tela só chama a regra e mostra o resultado.
- **Só uma camada fala com o banco.** Nada de `fetch` espalhado pela tela.
- Nada de cor, tamanho ou fonte soltos: use as variáveis de `app/src/estilo.css`.
- **Não adotar Tailwind** nem biblioteca de estilo.
- Nos testes de tela, ache os elementos como uma pessoa acha (papel, rótulo, texto), nunca por classe CSS.

## O que vem do SEMPER

`app/src/regras/` guarda as regras do editor copiadas do SEMPER (`aoVivo.ts` e `formatacao.ts`). Cada arquivo tem, no topo, de onde veio e de qual commit. As versões do CodeMirror ficam **travadas nas mesmas do SEMPER**, porque as regras dependem do comportamento de decoração daquelas versões.

Mudou uma regra aqui por causa de uma necessidade do Leaf? O mesmo ajuste precisa ser proposto no SEMPER — por branch, com revisão do dono.
