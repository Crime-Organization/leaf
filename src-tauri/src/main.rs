// A casca do Leaf no Windows: a janela, os arquivos e os links. O editor é o mesmo do navegador (app/).
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod arquivos;

use arquivos::Arquivos;
use std::path::Path;
use tauri::{webview::NewWindowResponse, AppHandle, Emitter, Manager, Url, WebviewUrl, WebviewWindowBuilder};

const JANELA: &str = "main";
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

/** Abriram outro arquivo com o Leaf já aberto: ele vai para uma aba desta janela. */
fn abrir_na_mesma_janela(app: &AppHandle, argumentos: Vec<String>, pasta: String) {
    app.state::<Arquivos>().pedir(argumentos, Path::new(&pasta));
    let _ = app.emit(HA_PEDIDOS, ());
    if let Some(janela) = app.get_webview_window(JANELA) {
        let _ = janela.unminimize();
        let _ = janela.set_focus();
    }
}

fn main() {
    let arquivos = Arquivos::default();
    arquivos.pedir(std::env::args(), &std::env::current_dir().unwrap_or_default());

    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(abrir_na_mesma_janela)) // precisa ser o primeiro
        .plugin(tauri_plugin_dialog::init())
        .manage(arquivos)
        .invoke_handler(tauri::generate_handler![
            arquivos::escolher_para_abrir,
            arquivos::escolher_para_salvar,
            arquivos::arquivos_pedidos,
            arquivos::ler_arquivo,
            arquivos::gravar_arquivo
        ])
        .setup(|app| {
            WebviewWindowBuilder::new(app, JANELA, WebviewUrl::default())
                .title("Leaf")
                .inner_size(LARGURA, ALTURA)
                .min_inner_size(LARGURA_MINIMA, ALTURA_MINIMA)
                .center()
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
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("o Leaf não conseguiu abrir a janela");
}
