// O salvamento automático: uma cópia criptografada de cada documento não salvo, na pasta que a pessoa escolheu. O que há dentro de
// cada uma é assunto da tela (app/src/regras/copias.ts). A chave fica no cofre de senhas do Windows e só sai daqui para o arquivo
// que a pessoa mandou salvar. O formato é o "age", aberto: com a chave, outros programas também abrem as cópias.
use crate::arquivos::gravar_sem_risco;
use age::{pq::Identity, secrecy::ExposeSecret};
use serde::{Deserialize, Serialize};
use std::{
    fs::{self, OpenOptions},
    io::{ErrorKind, Write},
    path::{Path, PathBuf},
    sync::Mutex,
};
use tauri::{AppHandle, Manager, State, WebviewWindow};
use tauri_plugin_dialog::DialogExt;

const EXTENSAO: &str = "age";
const COMECO_DA_CHAVE: &str = "AGE-SECRET-KEY-PQ-1";
/** O usuário da senha no cofre do Windows. O serviço é o identificador do programa. */
const NO_COFRE: &str = "chave-das-copias";
const NOME_DA_CHAVE: &str = "Chave das cópias do Leaf.txt";
const EXPLICACAO: &str = "# Chave das cópias automáticas do Leaf.\n# Quem tem este arquivo e as cópias lê os seus documentos: guarde-o fora da pasta delas e não o envie a ninguém.\n# Para usá-lo em outro computador: no menu do Leaf, Salvamento automático, Usar uma chave salva.\n";

type Resultado<T> = Result<T, String>;
fn texto(erro: impl ToString) -> String {
    erro.to_string()
}

#[derive(Default, Serialize, Deserialize)]
#[serde(default)]
struct Ajustes {
    /** A pasta que a pessoa escolheu. Sem ela, vale a de sempre. */
    pasta: Option<PathBuf>,
    chave_salva: bool,
}

struct Guarda {
    arquivo_dos_ajustes: PathBuf,
    ajustes: Ajustes,
    pasta_de_sempre: PathBuf,
    /** Para onde vão as cópias enquanto a pasta escolhida está fora do ar. */
    reserva: PathBuf,
    /** A primeira fecha as cópias; todas abrem. */
    chaves: Vec<Identity>,
    cofre: Option<keyring::Entry>,
}

#[derive(Serialize)]
pub struct Lida {
    arquivo: String,
    conteudo: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Situacao {
    pasta: PathBuf,
    fora_do_ar: bool,
    chave_salva: bool,
    /** Quantas cópias as chaves daqui não abrem. */
    ilegiveis: usize,
    copias: Vec<Lida>,
}

fn escrever_chaves(chaves: &[Identity]) -> String {
    chaves.iter().map(|c| c.to_string().expose_secret().to_owned() + "\n").collect()
}

fn ler_chaves(escritas: &str) -> Vec<Identity> {
    escritas.lines().map(str::trim).filter(|l| l.starts_with(COMECO_DA_CHAVE)).filter_map(|l| l.parse().ok()).collect()
}

/** Os arquivos de cópia de uma pasta. Se ela não existe, nenhum. */
fn copias_em(pasta: &Path) -> Vec<PathBuf> {
    let entradas = fs::read_dir(pasta).into_iter().flatten().flatten();
    entradas.map(|e| e.path()).filter(|c| c.is_file() && c.extension().is_some_and(|e| e == EXTENSAO)).collect()
}

/** Só um nome, sem pasta: a tela nunca aponta para fora da pasta das cópias. */
fn conferir_nome(nome: &str) -> Resultado<()> {
    let so_nome = Path::new(nome).file_name().is_some_and(|n| n == nome) && !nome.contains([':', '/', '\\']);
    so_nome.then_some(()).ok_or_else(|| "Nome de cópia inválido.".into())
}

/** Um nome que ainda não existe na pasta: "nota.md", "nota (2).md"… */
fn livre(pasta: &Path, nome: &str) -> PathBuf {
    let nome = Path::new(nome);
    let (miolo, extensao) = (nome.file_stem().unwrap_or_default().to_string_lossy(), nome.extension().unwrap_or_default().to_string_lossy());
    let numerados = (2..).map(|n| pasta.join(format!("{miolo} ({n}).{extensao}")));
    std::iter::once(pasta.join(nome)).chain(numerados).find(|c| !c.exists()).unwrap()
}

impl Guarda {
    fn abrir(app: &AppHandle) -> Resultado<Self> {
        let caminhos = app.path();
        let configuracoes = caminhos.app_config_dir().map_err(texto)?;
        let arquivo_dos_ajustes = configuracoes.join("copias.json");
        let ajustes = fs::read(&arquivo_dos_ajustes).ok().and_then(|a| serde_json::from_slice(&a).ok()).unwrap_or_default();
        let cofre = keyring::Entry::new(&app.config().identifier, NO_COFRE).map_err(texto)?;
        // Qualquer outra falha para aqui: criar uma chave por cima perderia a que já existe.
        let chaves = match cofre.get_password() {
            Ok(escritas) => Some(ler_chaves(&escritas)).filter(|c| !c.is_empty()).ok_or("A chave guardada no Windows não pôde ser lida.")?,
            Err(keyring::Error::NoEntry) => vec![],
            Err(erro) => return Err(texto(erro)),
        };
        let mut guarda = Guarda {
            arquivo_dos_ajustes,
            ajustes,
            pasta_de_sempre: caminhos.document_dir().map_err(texto)?.join("Leaf - cópias automáticas"),
            reserva: caminhos.app_local_data_dir().map_err(texto)?.join("copias"),
            chaves,
            cofre: Some(cofre),
        };
        if guarda.chaves.is_empty() {
            guarda.trocar_chaves(vec![Identity::generate()])?;
            guarda.anotar(|a| a.chave_salva = false)?;
        }
        Ok(guarda)
    }

    fn trocar_chaves(&mut self, chaves: Vec<Identity>) -> Resultado<()> {
        if let Some(cofre) = &self.cofre {
            cofre.set_password(&escrever_chaves(&chaves)).map_err(texto)?;
        }
        self.chaves = chaves;
        Ok(())
    }

    fn anotar(&mut self, mudar: impl FnOnce(&mut Ajustes)) -> Resultado<()> {
        mudar(&mut self.ajustes);
        fs::create_dir_all(self.arquivo_dos_ajustes.parent().unwrap()).map_err(texto)?;
        gravar_sem_risco(&self.arquivo_dos_ajustes, &serde_json::to_vec(&self.ajustes).map_err(texto)?).map_err(texto)
    }

    fn pasta(&self) -> &Path {
        self.ajustes.pasta.as_deref().unwrap_or(&self.pasta_de_sempre)
    }

    /** A escolhida pela pessoa nunca é criada de novo: se sumiu, o disco ou o Google Drive está fora do ar. */
    fn no_ar(&self) -> bool {
        match &self.ajustes.pasta {
            Some(pasta) => pasta.is_dir(),
            None => fs::create_dir_all(&self.pasta_de_sempre).is_ok(),
        }
    }

    fn todas(&self) -> Vec<PathBuf> {
        [self.pasta(), &self.reserva].into_iter().flat_map(copias_em).collect()
    }

    fn fechar(&self, conteudo: &[u8]) -> Resultado<Vec<u8>> {
        age::encrypt(&self.chaves[0].to_public(), conteudo).map_err(texto)
    }

    fn decifrar(&self, caminho: &Path) -> Option<Vec<u8>> {
        let fechado = fs::read(caminho).ok()?;
        self.chaves.iter().find_map(|chave| age::decrypt(chave, &fechado).ok())
    }

    fn situacao(&self) -> Situacao {
        let fora_do_ar = !self.no_ar();
        let todas = self.todas();
        let copias: Vec<_> = todas
            .iter()
            .filter_map(|c| {
                let conteudo = String::from_utf8(self.decifrar(c)?).ok()?;
                Some(Lida { arquivo: c.file_name()?.to_string_lossy().into_owned(), conteudo })
            })
            .collect();
        Situacao { pasta: self.pasta().to_owned(), fora_do_ar, chave_salva: self.ajustes.chave_salva, ilegiveis: todas.len() - copias.len(), copias }
    }

    fn ler(&self, id: &str) -> Resultado<Option<String>> {
        conferir_nome(id)?;
        let nome = format!("{id}.{EXTENSAO}");
        // A da reserva, quando existe, é a mais nova deste computador; mas quem diz se outro mexeu é a da pasta.
        let achada = [self.pasta(), &self.reserva].into_iter().find_map(|p| self.decifrar(&p.join(&nome)));
        Ok(achada.and_then(|c| String::from_utf8(c).ok()))
    }

    /** Diz se foi para a pasta escolhida; se não, ficou na reserva. */
    fn gravar(&self, id: &str, conteudo: &str) -> Resultado<bool> {
        conferir_nome(id)?;
        let nome = format!("{id}.{EXTENSAO}");
        let fechado = self.fechar(conteudo.as_bytes())?;
        if self.no_ar() && gravar_sem_risco(&self.pasta().join(&nome), &fechado).is_ok() {
            let _ = fs::remove_file(self.reserva.join(&nome));
            return Ok(true);
        }
        fs::create_dir_all(&self.reserva).map_err(texto)?;
        gravar_sem_risco(&self.reserva.join(&nome), &fechado).map_err(texto)?;
        Ok(false)
    }

    fn apagar(&self, arquivo: &str) -> Resultado<()> {
        conferir_nome(arquivo)?;
        for caminho in [self.pasta(), &self.reserva].map(|p| p.join(arquivo)) {
            if caminho.extension().is_some_and(|e| e == EXTENSAO) && caminho.is_file() {
                fs::remove_file(caminho).map_err(texto)?;
            }
        }
        Ok(())
    }

    /** Leva as cópias para a pasta nova. As de antes só saem depois de todas chegarem. */
    fn mudar_pasta(&mut self, nova: PathBuf) -> Resultado<()> {
        if fs::canonicalize(&nova).ok() == fs::canonicalize(self.pasta()).ok() {
            return Ok(());
        }
        let antigas = self.todas();
        for antiga in &antigas {
            let conteudo = fs::read(antiga).map_err(texto)?;
            let nome = antiga.file_name().unwrap().to_string_lossy();
            if fs::read(nova.join(&*nome)).ok().as_ref() != Some(&conteudo) {
                gravar_sem_risco(&livre(&nova, &nome), &conteudo).map_err(texto)?;
            }
        }
        self.anotar(|a| a.pasta = Some(nova))?;
        for antiga in antigas {
            let _ = fs::remove_file(antiga);
        }
        Ok(())
    }

    fn salvar_chave(&mut self, onde: &Path) -> Resultado<()> {
        let dentro = |pasta: &Path| fs::canonicalize(pasta).is_ok_and(|p| fs::canonicalize(onde.parent().unwrap_or(onde)).is_ok_and(|o| o.starts_with(p)));
        if dentro(self.pasta()) {
            return Err("na-pasta-das-copias".into());
        }
        gravar_sem_risco(onde, (EXPLICACAO.to_owned() + &escrever_chaves(&self.chaves)).as_bytes()).map_err(texto)?;
        self.anotar(|a| a.chave_salva = true)
    }

    /** A chave trazida passa a ser a deste computador, e o que ele já tinha passa para ela. As antigas continuam abrindo. */
    fn usar_chaves(&mut self, escritas: &str) -> Resultado<()> {
        let mut chaves = ler_chaves(escritas);
        if chaves.is_empty() {
            return Err("sem-chave".into());
        }
        let trazidas = escrever_chaves(&chaves);
        chaves.extend(self.chaves.iter().filter(|c| !trazidas.contains(c.to_string().expose_secret())).cloned());
        self.trocar_chaves(chaves)?;
        for copia in self.todas() {
            let com_a_primeira = fs::read(&copia).is_ok_and(|f| age::decrypt(&self.chaves[0], &f).is_ok());
            if let (false, Some(aberta)) = (com_a_primeira, self.decifrar(&copia)) {
                gravar_sem_risco(&copia, &self.fechar(&aberta)?).map_err(texto)?;
            }
        }
        self.anotar(|a| a.chave_salva = true)
    }
}

/** Ou o motivo de o salvamento automático não funcionar neste computador. */
pub struct Copias(Mutex<Resultado<Guarda>>);

impl Copias {
    pub fn abrir(app: &AppHandle) -> Self {
        Copias(Mutex::new(Guarda::abrir(app)))
    }

    fn com<T>(&self, fazer: impl FnOnce(&mut Guarda) -> Resultado<T>) -> Resultado<T> {
        self.0.lock().unwrap().as_mut().map_err(|e| e.clone()).and_then(fazer)
    }
}

#[tauri::command]
pub async fn copias_situacao(copias: State<'_, Copias>) -> Resultado<Situacao> {
    copias.com(|g| Ok(g.situacao()))
}

#[tauri::command]
pub async fn copia_ler(copias: State<'_, Copias>, id: String) -> Resultado<Option<String>> {
    copias.com(|g| g.ler(&id))
}

#[tauri::command]
pub async fn copia_gravar(copias: State<'_, Copias>, id: String, conteudo: String) -> Resultado<bool> {
    copias.com(|g| g.gravar(&id, &conteudo))
}

#[tauri::command]
pub async fn copia_apagar(copias: State<'_, Copias>, arquivo: String) -> Resultado<()> {
    copias.com(|g| g.apagar(&arquivo))
}

fn caminho(escolhido: Option<tauri_plugin_dialog::FilePath>) -> Resultado<Option<PathBuf>> {
    escolhido.map(|c| c.into_path().map_err(texto)).transpose()
}

/** Diz se a pessoa escolheu uma. */
#[tauri::command]
pub async fn copias_mudar_pasta(janela: WebviewWindow, copias: State<'_, Copias>) -> Resultado<bool> {
    let Some(nova) = caminho(janela.dialog().file().set_parent(&janela).blocking_pick_folder())? else { return Ok(false) };
    copias.com(|g| g.mudar_pasta(nova)).map(|()| true)
}

#[tauri::command]
pub async fn chave_salvar(janela: WebviewWindow, copias: State<'_, Copias>) -> Resultado<bool> {
    let seletor = janela.dialog().file().set_parent(&janela).add_filter("Chave do Leaf", &["txt"]).set_file_name(NOME_DA_CHAVE);
    let Some(onde) = caminho(seletor.blocking_save_file())? else { return Ok(false) };
    copias.com(|g| g.salvar_chave(&onde)).map(|()| true)
}

#[tauri::command]
pub async fn chave_usar(janela: WebviewWindow, copias: State<'_, Copias>) -> Resultado<bool> {
    let seletor = janela.dialog().file().set_parent(&janela).add_filter("Chave do Leaf", &["txt"]);
    let Some(onde) = caminho(seletor.blocking_pick_file())? else { return Ok(false) };
    let escritas = fs::read_to_string(onde).map_err(|_| "sem-chave".to_owned())?;
    copias.com(|g| g.usar_chaves(&escritas)).map(|()| true)
}

/** Grava os documentos, já abertos, na pasta que a pessoa escolher, sem passar por cima de nenhum. Diz se ela escolheu. */
#[tauri::command]
pub async fn copias_baixar(janela: WebviewWindow, documentos: Vec<(String, String)>) -> Resultado<bool> {
    let Some(pasta) = caminho(janela.dialog().file().set_parent(&janela).blocking_pick_folder())? else { return Ok(false) };
    baixar(&pasta, &documentos).map(|()| true)
}

fn baixar(pasta: &Path, documentos: &[(String, String)]) -> Resultado<()> {
    for (nome, conteudo) in documentos {
        conferir_nome(nome)?;
        loop {
            match OpenOptions::new().write(true).create_new(true).open(livre(pasta, nome)) {
                Ok(mut arquivo) => break arquivo.write_all(conteudo.as_bytes()).map_err(texto)?,
                Err(erro) if erro.kind() == ErrorKind::AlreadyExists => {}
                Err(erro) => return Err(texto(erro)),
            }
        }
    }
    Ok(())
}

#[cfg(test)]
mod testes {
    use super::*;
    use crate::arquivos::testes::pasta;

    /** Um computador de mentira, com chave própria e sem o cofre do Windows. */
    fn computador(base: &Path, nome: &str) -> Guarda {
        let casa = base.join(nome);
        Guarda {
            arquivo_dos_ajustes: casa.join("copias.json"),
            ajustes: Ajustes::default(),
            pasta_de_sempre: casa.join("copias"),
            reserva: casa.join("reserva"),
            chaves: vec![Identity::generate()],
            cofre: None,
        }
    }

    #[test]
    fn dada_uma_copia_entao_ela_se_le_aqui_e_nao_ha_texto_nenhum_no_arquivo() {
        let um = computador(&pasta("copia"), "um");
        assert!(um.gravar("a-1", "Procuração de Fulano").unwrap());
        assert_eq!(um.ler("a-1").unwrap().unwrap(), "Procuração de Fulano");
        let no_disco = fs::read(um.pasta().join("a-1.age")).unwrap();
        assert!(!String::from_utf8_lossy(&no_disco).contains("Fulano"));
        um.apagar("a-1.age").unwrap();
        assert_eq!(um.ler("a-1").unwrap(), None);
    }

    #[test]
    fn dado_outro_computador_entao_ele_so_le_as_copias_depois_de_receber_a_chave_e_as_dele_passam_para_ela() {
        let base = pasta("chave");
        let (mut um, mut dois) = (computador(&base, "um"), computador(&base, "dois"));
        um.gravar("de-um", "1").unwrap();
        dois.gravar("de-dois", "2").unwrap();
        dois.mudar_pasta(um.pasta().to_owned()).unwrap();
        assert_eq!((dois.situacao().copias.len(), dois.situacao().ilegiveis), (1, 1));

        let chave = base.join("chave.txt");
        um.salvar_chave(&chave).unwrap();
        dois.usar_chaves(&fs::read_to_string(&chave).unwrap()).unwrap();
        assert_eq!((dois.situacao().copias.len(), dois.situacao().ilegiveis), (2, 0));
        assert_eq!((um.situacao().copias.len(), um.situacao().ilegiveis), (2, 0));
        assert!(um.situacao().chave_salva && dois.situacao().chave_salva);
    }

    #[test]
    fn dada_a_pasta_das_copias_quando_salvo_a_chave_nela_entao_recusa() {
        let mut um = computador(&pasta("chave-na-pasta"), "um");
        um.gravar("a", "1").unwrap();
        assert!(um.salvar_chave(&um.pasta().join("chave.txt")).is_err());
        assert!(!um.situacao().chave_salva);
        assert!(um.usar_chaves("nada aqui").is_err());
    }

    #[test]
    fn dada_a_pasta_fora_do_ar_entao_a_copia_fica_na_reserva_e_volta_para_a_pasta_depois() {
        let base = pasta("fora-do-ar");
        let mut um = computador(&base, "um");
        let drive = base.join("drive");
        fs::create_dir(&drive).unwrap();
        um.mudar_pasta(drive.clone()).unwrap();
        fs::remove_dir(&drive).unwrap();
        assert!(!um.gravar("a", "1").unwrap());
        assert!(um.situacao().fora_do_ar);
        assert_eq!(um.ler("a").unwrap().unwrap(), "1");
        fs::create_dir(&drive).unwrap();
        assert!(um.gravar("a", "2").unwrap());
        assert_eq!(um.situacao().copias.len(), 1);
    }

    #[test]
    fn dada_outra_pasta_entao_as_copias_vao_junto_sem_passar_por_cima_das_que_la_estavam() {
        let base = pasta("mudar");
        let mut um = computador(&base, "um");
        um.gravar("a", "daqui").unwrap();
        let antiga = um.pasta().to_owned();
        let nova = base.join("nova");
        fs::create_dir(&nova).unwrap();
        fs::write(nova.join("a.age"), um.fechar(b"de la").unwrap()).unwrap();
        um.mudar_pasta(nova).unwrap();
        let mut conteudos: Vec<_> = um.situacao().copias.into_iter().map(|c| c.conteudo).collect();
        conteudos.sort();
        assert_eq!(conteudos, ["daqui", "de la"]);
        assert!(copias_em(&antiga).is_empty());
    }

    #[test]
    fn dado_um_nome_com_pasta_entao_recusa() {
        let um = computador(&pasta("nomes"), "um");
        for nome in ["../fora", "..\\fora", "C:fora", "a/b", ".."] {
            assert!(um.gravar(nome, "").is_err(), "{nome}");
            assert!(um.apagar(nome).is_err(), "{nome}");
        }
    }

    #[test]
    fn dados_dois_documentos_com_o_mesmo_nome_quando_baixo_entao_ficam_os_dois() {
        let pasta = pasta("baixar");
        let documentos = [("nota.md".to_owned(), "um".to_owned()), ("nota.md".to_owned(), "dois".to_owned())];
        baixar(&pasta, &documentos).unwrap();
        assert_eq!(fs::read_to_string(pasta.join("nota.md")).unwrap(), "um");
        assert_eq!(fs::read_to_string(pasta.join("nota (2).md")).unwrap(), "dois");
    }
}
