// A casca do Leaf no Windows: a janela, os arquivos e os links. O editor é o mesmo do navegador (app/).
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod arquivos;
mod atualizacao;
mod conta;
mod copias;
mod guardadas;
mod pdf;

use arquivos::Arquivos;
use atualizacao::Atualizacao;
use conta::Conta;
use copias::Copias;
use guardadas::Guardadas;
use std::{
    path::Path,
    sync::atomic::{AtomicUsize, Ordering},
};
use tauri::{webview::NewWindowResponse, AppHandle, Emitter, Manager, RunEvent, Url, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent};

pub const PRIMEIRA_JANELA: &str = "main";
/** O aviso à tela de que há arquivos à espera (o mesmo nome em app/src/arquivos/nativos.ts). */
const HA_PEDIDOS: &str = "ha-arquivos-pedidos";
const LARGURA: f64 = 1100.0;
const ALTURA: f64 = 800.0;
const LARGURA_MINIMA: f64 = 360.0;
const ALTURA_MINIMA: f64 = 400.0;

/** Um link do documento abre no navegador ou no programa de e-mail da pessoa, nunca dentro do Leaf. */
fn abrir_fora(url: &Url) {
    if matches!(url.scheme(), "http" | "https" | "mailto") {
        let _ = tauri_plugin_opener::open_url(url.as_str(), None::<&str>);
    }
}

/** Se o endereço é o da própria tela do Leaf. */
fn do_leaf(url: &Url) -> bool {
    match url.host_str() {
        Some("tauri.localhost") => true,
        Some("localhost") => tauri::is_dev(),
        _ => false,
    }
}

/** Traz a janela para a frente e a avisa de que há arquivos à espera. */
pub fn chamar(app: &AppHandle, janela: &str) {
    let _ = app.emit_to(janela, HA_PEDIDOS, ());
    if let Some(janela) = app.get_webview_window(janela) {
        let _ = janela.unminimize();
        let _ = janela.set_focus();
    }
}

/** Abriram o Leaf de novo, com ou sem arquivo: ele continua um só, nas janelas que já tem. */
fn aberto_de_novo(app: &AppHandle, argumentos: Vec<String>, pasta: String) {
    for janela in app.state::<Arquivos>().pedir(argumentos, Path::new(&pasta)) {
        chamar(app, &janela);
    }
}

fn criar_janela(app: &AppHandle, nome: &str, ao_nascer: &str) -> tauri::Result<WebviewWindow> {
    WebviewWindowBuilder::new(app, nome, WebviewUrl::default())
        .title("Leaf")
        .decorations(false) // as abas ficam no alto da janela, com os botões dela na mesma faixa (BotoesDaJanela.tsx)
        .inner_size(LARGURA, ALTURA)
        .min_inner_size(LARGURA_MINIMA, ALTURA_MINIMA)
        .initialization_script(ao_nascer)
        .disable_drag_drop_handler() // senão arrastar um trecho dentro do texto não funcionaria no Windows
        .on_navigation(|url| {
            let fica = do_leaf(url);
            if !fica {
                abrir_fora(url);
            }
            fica
        })
        .on_new_window(|url, _| {
            abrir_fora(&url);
            NewWindowResponse::Deny
        })
        .build()
}

/** Outra janela do Leaf, com a aba que veio de uma ou, sem ela, em branco. `async`: criar janela num comando comum trava no Windows. */
#[tauri::command]
async fn nova_janela(app: AppHandle, aba: serde_json::Value) -> Result<(), String> {
    static ULTIMA: AtomicUsize = AtomicUsize::new(0);
    let nome = format!("janela-{}", ULTIMA.fetch_add(1, Ordering::Relaxed));
    criar_janela(&app, &nome, &format!("window.janelaNova = {{ aba: {aba} }};")).map(|_| ()).map_err(|e| e.to_string())
}

fn main() {
    let arquivos = Arquivos::default();
    arquivos.pedir(std::env::args(), &std::env::current_dir().unwrap_or_default());

    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(aberto_de_novo)) // precisa ser o primeiro
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(arquivos)
        .manage(Atualizacao::default())
        .invoke_handler(tauri::generate_handler![
            arquivos::escolher_para_abrir,
            arquivos::escolher_para_salvar,
            nova_janela,
            pdf::gravar_pdf,
            atualizacao::versao_nova,
            copias::copias_situacao,
            copias::copia_ler,
            copias::copia_gravar,
            copias::copia_apagar,
            copias::copias_mudar_pasta,
            copias::chave_salvar,
            copias::chave_usar,
            copias::copias_baixar,
            conta::conta_ler,
            conta::conta_gravar,
            guardadas::guardadas_situacao,
            guardadas::guardadas_pasta_sugerida,
            guardadas::guardadas_escolher_pasta,
            guardadas::guardadas_comecar,
            guardadas::guardadas_desbloquear,
            guardadas::guardadas_ligou,
            guardadas::guardadas_trancar,
            guardadas::guardadas_trocar_pin,
            guardadas::guardadas_listar,
            guardadas::guardadas_nas_abas,
            guardadas::guardadas_esquecer,
            guardadas::guardada_ler,
            guardadas::guardada_gravar,
            guardadas::guardada_tirar,
            arquivos::arquivos_pedidos,
            arquivos::arquivos_recentes,
            arquivos::esquecer_recentes,
            arquivos::renomear_arquivo,
            arquivos::mover_arquivo,
            arquivos::outras_janelas,
            arquivos::levar_aba,
            arquivos::abas_chegadas,
            arquivos::informar_abertos,
            arquivos::mostrar_em_outra_janela,
            arquivos::mostrar_na_pasta,
            arquivos::ler_arquivo,
            arquivos::gravar_arquivo
        ])
        .on_window_event(|janela, evento| {
            let arquivos = janela.state::<Arquivos>();
            match evento {
                WindowEvent::Focused(true) => arquivos.entrou_na_janela(janela.label()),
                WindowEvent::Destroyed => {
                    arquivos.janela_fechou(janela.label());
                    janela.state::<Guardadas>().janela_fechou(janela.label());
                }
                _ => {}
            }
        })
        .setup(|app| {
            app.manage(Copias::abrir(app.handle()));
            app.manage(Conta::abrir(app.handle())?);
            app.manage(Guardadas::abrir(app.handle())?);
            app.state::<Arquivos>().retomar(app.path().app_config_dir()?.join("sessao.json"));
            criar_janela(app.handle(), PRIMEIRA_JANELA, "")?.center()?;
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("o Leaf não conseguiu abrir a janela")
        .run(|app, evento| {
            if let RunEvent::Exit = evento {
                atualizacao::instalar_ao_sair(app);
            }
        });
}
