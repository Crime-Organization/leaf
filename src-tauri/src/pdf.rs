// O PDF do documento: a tela põe na página o que vai para o papel (app/src/arquivos/saida.ts), e o próprio WebView2 o grava.
use crate::arquivos::Arquivos;
use std::{path::PathBuf, sync::mpsc};
use tauri::{State, WebviewWindow};
use webview2_com::{
    Microsoft::Web::WebView2::Win32::{ICoreWebView2Environment6, ICoreWebView2_7},
    PrintToPdfCompletedHandler,
};
use windows_core::{Interface, HSTRING};

/** O WebView2 mede o papel em polegadas: a folha A4 e a margem de 2 cm. */
const LARGURA_DA_A4: f64 = 8.27;
const ALTURA_DA_A4: f64 = 11.69;
const MARGEM: f64 = 0.79;

#[tauri::command]
pub async fn gravar_pdf(janela: WebviewWindow, arquivos: State<'_, Arquivos>, caminho: PathBuf) -> Result<(), String> {
    arquivos.conferir(&caminho)?;
    let (avisar, pronto) = mpsc::channel::<Result<(), String>>();
    janela
        .with_webview(move |webview| {
            let ao_acabar = avisar.clone();
            let pedir = || unsafe {
                let papel = webview.environment().cast::<ICoreWebView2Environment6>()?.CreatePrintSettings()?;
                papel.SetPageWidth(LARGURA_DA_A4)?;
                papel.SetPageHeight(ALTURA_DA_A4)?;
                papel.SetMarginTop(MARGEM)?;
                papel.SetMarginBottom(MARGEM)?;
                papel.SetMarginLeft(MARGEM)?;
                papel.SetMarginRight(MARGEM)?;
                papel.SetShouldPrintBackgrounds(true)?;
                let handler = PrintToPdfCompletedHandler::create(Box::new(move |erro, gravou| {
                    let _ = ao_acabar.send(match erro {
                        Ok(()) if gravou => Ok(()),
                        Ok(()) => Err("o arquivo não pôde ser gravado".into()),
                        Err(e) => Err(e.to_string()),
                    });
                    Ok(())
                }));
                webview.controller().CoreWebView2()?.cast::<ICoreWebView2_7>()?.PrintToPdf(&HSTRING::from(caminho.as_path()), &papel, &handler)
            };
            if let Err(erro) = pedir() {
                let _ = avisar.send(Err(erro.to_string()));
            }
        })
        .map_err(|e| e.to_string())?;
    tauri::async_runtime::spawn_blocking(move || pronto.recv().map_err(|e| e.to_string())?).await.map_err(|e| e.to_string())?
}
