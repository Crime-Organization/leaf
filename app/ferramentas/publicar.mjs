// Publica no GitHub a versão que está em app/package.json. Todo Leaf instalado a baixa sozinho.
// Uso: npm run publicar -- "O que mudou, numa frase"
import { execFileSync, execSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const RAIZ = join(import.meta.dirname, '..', '..');
const REPOSITORIO = 'Crime-Organization/leaf';
/** A chave que prova que a atualização é nossa. Nunca vai ao Git: sem ela, os Leafs instalados não aceitam mais nenhuma. */
const CHAVE = join(homedir(), '.tauri', 'leaf.key');

const ler = (programa, ...argumentos) => execFileSync(programa, argumentos, { cwd: RAIZ, encoding: 'utf8' }).trim();
const parar = motivo => {
  console.error(motivo);
  process.exit(1);
};

const novidade = process.argv[2];
const { version: versao } = JSON.parse(readFileSync(join(RAIZ, 'app', 'package.json'), 'utf8'));
const etiqueta = `v${versao}`;

if (!novidade) parar('Diga o que mudou: npm run publicar -- "O que mudou"');
if (!existsSync(CHAVE)) parar(`Falta a chave de atualização em ${CHAVE}.`);
ler('git', 'fetch', '--tags');
if (ler('git', 'status', '--porcelain')) parar('Há mudanças sem commit.');
if (ler('git', 'rev-parse', 'HEAD') !== ler('git', 'rev-parse', 'origin/main')) parar('O main daqui não é o do GitHub: faça o push antes.');
if (ler('git', 'tag', '--list', etiqueta)) parar(`A versão ${versao} já foi publicada: aumente a de app/package.json.`);

execSync('npm run verificar && npm run instalador -- --config src-tauri/tauri.publicar.json', {
  cwd: join(RAIZ, 'app'),
  stdio: 'inherit',
  env: { ...process.env, TAURI_SIGNING_PRIVATE_KEY: CHAVE, TAURI_SIGNING_PRIVATE_KEY_PASSWORD: '' }
});

const pasta = join(RAIZ, 'src-tauri', 'target', 'release', 'bundle', 'nsis');
const nome = `Leaf_${versao}_x64-setup.exe`;
const instalador = join(pasta, nome);
/** O que o Leaf instalado consulta (o endereço está em tauri.conf.json). */
const aviso = join(pasta, 'latest.json');
writeFileSync(aviso, JSON.stringify({
  version: versao,
  notes: novidade,
  pub_date: new Date().toISOString(),
  platforms: {
    'windows-x86_64': {
      signature: readFileSync(`${instalador}.sig`, 'utf8'),
      url: `https://github.com/${REPOSITORIO}/releases/download/${etiqueta}/${nome}`
    }
  }
}, null, 2));

console.log(ler('gh', 'release', 'create', etiqueta, instalador, aviso, '--repo', REPOSITORIO, '--target', ler('git', 'rev-parse', 'HEAD'), '--title', `Leaf ${versao}`, '--notes', novidade));
