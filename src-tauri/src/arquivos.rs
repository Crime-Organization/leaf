// Os arquivos do Windows. A tela só lê e grava o que a pessoa escolheu num seletor ou abriu pelo Windows: nenhum outro caminho passa.
use std::{
    collections::{HashMap, HashSet},
    fs::{self, File, OpenOptions},
    io::{self, Write},
    path::{self, Path, PathBuf},
    sync::Mutex,
};
use serde::{Deserialize, Serialize};
use tauri::{ipc::Response, AppHandle, Manager, State, WebviewWindow};
use tauri_plugin_dialog::{DialogExt, FilePath};

const EXTENSOES: [&str; 3] = ["md", "markdown", "txt"];
/** Quantos arquivos a lista dos recentes guarda. */
const RECENTES: usize = 15;
/** O aviso à tela de que já há um arquivo com o nome novo (o mesmo em app/src/arquivos/nativos.ts). */
const JA_EXISTE: &str = "ja-existe";

#[derive(Default)]
pub struct Arquivos {
    /** Os que a pessoa escolheu ou abriu desde que o Leaf começou. */
    permitidos: Mutex<HashSet<PathBuf>>,
    janelas: Mutex<Janelas>,
    /** Onde fica anotado o que está aberto, para reabrir na próxima vez. */
    sessao: Mutex<Option<PathBuf>>,
}

/** O que cada janela tem, pelo nome dela. */
#[derive(Default)]
struct Janelas {
    /** Os arquivos à espera de a tela da janela buscar. */
    pedidos: HashMap<String, Vec<PathBuf>>,
    abertos: HashMap<String, Vec<PathBuf>>,
    /** As abas que vieram de outra janela, à espera de a tela buscar. */
    chegadas: HashMap<String, Vec<serde_json::Value>>,
    /** Os das janelas já fechadas: não reabrem, mas uma cópia automática pode apontar para eles. */
    ja_fechados: Vec<PathBuf>,
    /** Os últimos abertos, do mais novo para o mais antigo. */
    recentes: Vec<PathBuf>,
    /** A última em que a pessoa esteve: é nela que um arquivo novo abre. */
    da_vez: Option<String>,
}

/** O que o Leaf tinha aberto da última vez. */
#[derive(Default, Serialize, Deserialize)]
#[serde(default)]
struct Sessao {
    abertos: Vec<PathBuf>,
    ja_fechados: Vec<PathBuf>,
    recentes: Vec<PathBuf>,
}

/** O caminho para comparar: o Windows não distingue maiúsculas. */
fn chave(caminho: &Path) -> String {
    caminho.to_string_lossy().to_lowercase()
}

impl Janelas {
    fn com(&self, caminho: &Path) -> Option<String> {
        let chave = chave(caminho);
        self.abertos.iter().find(|(_, abertos)| abertos.iter().any(|a| self::chave(a) == chave)).map(|(janela, _)| janela.clone())
    }

    /** Põe o arquivo no alto dos recentes. */
    fn anotar_recente(&mut self, caminho: &Path) {
        self.recentes.retain(|r| chave(r) != chave(caminho));
        self.recentes.insert(0, caminho.to_owned());
        self.recentes.truncate(RECENTES);
    }

    fn pedir(&mut self, janela: &str, caminho: PathBuf) {
        self.pedidos.entry(janela.to_owned()).or_default().push(caminho);
    }
}

impl Arquivos {
    fn permitir(&self, caminho: &Path) {
        self.permitidos.lock().unwrap().insert(caminho.to_owned());
    }

    pub fn conferir(&self, caminho: &Path) -> Result<(), String> {
        let permitido = self.permitidos.lock().unwrap().contains(caminho);
        permitido.then_some(()).ok_or_else(|| "O arquivo não foi escolhido pela pessoa.".into())
    }

    pub fn entrou_na_janela(&self, janela: &str) {
        self.janelas.lock().unwrap().da_vez = Some(janela.to_owned());
    }

    pub fn janela_fechou(&self, janela: &str) {
        let mut janelas = self.janelas.lock().unwrap();
        janelas.pedidos.remove(janela);
        janelas.chegadas.remove(janela);
        let fechados = janelas.abertos.remove(janela).unwrap_or_default();
        janelas.ja_fechados.extend(fechados);
        if janelas.da_vez.as_deref() == Some(janela) {
            janelas.da_vez = janelas.abertos.keys().next().cloned();
        }
    }

    /** Põe de volta o que estava aberto da última vez, antes do que o Windows pediu agora. */
    pub fn retomar(&self, sessao: PathBuf) {
        let antes: Sessao = fs::read(&sessao).ok().and_then(|s| serde_json::from_slice(&s).ok()).unwrap_or_default();
        *self.sessao.lock().unwrap() = Some(sessao);
        antes.abertos.iter().chain(&antes.ja_fechados).chain(&antes.recentes).for_each(|c| self.permitir(c));
        let mut janelas = self.janelas.lock().unwrap();
        janelas.recentes = antes.recentes;
        let pedidos = janelas.pedidos.entry(crate::PRIMEIRA_JANELA.to_owned()).or_default();
        pedidos.splice(0..0, antes.abertos.into_iter().filter(|c| c.is_file()));
    }

    fn informar(&self, janela: &str, caminhos: Vec<PathBuf>) {
        let mut janelas = self.janelas.lock().unwrap();
        for caminho in &caminhos {
            // Os que já estavam abertos não sobem de novo a cada aba que muda.
            if janelas.com(caminho).is_none() {
                janelas.anotar_recente(caminho);
            }
        }
        janelas.abertos.insert(janela.to_owned(), caminhos);
        self.anotar_sessao(&janelas);
    }

    fn anotar_sessao(&self, janelas: &Janelas) {
        let sessao = Sessao {
            abertos: janelas.abertos.values().flatten().cloned().collect(),
            ja_fechados: janelas.ja_fechados.clone(),
            recentes: janelas.recentes.clone(),
        };
        if let (Some(arquivo), Ok(escrita)) = (&*self.sessao.lock().unwrap(), serde_json::to_vec(&sessao)) {
            let _ = arquivo.parent().map(fs::create_dir_all);
            let _ = gravar_sem_risco(arquivo, &escrita); // sem ela, só não reabre
        }
    }

    /**
     * Guarda os arquivos que vieram na linha de comando, como o Windows faz nos dois cliques: cada um para a janela em que já está
     * aberto ou, se em nenhuma, para a última usada. Diz quais janelas têm de vir para a frente.
     */
    pub fn pedir(&self, argumentos: impl IntoIterator<Item = String>, pasta: &Path) -> Vec<String> {
        let mut janelas = self.janelas.lock().unwrap();
        let da_vez = janelas.da_vez.clone().unwrap_or_else(|| crate::PRIMEIRA_JANELA.to_owned());
        let mut chamadas = vec![];
        // O primeiro argumento é o próprio programa.
        // O caminho fica completo e só com "\\", como a tela espera, mesmo que venha com "/" ou "..".
        let caminhos = argumentos.into_iter().skip(1).filter_map(|a| path::absolute(pasta.join(a)).ok());
        for caminho in caminhos.filter(|c| c.is_file()) {
            self.permitir(&caminho);
            let janela = janelas.com(&caminho).unwrap_or_else(|| da_vez.clone());
            janelas.pedir(&janela, caminho);
            chamadas.push(janela);
        }
        if chamadas.is_empty() {
            chamadas.push(da_vez); // abriram o Leaf de novo, sem arquivo
        }
        chamadas
    }

    /** Leva o arquivo para outro lugar, sem passar por cima de nada, e o lugar novo passa a valer no do antigo. */
    fn levar(&self, de: &Path, para: PathBuf) -> Result<PathBuf, String> {
        self.conferir(de)?;
        // Mudar só as maiúsculas é o mesmo arquivo.
        if para.exists() && chave(de) != chave(&para) {
            return Err(JA_EXISTE.into());
        }
        mudar_de_lugar(de, &para).map_err(|e| e.to_string())?;
        self.permitir(&para);
        let mut janelas = self.janelas.lock().unwrap();
        for recente in janelas.recentes.iter_mut().filter(|r| chave(r) == chave(de)) {
            *recente = para.clone();
        }
        for aberto in janelas.abertos.values_mut().flatten().filter(|a| chave(a) == chave(de)) {
            *aberto = para.clone();
        }
        self.anotar_sessao(&janelas);
        Ok(para)
    }

    fn escolhido(&self, resposta: Option<FilePath>) -> Result<Option<PathBuf>, String> {
        let Some(resposta) = resposta else { return Ok(None) };
        let caminho = resposta.into_path().map_err(|e| e.to_string())?;
        self.permitir(&caminho);
        Ok(Some(caminho))
    }
}

/** Grava ao lado e só então troca: uma falha no meio não estraga o original. */
pub fn gravar_sem_risco(caminho: &Path, conteudo: &[u8]) -> io::Result<()> {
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
        .and_then(|mut f| f.write_all(conteudo).and_then(|()| f.sync_all()))
        .and_then(|()| fs::rename(&ao_lado, &alvo));
    if gravado.is_err() {
        let _ = fs::remove_file(&ao_lado);
    }
    gravado
}

/** De um disco para outro não dá para só trocar o endereço: copia e, com a cópia pronta, tira o de antes. */
fn mudar_de_lugar(de: &Path, para: &Path) -> io::Result<()> {
    match fs::rename(de, para) {
        Err(e) if e.kind() == io::ErrorKind::CrossesDevices => {
            fs::copy(de, para).and_then(|_| fs::remove_file(de)).inspect_err(|_| {
                // Se o de antes continua lá, a cópia sobra.
                if de.exists() {
                    let _ = fs::remove_file(para);
                }
            })
        }
        feito => feito,
    }
}

/** Se é só um nome, sem pasta no meio, com uma extensão que o Leaf abre. */
fn nome_que_vale(nome: &str) -> bool {
    let caminho = Path::new(nome);
    let extensao = caminho.extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_default();
    caminho.file_name().is_some_and(|n| n == nome) && !nome.contains(':') && EXTENSOES.contains(&extensao.as_str())
}

#[tauri::command]
pub async fn arquivos_recentes(arquivos: State<'_, Arquivos>) -> Result<Vec<PathBuf>, String> {
    let recentes = arquivos.janelas.lock().unwrap().recentes.clone();
    Ok(recentes.into_iter().filter(|r| r.is_file()).collect())
}

#[tauri::command]
pub fn esquecer_recentes(arquivos: State<Arquivos>) {
    let mut janelas = arquivos.janelas.lock().unwrap();
    janelas.recentes.clear();
    arquivos.anotar_sessao(&janelas);
}

#[tauri::command]
pub async fn renomear_arquivo(arquivos: State<'_, Arquivos>, caminho: PathBuf, nome: String) -> Result<PathBuf, String> {
    if !nome_que_vale(&nome) {
        return Err("O nome não vale.".into());
    }
    arquivos.levar(&caminho, caminho.with_file_name(nome))
}

#[tauri::command]
pub async fn mover_arquivo(janela: WebviewWindow, arquivos: State<'_, Arquivos>, caminho: PathBuf) -> Result<Option<PathBuf>, String> {
    arquivos.conferir(&caminho)?;
    let mut seletor = janela.dialog().file().set_parent(&janela);
    if let Some(pasta) = caminho.parent() {
        seletor = seletor.set_directory(pasta);
    }
    let Some(pasta) = seletor.blocking_pick_folder() else { return Ok(None) };
    let nome = caminho.file_name().ok_or("O arquivo não tem nome.")?;
    let para = pasta.into_path().map_err(|e| e.to_string())?.join(nome);
    if chave(&para) == chave(&caminho) {
        return Ok(None); // a mesma pasta
    }
    arquivos.levar(&caminho, para).map(Some)
}

#[tauri::command]
pub async fn escolher_para_abrir(janela: WebviewWindow, arquivos: State<'_, Arquivos>) -> Result<Option<PathBuf>, String> {
    let seletor = janela.dialog().file().set_parent(&janela).add_filter("Documento Markdown", &EXTENSOES);
    arquivos.escolhido(seletor.blocking_pick_file())
}

#[tauri::command]
pub async fn escolher_para_salvar(janela: WebviewWindow, arquivos: State<'_, Arquivos>, nome: String) -> Result<Option<PathBuf>, String> {
    // O primeiro tipo é o que o seletor oferece: um .txt continua .txt. O que se exporta só tem um.
    let tipos: &[(&str, &str)] = match Path::new(&nome).extension().map(|e| e.to_string_lossy().to_lowercase()).as_deref() {
        Some("txt") => &[("Documento de texto", "txt"), ("Documento Markdown", "md")],
        Some("html") => &[("Página da internet", "html")],
        Some("pdf") => &[("Documento PDF", "pdf")],
        _ => &[("Documento Markdown", "md"), ("Documento de texto", "txt")],
    };
    let seletor = janela.dialog().file().set_parent(&janela).set_file_name(nome);
    let seletor = tipos.iter().fold(seletor, |s, (tipo, extensao)| s.add_filter(*tipo, &[*extensao]));
    arquivos.escolhido(seletor.blocking_save_file())
}

#[tauri::command]
pub fn arquivos_pedidos(janela: WebviewWindow, arquivos: State<Arquivos>) -> Vec<PathBuf> {
    arquivos.janelas.lock().unwrap().pedidos.remove(janela.label()).unwrap_or_default()
}

#[tauri::command]
pub fn informar_abertos(janela: WebviewWindow, arquivos: State<Arquivos>, caminhos: Vec<PathBuf>) {
    arquivos.informar(janela.label(), caminhos);
}

/** As outras janelas do Leaf: o nome de cada uma e o que ela tem no título. */
#[tauri::command]
pub fn outras_janelas(app: AppHandle, janela: WebviewWindow) -> Vec<(String, String)> {
    let outras = app.webview_windows().into_iter().filter(|(nome, _)| nome != janela.label());
    let mut outras: Vec<_> = outras.map(|(nome, outra)| (nome, outra.title().unwrap_or_default())).collect();
    outras.sort();
    outras
}

/** Entrega uma aba a outra janela, que vem para a frente. */
#[tauri::command]
pub fn levar_aba(app: AppHandle, arquivos: State<Arquivos>, destino: String, aba: serde_json::Value) -> Result<(), String> {
    if app.get_webview_window(&destino).is_none() {
        return Err("A janela já foi fechada.".into());
    }
    arquivos.janelas.lock().unwrap().chegadas.entry(destino.clone()).or_default().push(aba);
    crate::chamar(&app, &destino);
    Ok(())
}

#[tauri::command]
pub fn abas_chegadas(janela: WebviewWindow, arquivos: State<Arquivos>) -> Vec<serde_json::Value> {
    arquivos.janelas.lock().unwrap().chegadas.remove(janela.label()).unwrap_or_default()
}

/** Se outra janela já tem o arquivo, ela vem para a frente e o mostra. */
#[tauri::command]
pub fn mostrar_em_outra_janela(app: AppHandle, janela: WebviewWindow, arquivos: State<Arquivos>, caminho: PathBuf) -> bool {
    let outra = {
        let mut janelas = arquivos.janelas.lock().unwrap();
        let outra = janelas.com(&caminho).filter(|outra| outra != janela.label());
        if let Some(outra) = &outra {
            janelas.pedir(outra, caminho);
        }
        outra
    };
    if let Some(outra) = &outra {
        crate::chamar(&app, outra);
    }
    outra.is_some()
}

#[tauri::command]
pub async fn mostrar_na_pasta(arquivos: State<'_, Arquivos>, caminho: PathBuf) -> Result<(), String> {
    arquivos.conferir(&caminho)?;
    tauri_plugin_opener::reveal_item_in_dir(caminho).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn ler_arquivo(arquivos: State<'_, Arquivos>, caminho: PathBuf) -> Result<Response, String> {
    arquivos.conferir(&caminho)?;
    fs::read(caminho).map(Response::new).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn gravar_arquivo(arquivos: State<'_, Arquivos>, caminho: PathBuf, conteudo: String) -> Result<(), String> {
    arquivos.conferir(&caminho)?;
    gravar_sem_risco(&caminho, conteudo.as_bytes()).map_err(|e| e.to_string())
}

#[cfg(test)]
pub mod testes {
    use super::*;

    /** Uma pasta vazia só deste teste. */
    pub fn pasta(nome: &str) -> PathBuf {
        let pasta = std::env::temp_dir().join(format!("leaf-{nome}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&pasta);
        fs::create_dir_all(&pasta).unwrap();
        pasta
    }

    #[test]
    fn dado_um_arquivo_quando_gravo_entao_ele_muda_e_nada_sobra_ao_lado() {
        let pasta = pasta("gravar");
        let nota = pasta.join("anotação.md");
        gravar_sem_risco(&nota, b"um").unwrap();
        gravar_sem_risco(&nota, b"dois").unwrap();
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
        assert!(gravar_sem_risco(&nota, b"outro").is_err());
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
        let pedidos = arquivos.janelas.lock().unwrap().pedidos[crate::PRIMEIRA_JANELA].clone();
        assert_eq!(pedidos, [nota.clone()]);
        assert!(!pedidos[0].to_string_lossy().contains('/'));
        assert!(arquivos.conferir(&nota).is_ok());
        assert!(arquivos.conferir(&pasta.join("outro.md")).is_err());
    }

    #[test]
    fn dadas_duas_janelas_quando_o_windows_abre_um_arquivo_entao_ele_vai_para_a_que_ja_o_tem_ou_para_a_ultima_usada() {
        let pasta = pasta("janelas");
        for nome in ["aberto.md", "novo.md"] {
            fs::write(pasta.join(nome), "").unwrap();
        }
        let arquivos = Arquivos::default();
        let pedir = |nome: &str| arquivos.pedir(["leaf.exe", nome].map(String::from), &pasta);
        let na_um = vec![pasta.join("aberto.md")];
        arquivos.janelas.lock().unwrap().abertos = HashMap::from([("um".into(), na_um), ("dois".into(), vec![])]);
        arquivos.entrou_na_janela("dois");
        assert_eq!(pedir("ABERTO.md"), ["um"]);
        assert_eq!(pedir("novo.md"), ["dois"]);
        assert_eq!(pedir("sumiu.md"), ["dois"]);

        arquivos.janela_fechou("dois");
        assert_eq!(pedir("novo.md"), ["um"]);
    }

    #[test]
    fn dado_o_que_estava_aberto_quando_o_leaf_abre_de_novo_entao_volta_o_que_ainda_existe_antes_do_pedido_agora() {
        let pasta = pasta("sessao");
        for nome in ["um.md", "dois.md", "agora.md"] {
            fs::write(pasta.join(nome), "").unwrap();
        }
        let sessao = pasta.join("sessao.json");
        let antes = Arquivos::default();
        antes.retomar(sessao.clone());
        antes.informar("outra", vec![pasta.join("dois.md")]);
        antes.janela_fechou("outra");
        antes.informar(crate::PRIMEIRA_JANELA, vec![pasta.join("um.md"), pasta.join("sumiu.md")]);

        let depois = Arquivos::default();
        depois.pedir(["leaf.exe", "agora.md"].map(String::from), &pasta);
        depois.retomar(sessao);
        assert_eq!(depois.janelas.lock().unwrap().pedidos[crate::PRIMEIRA_JANELA], [pasta.join("um.md"), pasta.join("agora.md")]);
        assert!(depois.conferir(&pasta.join("dois.md")).is_ok());
        assert_eq!(depois.janelas.lock().unwrap().recentes, [pasta.join("sumiu.md"), pasta.join("um.md"), pasta.join("dois.md")]);
    }

    #[test]
    fn dado_um_arquivo_quando_muda_de_nome_ou_de_pasta_entao_vai_inteiro_e_nunca_por_cima_de_outro() {
        let pasta = pasta("levar");
        fs::create_dir(pasta.join("sub")).unwrap();
        for nome in ["um.md", "dois.md"] {
            fs::write(pasta.join(nome), nome).unwrap();
        }
        let arquivos = Arquivos::default();
        assert!(arquivos.levar(&pasta.join("um.md"), pasta.join("x.md")).is_err()); // a pessoa não o escolheu
        arquivos.permitir(&pasta.join("um.md"));
        arquivos.informar("main", vec![pasta.join("um.md")]);
        assert_eq!(arquivos.levar(&pasta.join("um.md"), pasta.join("dois.md")), Err(JA_EXISTE.into()));
        assert_eq!(fs::read_to_string(pasta.join("dois.md")).unwrap(), "dois.md");

        let maiusculo = arquivos.levar(&pasta.join("um.md"), pasta.join("UM.md")).unwrap();
        let movido = arquivos.levar(&maiusculo, pasta.join("sub").join("UM.md")).unwrap();
        assert_eq!(fs::read_to_string(&movido).unwrap(), "um.md");
        assert!(!pasta.join("um.md").exists());
        assert!(arquivos.conferir(&movido).is_ok());
        let janelas = arquivos.janelas.lock().unwrap();
        assert_eq!((&janelas.recentes, &janelas.abertos["main"]), (&vec![movido.clone()], &vec![movido]));
    }

    #[test]
    fn dado_um_nome_novo_entao_so_vale_sem_pasta_e_com_a_extensao_de_um_texto() {
        for nome in ["nota.md", "nota.TXT", "a.b.markdown"] {
            assert!(nome_que_vale(nome), "{nome}");
        }
        for nome in ["", "..", "sub\\nota.md", "../nota.md", "C:nota.md", "nota.exe", "nota.md:oculto.md", "nota"] {
            assert!(!nome_que_vale(nome), "{nome}");
        }
    }
}
