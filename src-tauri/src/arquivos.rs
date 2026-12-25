// Os arquivos do Windows. A tela só lê e grava o que a pessoa escolheu num seletor ou abriu pelo Windows: nenhum outro caminho passa.
use std::{
    collections::HashSet,
    fs::{self, File, OpenOptions},
    io::{self, Write},
    path::{self, Path, PathBuf},
    sync::Mutex,
};
use tauri::{ipc::Response, State, WebviewWindow};
use tauri_plugin_dialog::{DialogExt, FilePath};

const EXTENSOES: [&str; 3] = ["md", "markdown", "txt"];

#[derive(Default)]
pub struct Arquivos {
    /** Os que a pessoa escolheu ou abriu desde que o Leaf começou. */
    permitidos: Mutex<HashSet<PathBuf>>,
    /** Os abertos pelo Windows, à espera de a tela buscar. */
    pedidos: Mutex<Vec<PathBuf>>,
}

impl Arquivos {
    fn permitir(&self, caminho: &Path) {
        self.permitidos.lock().unwrap().insert(caminho.to_owned());
    }

    fn conferir(&self, caminho: &Path) -> Result<(), String> {
        let permitido = self.permitidos.lock().unwrap().contains(caminho);
        permitido.then_some(()).ok_or_else(|| "O arquivo não foi escolhido pela pessoa.".into())
    }

    /** Guarda os arquivos que vieram na linha de comando, como o Windows faz nos dois cliques. */
    pub fn pedir(&self, argumentos: impl IntoIterator<Item = String>, pasta: &Path) {
        // O primeiro argumento é o próprio programa.
        // O caminho fica completo e só com "\\", como a tela espera, mesmo que venha com "/" ou "..".
        let caminhos = argumentos.into_iter().skip(1).filter_map(|a| path::absolute(pasta.join(a)).ok());
        for caminho in caminhos.filter(|c| c.is_file()) {
            self.permitir(&caminho);
            self.pedidos.lock().unwrap().push(caminho);
        }
    }

    fn escolhido(&self, resposta: Option<FilePath>) -> Result<Option<PathBuf>, String> {
        let Some(resposta) = resposta else { return Ok(None) };
        let caminho = resposta.into_path().map_err(|e| e.to_string())?;
        self.permitir(&caminho);
        Ok(Some(caminho))
    }
}

/** Grava ao lado e só então troca: uma falha no meio não estraga o original. */
fn gravar_sem_risco(caminho: &Path, conteudo: &str) -> io::Result<()> {
    // Um atalho simbólico continua atalho: quem muda é o arquivo para onde ele aponta.
    let alvo = fs::canonicalize(caminho).unwrap_or_else(|_| caminho.to_owned());
    if alvo.exists() {
        OpenOptions::new().write(true).open(&alvo)?; // só leitura, ou preso por outro programa: recusa antes de trocar
    }
    let mut nome = alvo.file_name().ok_or(io::ErrorKind::InvalidInput)?.to_owned();
    nome.push(".leaf-tmp");
    let ao_lado = alvo.with_file_name(nome);
    // shortcut: permissões próprias do arquivo voltam a ser as da pasta; usar ReplaceFileW se alguém precisar delas.
    let gravado = File::create(&ao_lado)
        .and_then(|mut f| f.write_all(conteudo.as_bytes()).and_then(|()| f.sync_all()))
        .and_then(|()| fs::rename(&ao_lado, &alvo));
    if gravado.is_err() {
        let _ = fs::remove_file(&ao_lado);
    }
    gravado
}

#[tauri::command]
pub async fn escolher_para_abrir(janela: WebviewWindow, arquivos: State<'_, Arquivos>) -> Result<Option<PathBuf>, String> {
    let seletor = janela.dialog().file().set_parent(&janela).add_filter("Documento Markdown", &EXTENSOES);
    arquivos.escolhido(seletor.blocking_pick_file())
}

#[tauri::command]
pub async fn escolher_para_salvar(janela: WebviewWindow, arquivos: State<'_, Arquivos>, nome: String) -> Result<Option<PathBuf>, String> {
    let seletor = janela.dialog().file().set_parent(&janela).add_filter("Documento Markdown", &["md"]).set_file_name(nome);
    arquivos.escolhido(seletor.blocking_save_file())
}

#[tauri::command]
pub fn arquivos_pedidos(arquivos: State<Arquivos>) -> Vec<PathBuf> {
    std::mem::take(&mut arquivos.pedidos.lock().unwrap())
}

#[tauri::command]
pub async fn ler_arquivo(arquivos: State<'_, Arquivos>, caminho: PathBuf) -> Result<Response, String> {
    arquivos.conferir(&caminho)?;
    fs::read(caminho).map(Response::new).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn gravar_arquivo(arquivos: State<'_, Arquivos>, caminho: PathBuf, conteudo: String) -> Result<(), String> {
    arquivos.conferir(&caminho)?;
    gravar_sem_risco(&caminho, &conteudo).map_err(|e| e.to_string())
}

#[cfg(test)]
mod testes {
    use super::*;

    /** Uma pasta vazia só deste teste. */
    fn pasta(nome: &str) -> PathBuf {
        let pasta = std::env::temp_dir().join(format!("leaf-{nome}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&pasta);
        fs::create_dir_all(&pasta).unwrap();
        pasta
    }

    #[test]
    fn dado_um_arquivo_quando_gravo_entao_ele_muda_e_nada_sobra_ao_lado() {
        let pasta = pasta("gravar");
        let nota = pasta.join("anotação.md");
        gravar_sem_risco(&nota, "um").unwrap();
        gravar_sem_risco(&nota, "dois").unwrap();
        assert_eq!(fs::read_to_string(&nota).unwrap(), "dois");
        assert_eq!(fs::read_dir(&pasta).unwrap().count(), 1);
    }

    #[test]
    fn dado_um_arquivo_so_de_leitura_quando_gravo_entao_recusa_e_ele_fica_como_estava() {
        let nota = pasta("so-leitura").join("nota.md");
        fs::write(&nota, "original").unwrap();
        let mut permissoes = fs::metadata(&nota).unwrap().permissions();
        permissoes.set_readonly(true);
        fs::set_permissions(&nota, permissoes).unwrap();
        assert!(gravar_sem_risco(&nota, "outro").is_err());
        assert_eq!(fs::read_to_string(&nota).unwrap(), "original");
    }

    #[test]
    fn dado_o_que_o_windows_mandou_entao_so_os_arquivos_que_existem_sao_pedidos_e_permitidos() {
        let pasta = pasta("pedidos");
        fs::create_dir(pasta.join("sub")).unwrap();
        let nota = pasta.join("sub").join("nota.md");
        fs::write(&nota, "").unwrap();
        let arquivos = Arquivos::default();
        arquivos.pedir(["leaf.exe", "sub/nota.md", "--opcao", "sumiu.md"].map(String::from), &pasta);
        assert_eq!(arquivos.pedidos.lock().unwrap()[..], [nota.clone()]);
        assert!(!arquivos.pedidos.lock().unwrap()[0].to_string_lossy().contains('/'));
        assert!(arquivos.conferir(&nota).is_ok());
        assert!(arquivos.conferir(&pasta.join("outro.md")).is_err());
    }
}
