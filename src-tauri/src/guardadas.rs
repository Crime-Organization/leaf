// As anotações do SEMPER guardadas neste computador, para abrir sem internet (D36 e D39 de docs/ARQUITETURA.md): um arquivo
// criptografado por anotação, na pasta que a pessoa escolheu. O que há em cada uma é assunto da tela (app/src/regras/guardada.ts);
// daqui só se usam o `id` e o `codigo`, que dá o nome ao arquivo. A chave fica no cofre do sistema, e nada se lê nem se grava antes
// de a guarda abrir: com a conta e internet ou, sem ela, com o PIN.
use crate::arquivos::gravar_sem_risco;
use age::{pq::Identity, secrecy::ExposeSecret};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{
    collections::HashMap,
    fs,
    path::{Path, PathBuf},
    sync::Mutex,
    time::{SystemTime, UNIX_EPOCH},
};
use tauri::{AppHandle, State, WebviewWindow};
use tauri_plugin_dialog::DialogExt;

/** O usuário da senha no cofre. O serviço é o identificador do programa. */
const NO_COFRE: &str = "guardadas-do-semper";
const EXTENSAO: &str = "leaf";
/** Quanto dá para ficar sem conectar: 15 dias, em segundos. */
const PRAZO: u64 = 15 * 24 * 60 * 60;
/** Quantos PINs errados seguidos travam a guarda até a próxima conexão. */
const ERROS_ATE_TRAVAR: u8 = 5;
const LETRAS_DO_PIN: usize = 4;

/** Os avisos que a tela traduz (os mesmos em app/src/semper/guardadas.ts). */
const FECHADA: &str = "guarda-fechada";
const PASTA_COM_COISAS: &str = "pasta-com-coisas";
const PASTA_NAO_SERVE: &str = "pasta-nao-serve";

type Resultado<T> = Result<T, String>;
fn texto(erro: impl ToString) -> String {
    erro.to_string()
}

/** Tudo num lugar só, no cofre: num arquivo, bastaria pôr de volta o de antes para zerar os erros ou o prazo. */
#[derive(Clone, Serialize, Deserialize)]
struct Segredo {
    chave: String,
    /** O PIN embaralhado. Ele nunca é a chave nem a gera: são só 10 mil combinações. */
    pin: [u8; 32],
    erros: u8,
    /** Quando a conta foi confirmada com internet pela última vez, em segundos. */
    ligou_em: u64,
    /** O relógio mais adiantado que já se viu: atrasá-lo não estica o prazo. */
    visto_em: u64,
    dono: String,
    email: String,
    pasta: PathBuf,
}

#[derive(Serialize)]
pub struct Situacao {
    pasta: PathBuf,
    email: String,
    aberta: bool,
    vencida: bool,
    /** Quantos PINs ainda se pode errar. */
    restantes: u8,
    /** Até quando abre sem internet, em segundos. */
    ate: u64,
}

struct Guardada {
    arquivo: String,
    /** A ficha sem os textos, que é o que a lista mostra. */
    resumo: Value,
}

#[derive(Default)]
struct Guarda {
    /** Só os testes ficam sem ele. */
    cofre: Option<keyring::Entry>,
    segredo: Option<Segredo>,
    chave: Option<Identity>,
    aberta: bool,
    fichas: HashMap<String, Guardada>,
    /** As anotações que cada janela tem nas abas. */
    nas_abas: HashMap<String, Vec<String>>,
}

fn embaralhar(pin: &str, chave: &str) -> Resultado<[u8; 32]> {
    if pin.len() != LETRAS_DO_PIN || !pin.bytes().all(|b| b.is_ascii_digit()) {
        return Err("O PIN tem quatro números.".into());
    }
    let mut pronto = [0; 32];
    let custo = scrypt::Params::new(15, 8, 1).map_err(texto)?; // o recomendado: 32 MB e uns décimos de segundo por tentativa
    scrypt::scrypt(pin.as_bytes(), chave.as_bytes(), &custo, &mut pronto).map_err(texto)?;
    Ok(pronto)
}

/** O que vira nome de arquivo: nada que aponte para fora da pasta. */
fn nome_que_vale(nome: &str) -> bool {
    !nome.is_empty() && nome.chars().all(|c| c.is_ascii_alphanumeric() || c == '-')
}

fn campo<'a>(ficha: &'a Value, qual: &str) -> Option<&'a str> {
    ficha.get(qual).and_then(Value::as_str)
}

fn resumir(mut ficha: Value) -> Value {
    if let Some(campos) = ficha.as_object_mut() {
        campos.remove("texto");
        campos.get_mut("escrito").and_then(Value::as_object_mut).map(|escrito| escrito.remove("texto"));
    }
    ficha
}

/** Os arquivos da guarda numa pasta, com os que uma gravação interrompida deixou ao lado. */
fn arquivos_em(pasta: &Path) -> Vec<PathBuf> {
    let entradas = fs::read_dir(pasta).into_iter().flatten().flatten().map(|e| e.path());
    entradas.filter(|c| c.extension().is_some_and(|e| e == EXTENSAO || e == "leaf-tmp")).collect()
}

impl Guarda {
    /** O que está no cofre, lido uma vez só. */
    fn conhecer(&mut self) -> Resultado<()> {
        if let (None, Some(cofre)) = (&self.segredo, &self.cofre) {
            let segredo: Segredo = match cofre.get_password() {
                Ok(escrito) => serde_json::from_str(&escrito).map_err(texto)?,
                Err(keyring::Error::NoEntry) => return Ok(()),
                Err(erro) => return Err(texto(erro)),
            };
            self.chave = Some(segredo.chave.parse().map_err(texto)?);
            self.segredo = Some(segredo);
        }
        Ok(())
    }

    fn anotar(&mut self, segredo: Segredo) -> Resultado<()> {
        if let Some(cofre) = &self.cofre {
            cofre.set_password(&serde_json::to_string(&segredo).map_err(texto)?).map_err(texto)?;
        }
        self.segredo = Some(segredo);
        Ok(())
    }

    fn vencida(segredo: &Segredo, agora: u64) -> bool {
        // Um relógio que voltou para antes da última conexão não diz há quanto tempo ela foi.
        agora < segredo.ligou_em || agora.max(segredo.visto_em) - segredo.ligou_em > PRAZO
    }

    fn situacao(&mut self, agora: u64) -> Resultado<Option<Situacao>> {
        self.conhecer()?;
        Ok(self.segredo.as_ref().map(|s| Situacao {
            pasta: s.pasta.clone(),
            email: s.email.clone(),
            aberta: self.aberta && !Self::vencida(s, agora),
            vencida: Self::vencida(s, agora),
            restantes: ERROS_ATE_TRAVAR.saturating_sub(s.erros),
            ate: s.ligou_em + PRAZO,
        }))
    }

    /** Começa a guardar, com chave nova. A pasta tem de estar vazia: assim, tudo o que houver nela é daqui. */
    fn comecar(&mut self, pasta: PathBuf, pin: &str, dono: String, email: String, agora: u64) -> Resultado<()> {
        self.conhecer()?;
        if self.segredo.is_some() {
            return Err("Já há uma pasta neste computador.".into());
        }
        if !pasta.is_absolute() || fs::create_dir_all(&pasta).is_err() {
            return Err(PASTA_NAO_SERVE.into());
        }
        if fs::read_dir(&pasta).map_err(|_| PASTA_NAO_SERVE)?.next().is_some() {
            return Err(PASTA_COM_COISAS.into());
        }
        let prova = pasta.join("prova.leaf-tmp");
        fs::write(&prova, "").and_then(|()| fs::remove_file(&prova)).map_err(|_| PASTA_NAO_SERVE)?;
        let nova = Identity::generate();
        let chave = nova.to_string().expose_secret().to_owned();
        let pin = embaralhar(pin, &chave)?;
        self.anotar(Segredo { chave, pin, erros: 0, ligou_em: agora, visto_em: agora, dono, email, pasta })?;
        self.chave = Some(nova);
        self.fichas.clear();
        self.aberta = true;
        Ok(())
    }

    /** Lê a pasta. O que não se abre com esta chave fica de fora, e a tela o baixa de novo. */
    fn abrir(&mut self) -> Resultado<()> {
        if self.aberta {
            return Ok(());
        }
        let (Some(segredo), Some(chave)) = (&self.segredo, &self.chave) else { return Err(FECHADA.into()) };
        let _ = fs::create_dir_all(&segredo.pasta); // apagada, volta vazia; num disco fora do ar, as gravações é que avisam
        let caminhos: Vec<_> = arquivos_em(&segredo.pasta).into_iter().filter(|c| c.extension().is_some_and(|e| e == EXTENSAO)).collect();
        let ler = |caminho: &PathBuf| {
            let ficha: Value = serde_json::from_slice(&age::decrypt(chave, &fs::read(caminho).ok()?).ok()?).ok()?;
            let arquivo = caminho.file_name()?.to_string_lossy().into_owned();
            Some((campo(&ficha, "id")?.to_owned(), Guardada { arquivo, resumo: resumir(ficha) }))
        };
        // Cada arquivo custa uns milésimos de segundo para abrir: com mil deles, só em paralelo não se espera.
        let maos = std::thread::available_parallelism().map_or(1, |n| n.get());
        self.fichas = std::thread::scope(|s| {
            let partes: Vec<_> = caminhos.chunks(caminhos.len().div_ceil(maos).max(1)).map(|parte| s.spawn(|| parte.iter().filter_map(ler).collect::<Vec<_>>())).collect();
            partes.into_iter().flat_map(|p| p.join().unwrap_or_default()).collect()
        });
        self.aberta = true;
        Ok(())
    }

    /** Diz se abriu. O erro é contado antes de conferir: fechar o Leaf no meio não devolve a tentativa. */
    fn desbloquear(&mut self, pin: &str, agora: u64) -> Resultado<bool> {
        self.conhecer()?;
        let Some(antes) = self.segredo.clone() else { return Err(FECHADA.into()) };
        if antes.erros >= ERROS_ATE_TRAVAR || Self::vencida(&antes, agora) {
            return Ok(false);
        }
        let tentado = embaralhar(pin, &antes.chave)?;
        let visto_em = agora.max(antes.visto_em);
        self.anotar(Segredo { erros: antes.erros + 1, visto_em, ..antes.clone() })?;
        if tentado != antes.pin {
            return Ok(false);
        }
        self.anotar(Segredo { erros: 0, visto_em, ..antes })?;
        self.abrir().map(|()| true)
    }

    /** O SEMPER acabou de responder a esta conta: abre sem PIN, e o prazo recomeça. Diz se a pasta é dela. */
    fn ligou(&mut self, dono: &str, agora: u64) -> Resultado<bool> {
        self.conhecer()?;
        let Some(antes) = self.segredo.clone().filter(|s| s.dono == dono) else {
            self.trancar();
            return Ok(false);
        };
        self.anotar(Segredo { erros: 0, ligou_em: agora, visto_em: agora, ..antes })?;
        self.abrir().map(|()| true)
    }

    fn trancar(&mut self) {
        self.aberta = false;
        self.fichas.clear();
    }

    fn trocar_pin(&mut self, pin: &str, agora: u64) -> Resultado<()> {
        let segredo = self.liberada(agora)?.0.clone();
        let pin = embaralhar(pin, &segredo.chave)?;
        self.anotar(Segredo { pin, erros: 0, ..segredo })
    }

    /** O segredo e a chave, se a guarda está aberta e no prazo. */
    fn liberada(&self, agora: u64) -> Resultado<(&Segredo, &Identity)> {
        match (&self.segredo, &self.chave) {
            (Some(segredo), Some(chave)) if self.aberta && !Self::vencida(segredo, agora) => Ok((segredo, chave)),
            _ => Err(FECHADA.into()),
        }
    }

    /** As fichas sem os textos. As que a pessoa apagou da pasta não contam: a tela as baixa de novo. */
    fn listar(&mut self, agora: u64) -> Resultado<Vec<Value>> {
        let pasta = self.liberada(agora)?.0.pasta.clone();
        self.fichas.retain(|_, g| pasta.join(&g.arquivo).is_file());
        Ok(self.fichas.values().map(|g| g.resumo.clone()).collect())
    }

    fn ler(&self, id: &str, agora: u64) -> Resultado<Option<Value>> {
        let (segredo, chave) = self.liberada(agora)?;
        let aberta = self.fichas.get(id).and_then(|g| age::decrypt(chave, &fs::read(segredo.pasta.join(&g.arquivo)).ok()?).ok());
        Ok(aberta.and_then(|a| serde_json::from_slice(&a).ok()))
    }

    /** O arquivo leva o código da anotação ou, enquanto o SEMPER não lhe dá um, o id. */
    fn gravar(&mut self, ficha: Value, agora: u64) -> Resultado<()> {
        let (segredo, chave) = self.liberada(agora)?;
        let id = campo(&ficha, "id").filter(|id| nome_que_vale(id)).ok_or("A ficha não tem id.")?.to_owned();
        let codigo = campo(&ficha, "codigo").filter(|c| nome_que_vale(c));
        // O código só não se repete dentro de um escritório, e a pessoa pode estar em dois.
        let arquivo = codigo.map(|c| format!("{c}.{EXTENSAO}")).filter(|a| !self.fichas.iter().any(|(outro, g)| *outro != id && g.arquivo.eq_ignore_ascii_case(a)));
        let arquivo = arquivo.unwrap_or_else(|| format!("{id}.{EXTENSAO}"));
        let fechada = age::encrypt(&chave.to_public(), &serde_json::to_vec(&ficha).map_err(texto)?).map_err(texto)?;
        fs::create_dir_all(&segredo.pasta).map_err(texto)?; // a pessoa pode ter apagado a pasta com o Leaf aberto
        gravar_sem_risco(&segredo.pasta.join(&arquivo), &fechada).map_err(texto)?;
        let pasta = segredo.pasta.clone();
        let antes = self.fichas.insert(id, Guardada { arquivo: arquivo.clone(), resumo: resumir(ficha) });
        if let Some(antes) = antes.filter(|a| a.arquivo != arquivo) {
            let _ = fs::remove_file(pasta.join(antes.arquivo));
        }
        Ok(())
    }

    fn tirar(&mut self, id: &str, agora: u64) -> Resultado<()> {
        let pasta = self.liberada(agora)?.0.pasta.clone();
        if let Some(g) = self.fichas.remove(id) {
            let _ = fs::remove_file(pasta.join(g.arquivo)); // se já não estava lá, melhor
        }
        Ok(())
    }

    /** Apaga tudo daqui. A chave primeiro: sem ela, um arquivo que sobrar não abre mais. */
    fn esquecer(&mut self) -> Resultado<()> {
        self.conhecer()?;
        match self.cofre.as_ref().map(|cofre| cofre.delete_credential()) {
            None | Some(Ok(()) | Err(keyring::Error::NoEntry)) => {}
            Some(Err(erro)) => return Err(texto(erro)),
        }
        self.trancar();
        self.chave = None;
        if let Some(segredo) = self.segredo.take() {
            for arquivo in arquivos_em(&segredo.pasta) {
                let _ = fs::remove_file(arquivo);
            }
        }
        Ok(())
    }
}

pub struct Guardadas(Mutex<Guarda>);

impl Guardadas {
    pub fn abrir(app: &AppHandle) -> Result<Self, Box<dyn std::error::Error>> {
        let cofre = Some(keyring::Entry::new(&app.config().identifier, NO_COFRE)?);
        Ok(Guardadas(Mutex::new(Guarda { cofre, ..Default::default() })))
    }

    pub fn janela_fechou(&self, janela: &str) {
        self.0.lock().unwrap().nas_abas.remove(janela);
    }
}

fn agora() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or_default()
}

/** Nada, se este computador ainda não guarda. */
#[tauri::command]
pub async fn guardadas_situacao(guardadas: State<'_, Guardadas>) -> Resultado<Option<Situacao>> {
    guardadas.0.lock().unwrap().situacao(agora())
}

/** Fácil de achar e fora das pastas do sistema. */
#[tauri::command]
pub fn guardadas_pasta_sugerida() -> PathBuf {
    let casa = if cfg!(windows) { std::env::var_os("SystemDrive").map(|d| PathBuf::from(d).join("\\")) } else { std::env::home_dir() };
    casa.unwrap_or_default().join("SEMPER")
}

#[tauri::command]
pub async fn guardadas_escolher_pasta(janela: WebviewWindow) -> Resultado<Option<PathBuf>> {
    janela.dialog().file().set_parent(&janela).blocking_pick_folder().map(|p| p.into_path().map_err(texto)).transpose()
}

#[tauri::command]
pub async fn guardadas_comecar(guardadas: State<'_, Guardadas>, pasta: PathBuf, pin: String, dono: String, email: String) -> Resultado<()> {
    guardadas.0.lock().unwrap().comecar(pasta, &pin, dono, email, agora())
}

#[tauri::command]
pub async fn guardadas_desbloquear(guardadas: State<'_, Guardadas>, pin: String) -> Resultado<bool> {
    guardadas.0.lock().unwrap().desbloquear(&pin, agora())
}

#[tauri::command]
pub async fn guardadas_ligou(guardadas: State<'_, Guardadas>, dono: String) -> Resultado<bool> {
    guardadas.0.lock().unwrap().ligou(&dono, agora())
}

#[tauri::command]
pub async fn guardadas_trancar(guardadas: State<'_, Guardadas>) -> Resultado<()> {
    guardadas.0.lock().unwrap().trancar();
    Ok(())
}

#[tauri::command]
pub async fn guardadas_trocar_pin(guardadas: State<'_, Guardadas>, pin: String) -> Resultado<()> {
    guardadas.0.lock().unwrap().trocar_pin(&pin, agora())
}

/** As fichas sem os textos e as anotações que alguma janela tem nas abas. */
#[tauri::command]
pub async fn guardadas_listar(guardadas: State<'_, Guardadas>) -> Resultado<(Vec<Value>, Vec<String>)> {
    let mut guarda = guardadas.0.lock().unwrap();
    let fichas = guarda.listar(agora())?;
    Ok((fichas, guarda.nas_abas.values().flatten().cloned().collect()))
}

#[tauri::command]
pub async fn guardada_ler(guardadas: State<'_, Guardadas>, id: String) -> Resultado<Option<Value>> {
    guardadas.0.lock().unwrap().ler(&id, agora())
}

#[tauri::command]
pub async fn guardada_gravar(guardadas: State<'_, Guardadas>, ficha: Value) -> Resultado<()> {
    guardadas.0.lock().unwrap().gravar(ficha, agora())
}

#[tauri::command]
pub async fn guardada_tirar(guardadas: State<'_, Guardadas>, id: String) -> Resultado<()> {
    guardadas.0.lock().unwrap().tirar(&id, agora())
}

/** Conta que anotações esta janela tem nas abas: quem as envia é ela. */
#[tauri::command]
pub fn guardadas_nas_abas(janela: WebviewWindow, guardadas: State<Guardadas>, ids: Vec<String>) {
    guardadas.0.lock().unwrap().nas_abas.insert(janela.label().to_owned(), ids);
}

#[tauri::command]
pub async fn guardadas_esquecer(guardadas: State<'_, Guardadas>) -> Resultado<()> {
    guardadas.0.lock().unwrap().esquecer()
}

#[cfg(test)]
mod testes {
    use super::*;
    use crate::arquivos::testes::pasta;
    use serde_json::json;

    const HOJE: u64 = 1_800_000_000;
    const UM_DIA: u64 = 24 * 60 * 60;

    /** Um computador que guarda as anotações da Ana, sem o cofre do sistema. */
    fn guarda(nome: &str) -> Guarda {
        let mut guarda = Guarda::default();
        guarda.comecar(pasta(nome), "1234", "ana".into(), "ana@local.test".into(), HOJE).unwrap();
        guarda
    }
    /** O Leaf fechado e aberto de novo: só sobra o que estava no cofre. */
    fn de_novo(antes: &Guarda) -> Guarda {
        let segredo = antes.segredo.clone().unwrap();
        Guarda { chave: segredo.chave.parse().ok(), segredo: Some(segredo), ..Default::default() }
    }
    fn nota(id: &str, codigo: Option<&str>, texto: &str) -> Value {
        json!({ "id": id, "codigo": codigo, "titulo": "Peça", "texto": texto })
    }
    fn arquivos(g: &Guarda) -> Vec<String> {
        let mut nomes: Vec<_> = arquivos_em(&g.segredo.as_ref().unwrap().pasta).iter().map(|c| c.file_name().unwrap().to_string_lossy().into_owned()).collect();
        nomes.sort();
        nomes
    }

    #[test]
    fn dada_uma_anotacao_entao_o_arquivo_leva_o_codigo_nao_mostra_o_texto_e_so_abre_com_a_chave_daqui() {
        let mut g = guarda("guardar");
        g.gravar(nota("a1", Some("A7K2QX"), "Procuração de Fulano"), HOJE).unwrap();
        assert_eq!(arquivos(&g), ["A7K2QX.leaf"]);
        let caminho = g.segredo.as_ref().unwrap().pasta.join("A7K2QX.leaf");
        assert!(!String::from_utf8_lossy(&fs::read(&caminho).unwrap()).contains("Fulano"));
        assert_eq!(g.ler("a1", HOJE).unwrap().unwrap()["texto"], "Procuração de Fulano");
        assert_eq!(g.listar(HOJE).unwrap()[0].get("texto"), None);
        assert!(age::decrypt(&Identity::generate(), &fs::read(&caminho).unwrap()).is_err());
    }

    #[test]
    fn dado_o_leaf_aberto_de_novo_entao_nada_se_le_sem_o_pin_e_com_ele_tudo_volta() {
        let mut antes = guarda("pin");
        antes.gravar(nota("a1", Some("A1"), "um"), HOJE).unwrap();
        let mut g = de_novo(&antes);
        assert!(g.listar(HOJE).is_err() && g.ler("a1", HOJE).is_err() && g.gravar(nota("a2", None, ""), HOJE).is_err());
        assert!(!g.desbloquear("0000", HOJE).unwrap());
        assert!(g.listar(HOJE).is_err());
        assert_eq!(g.situacao(HOJE).unwrap().unwrap().restantes, 4);
        assert!(g.desbloquear("1234", HOJE).unwrap());
        assert_eq!(g.ler("a1", HOJE).unwrap().unwrap()["texto"], "um");
        assert_eq!(g.situacao(HOJE).unwrap().unwrap().restantes, 5);
        g.trocar_pin("9876", HOJE).unwrap();
        let mut g = de_novo(&g);
        assert!(!g.desbloquear("1234", HOJE).unwrap() && g.desbloquear("9876", HOJE).unwrap());
    }

    #[test]
    fn dados_cinco_erros_entao_nem_o_pin_certo_abre_ate_a_conta_ligar() {
        let mut g = de_novo(&guarda("erros"));
        for _ in 0..5 {
            assert!(!g.desbloquear("0000", HOJE).unwrap());
        }
        assert!(!g.desbloquear("1234", HOJE).unwrap());
        let mut g = de_novo(&g); // reabrir o Leaf não zera os erros
        assert!(!g.desbloquear("1234", HOJE).unwrap());
        assert!(!g.ligou("outra", HOJE).unwrap() && g.listar(HOJE).is_err());
        assert!(g.ligou("ana", HOJE).unwrap() && g.listar(HOJE).is_ok());
        assert!(de_novo(&g).desbloquear("1234", HOJE).unwrap());
    }

    #[test]
    fn dados_quinze_dias_sem_conectar_entao_so_abre_depois_de_ligar_e_mexer_no_relogio_nao_adianta() {
        let antes = guarda("prazo");
        assert!(de_novo(&antes).desbloquear("1234", HOJE + 15 * UM_DIA).unwrap());
        assert!(antes.ler("a1", HOJE + 16 * UM_DIA).is_err()); // aberta o tempo todo, também vence
        let mut g = de_novo(&antes);
        assert!(!g.desbloquear("1234", HOJE + 16 * UM_DIA).unwrap());
        assert!(!g.desbloquear("1234", HOJE - UM_DIA).unwrap());
        assert!(g.desbloquear("1234", HOJE + 14 * UM_DIA).unwrap());
        g.segredo.as_mut().unwrap().visto_em = HOJE + 16 * UM_DIA;
        assert!(!de_novo(&g).desbloquear("1234", HOJE + 14 * UM_DIA).unwrap());
        assert!(g.ligou("ana", HOJE + 16 * UM_DIA).unwrap() && g.listar(HOJE + 16 * UM_DIA).is_ok());
    }

    #[test]
    fn dada_uma_anotacao_nova_quando_ganha_codigo_entao_o_arquivo_troca_de_nome_e_codigos_iguais_nao_se_atropelam() {
        let mut g = guarda("codigo");
        g.gravar(nota("n1", None, "nova"), HOJE).unwrap();
        assert_eq!(arquivos(&g), ["n1.leaf"]);
        g.gravar(nota("n1", Some("ABC"), "nova"), HOJE).unwrap();
        assert_eq!(arquivos(&g), ["ABC.leaf"]);
        g.gravar(nota("n2", Some("ABC"), "de outro escritório"), HOJE).unwrap();
        assert_eq!(arquivos(&g), ["ABC.leaf", "n2.leaf"]);
        assert_eq!(g.ler("n1", HOJE).unwrap().unwrap()["texto"], "nova");
        assert!(g.gravar(nota("../fora", Some("../fora"), ""), HOJE).is_err());
        g.tirar("n1", HOJE).unwrap();
        assert_eq!(arquivos(&g), ["n2.leaf"]);
    }

    #[test]
    fn dado_um_arquivo_apagado_ou_estragado_entao_ele_sai_da_lista_para_ser_baixado_de_novo() {
        let mut g = guarda("apagado");
        for id in ["a1", "a2", "a3"] {
            g.gravar(nota(id, None, id), HOJE).unwrap();
        }
        let pasta = g.segredo.as_ref().unwrap().pasta.clone();
        fs::remove_file(pasta.join("a1.leaf")).unwrap();
        assert_eq!(g.listar(HOJE).unwrap().len(), 2);
        fs::write(pasta.join("a2.leaf"), "estragado").unwrap();
        let mut g = de_novo(&g);
        g.ligou("ana", HOJE).unwrap();
        assert_eq!(g.listar(HOJE).unwrap().iter().map(|f| f["id"].clone()).collect::<Vec<_>>(), ["a3"]);
    }

    #[test]
    fn dada_uma_pasta_com_coisas_entao_recusa_e_ao_sair_so_apaga_o_que_e_daqui() {
        let ocupada = pasta("ocupada");
        fs::write(ocupada.join("foto.jpg"), "").unwrap();
        let recusa = Guarda::default().comecar(ocupada, "1234", "ana".into(), "".into(), HOJE);
        assert_eq!(recusa.unwrap_err(), PASTA_COM_COISAS);
        assert!(Guarda::default().comecar(pasta("pin-ruim"), "12a4", "ana".into(), "".into(), HOJE).is_err());

        let mut g = guarda("sair");
        let pasta = g.segredo.as_ref().unwrap().pasta.clone();
        g.gravar(nota("a1", None, "um"), HOJE).unwrap();
        fs::write(pasta.join("da-pessoa.txt"), "").unwrap();
        g.esquecer().unwrap();
        assert_eq!(fs::read_dir(&pasta).unwrap().count(), 1);
        assert!(g.situacao(HOJE).unwrap().is_none() && g.ler("a1", HOJE).is_err());
    }
}
