# Como trabalhar neste repositório

Instruções para quem mexer no Leaf, humano ou agente.

## O que nunca fazer

- **Não editar o repositório `Crime-Organization/semper`.** Sem commit, sem push, sem migração, sem tocar no banco de produção. O SEMPER tem dados reais de clientes sob a LGPD e um erro lá não tem desfazer.
- Quando algo precisar mudar no SEMPER (por exemplo, a coluna `versao` em `anotacoes`), o trabalho vai para um **branch** no repositório do SEMPER — **nunca direto no `main`**. A preparação de cada mudança é apresentada ao dono, que revisa e só então junta.
- Não aplicar migração no banco de produção do SEMPER. Isso é sempre do dono, pelo roteiro dele.
- Nunca gravar segredo, chave `service_role`, token ou dado de cliente neste repositório. **Ele é público.**

## Antes de enviar ao `main`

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

`app/src/editor/regras/` guarda as regras do editor copiadas do SEMPER (`aoVivo.ts` e `formatacao.ts`). Cada arquivo tem, no topo, de onde veio e de qual commit. As versões do CodeMirror ficam **travadas nas mesmas do SEMPER**, porque as regras dependem do comportamento de decoração daquelas versões.

Mudou uma regra aqui por causa de uma necessidade do Leaf? O mesmo ajuste precisa ser proposto no SEMPER — por branch, com revisão do dono.
