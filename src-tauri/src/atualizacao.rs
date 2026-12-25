// A atualização do Leaf: baixa a versão nova enquanto a pessoa escreve e a instala, sem perguntar nada, quando o Leaf fecha.
use std::{env, fs, process::Command};
use tauri::{async_runtime::Mutex, AppHandle, Manager, State};
use tauri_plugin_updater::UpdaterExt;

struct Baixada {
    versao: String,
    instalador: Vec<u8>,
}

#[derive(Default)]
pub struct Atualizacao(Mutex<Option<Baixada>>);

/** A versão nova já baixada, ou nada. Só chega aqui um instalador assinado com a chave do Leaf: o plugin confere ao baixar. */
#[tauri::command]
pub async fn versao_nova(app: AppHandle, atualizacao: State<'_, Atualizacao>) -> Result<Option<String>, String> {
    if tauri::is_dev() {
        return Ok(None);
    }
    // Com várias janelas, a primeira baixa e as outras esperam aqui.
    let mut baixada = atualizacao.0.lock().await;
    if baixada.is_none() {
        let achada = app.updater().map_err(|e| e.to_string())?.check().await.map_err(|e| e.to_string())?;
        if let Some(nova) = achada {
            let instalador = nova.download(|_, _| {}, || {}).await.map_err(|e| e.to_string())?;
            *baixada = Some(Baixada { versao: nova.version, instalador });
        }
    }
    Ok(baixada.as_ref().map(|b| b.versao.clone()))
}

/** Chamada quando a última janela já fechou. Se ainda estiver baixando, fica para a próxima vez. */
pub fn instalar_ao_sair(app: &AppHandle) {
    let atualizacao = app.state::<Atualizacao>();
    let Some(baixada) = atualizacao.0.try_lock().ok().and_then(|mut b| b.take()) else { return };
    let instalador = env::temp_dir().join("Leaf-atualizacao.exe");
    if fs::write(&instalador, baixada.instalador).is_ok() {
        let _ = Command::new(instalador).args(["/S", "/UPDATE"]).spawn(); // em silêncio, sem refazer os atalhos
    }
}
