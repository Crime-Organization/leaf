// A única camada que fala com o SEMPER: a conta e as anotações. O Leaf entra como a pessoa, e quem decide o que ela lê e grava são as
// regras do banco de lá (D4 de docs/ARQUITETURA.md). Só no Leaf instalado, que tem onde guardar a sessão com segurança.
import { AuthClient, isAuthRetryableFetchError } from '@supabase/auth-js';
import { PostgrestClient } from '@supabase/postgrest-js';
import { gravarConta, lerConta } from '../arquivos/nativos';
import type { Anotacao } from '../regras/anotacao';
import type { Pasta } from '../regras/pastas';

/** O endereço também está no connect-src de src-tauri/tauri.conf.json. As variáveis são para testar com um banco inventado. */
const ENDERECO: string = import.meta.env.VITE_SEMPER_URL ?? 'https://uzafzwqjpxxiovfunxfm.supabase.co';
/** A chave pública, a mesma que o site do SEMPER entrega a todo navegador: sozinha, não lê nada. */
const CHAVE: string = import.meta.env.VITE_SEMPER_CHAVE ?? 'sb_publishable_8AUPxM9ZAZ5QgRgsLicunA_n8XRAsgt';
/** Quanto esperar por uma resposta antes de dizer que não deu: 20 segundos. */
const ESPERA = 20_000;
/** O máximo de linhas que o banco devolve por consulta. */
const LINHAS_POR_CONSULTA = 1000;

const CAMPOS = 'id, codigo, titulo, texto, pasta_id, atualizado_em';

export type AnotacaoDaLista = Pick<Anotacao, 'id' | 'titulo' | 'pasta_id' | 'atualizado_em'>;
/** Fora: sem conta. Código: falta o das duas etapas. Sem internet: há conta, mas não deu para conferir. */
export type Entrada = 'fora' | 'codigo' | 'dentro' | 'semInternet';

/** A falha que pode não se repetir daqui a pouco: o que ficou guardado neste computador espera por ela. */
export class FalhaQuePassa extends Error {
  constructor(texto: string, readonly semConexao = false) {
    super(texto);
  }
}

/** O que dizer de cada erro do banco e da conta: vale o primeiro que casar. */
const RECUSAS: { padrao: RegExp; texto: string; passa?: true; semConexao?: true }[] = [
  { padrao: /Invalid login credentials/i, texto: 'E-mail ou senha incorretos.' },
  { padrao: /Email not confirmed/i, texto: 'Confirme o seu e-mail no SEMPER antes de entrar.' },
  { padrao: /TOTP|invalid.*code|code.*(invalid|expired)/i, texto: 'Código incorreto ou vencido. Digite o que o aplicativo mostra agora.' },
  { padrao: /rate limit|too many/i, texto: 'Muitas tentativas seguidas. Espere um pouco e tente de novo.', passa: true },
  { padrao: /JWT|session/i, texto: 'A sua conta saiu do SEMPER. Entre de novo pelo menu.', passa: true },
  { padrao: /permission denied|row-level security/i, texto: 'Você não tem permissão para fazer isso no SEMPER.' },
  { padrao: /anotacoes_pasta_fkey/, texto: 'Essa pasta não existe mais no SEMPER. Escolha outra.' },
  { padrao: /fetch|network|abort|timed? ?out/i, texto: 'Sem conexão com o SEMPER. Confira a internet.', passa: true, semConexao: true }
];
const FALHA = 'O SEMPER não respondeu como devia. Tente de novo.';

const recusa = (erro: unknown) => {
  const dito = String((erro as { message?: string })?.message || erro);
  const conhecida = RECUSAS.find(r => r.padrao.test(dito));
  if (conhecida && !conhecida.passa) return new Error(conhecida.texto);
  return new FalhaQuePassa(conhecida?.texto ?? FALHA, conhecida?.semConexao);
};

/** O que a consulta trouxe, ou o erro em palavras da pessoa. */
async function dados<R extends { data: unknown; error: unknown }>(consulta: PromiseLike<R>): Promise<R['data']> {
  let resposta: R;
  try {
    resposta = await consulta;
  } catch (erro) {
    throw recusa(erro);
  }
  if (resposta.error) throw recusa(resposta.error);
  return resposta.data;
}

const comPrazo: typeof fetch = (entrada, opcoes) => fetch(entrada, { ...opcoes, signal: opcoes?.signal ?? AbortSignal.timeout(ESPERA) });

function ligar() {
  const auth = new AuthClient({
    url: `${ENDERECO}/auth/v1`,
    headers: { Authorization: `Bearer ${CHAVE}`, apikey: CHAVE },
    fetch: comPrazo,
    storageKey: 'leaf-conta',
    storage: { getItem: lerConta, setItem: (_, sessao) => gravarConta(sessao), removeItem: () => gravarConta(null) },
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false
  });
  const comConta: typeof fetch = async (entrada, opcoes) => {
    const { data, error } = await auth.getSession();
    if (!data.session) throw error ?? new Error('session');   // sem ela, o banco responderia como se não houvesse nada
    const cabecalhos = new Headers(opcoes?.headers);
    cabecalhos.set('apikey', CHAVE);
    cabecalhos.set('Authorization', `Bearer ${data.session.access_token}`);
    return comPrazo(entrada, { ...opcoes, headers: cabecalhos });
  };
  return { auth, banco: new PostgrestClient(`${ENDERECO}/rest/v1`, { fetch: comConta, retry: false }) };
}
let ligado: ReturnType<typeof ligar> | null = null;
const semper = () => (ligado ??= ligar());

// ---------- a conta ----------
export async function conferirConta(): Promise<{ entrada: Entrada; email: string; id: string }> {
  const { auth } = semper();
  const { data, error } = await auth.getSession();
  if (error && isAuthRetryableFetchError(error)) return { entrada: 'semInternet', email: '', id: '' };
  if (!data.session) return { entrada: 'fora', email: '', id: '' };
  const { data: nivel } = await auth.mfa.getAuthenticatorAssuranceLevel();
  const faltaCodigo = nivel?.currentLevel === 'aal1' && nivel.nextLevel === 'aal2';
  return { entrada: faltaCodigo ? 'codigo' : 'dentro', email: data.session.user.email ?? '', id: data.session.user.id };
}

/** Avisa quando a conta entra ou sai, também por outra janela do Leaf. */
export function aoMudarConta(avisar: () => void): () => void {
  const { data } = semper().auth.onAuthStateChange(evento => {
    if (evento !== 'TOKEN_REFRESHED') setTimeout(avisar);   // fora da vez da biblioteca, que espera este aviso terminar
  });
  return () => data.subscription.unsubscribe();
}

export const entrar = async (email: string, password: string) => {
  await dados(semper().auth.signInWithPassword({ email: email.trim(), password }));
};

/** A segunda etapa: o código do aplicativo autenticador. */
export async function confirmarCodigo(codigo: string) {
  const { mfa } = semper().auth;
  const fator = (await dados(mfa.listFactors()))?.totp[0];
  if (!fator) throw new Error(FALHA);
  await dados(mfa.challengeAndVerify({ factorId: fator.id, code: codigo.replace(/\s/g, '') }));
}

/** Sai só deste computador: no site, a pessoa continua dentro. Sem internet, a sessão daqui some do mesmo jeito. */
export async function sair() {
  await semper().auth.signOut({ scope: 'local' });
  await gravarConta(null);
}

// ---------- as anotações ----------
/** Tudo o que a pessoa vê, fora as arquivadas. Os textos vêm depois (`obter` e `obterVarias`). */
export async function listar(): Promise<{ pastas: Pasta[]; anotacoes: AnotacaoDaLista[] }> {
  const { banco } = semper();
  const emPartes = async <T>(consulta: () => { range: (de: number, ate: number) => PromiseLike<{ data: unknown; error: unknown }> }) => {
    const todas: T[] = [];
    for (;;) {
      const parte = (await dados(consulta().range(todas.length, todas.length + LINHAS_POR_CONSULTA - 1))) as T[];
      todas.push(...parte);
      if (parte.length < LINHAS_POR_CONSULTA) return todas;
    }
  };
  const [pastas, anotacoes] = await Promise.all([
    emPartes<Pasta>(() => banco.from('anotacao_pastas').select('id, nome, pasta_mae_id').order('id')),
    emPartes<AnotacaoDaLista>(() => banco.from('anotacoes').select('id, titulo, pasta_id, atualizado_em').is('arquivado_em', null).order('id'))
  ]);
  return { pastas, anotacoes };
}

/** A anotação como está agora, ou null se ela não existe ou a pessoa não a vê. */
export const obter = (id: string): Promise<Anotacao | null> =>
  dados(semper().banco.from('anotacoes').select(CAMPOS).eq('id', id).maybeSingle()) as Promise<Anotacao | null>;

/** Várias de uma vez. As que não existem mais, ou que a pessoa deixou de ver, não vêm. */
export const obterVarias = (ids: string[]): Promise<Anotacao[]> => dados(semper().banco.from('anotacoes').select(CAMPOS).in('id', ids)) as Promise<Anotacao[]>;

/** Cria a anotação, com quem está na conta como responsável. O id vem de quem chama: repetir o pedido não faz duas. */
export async function criar(nova: Omit<Anotacao, 'codigo' | 'atualizado_em'>): Promise<Anotacao> {
  const { auth, banco } = semper();
  const { session } = await dados(auth.getSession());
  if (!session) throw recusa('session');
  const { id } = session.user;
  return dados(banco.from('anotacoes').insert({ ...nova, criado_por: id, responsavel_id: id }).select(CAMPOS).single()) as Promise<Anotacao>;
}

/** Grava, se ninguém mexeu nela desde `lidaEm`. Null: alguém mexeu, ou a pessoa pode ler, mas não alterar. */
export const gravar = (id: string, mudanca: Pick<Anotacao, 'titulo' | 'texto'>, lidaEm: string): Promise<Anotacao | null> =>
  dados(semper().banco.from('anotacoes').update(mudanca).eq('id', id).eq('atualizado_em', lidaEm).select(CAMPOS).maybeSingle()) as Promise<Anotacao | null>;

/** Põe a anotação em outra pasta. Diz se ela mudou: quem só pode ler não a move. */
export const porNaPasta = async (id: string, pasta_id: string | null): Promise<boolean> =>
  (await dados(semper().banco.from('anotacoes').update({ pasta_id }).eq('id', id).select('id').maybeSingle())) !== null;
