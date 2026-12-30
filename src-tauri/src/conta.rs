// A sessão da conta do SEMPER: fica num arquivo criptografado, e a chave dele, no cofre de senhas do sistema. A senha da pessoa nunca
// chega aqui. Não cabe direto no cofre: o do Windows aceita até 2.560 bytes, e a sessão passa disso.
use crate::arquivos::gravar_sem_risco;
use age::{pq::Identity, secrecy::ExposeSecret};
use std::{
    fs,
    io::ErrorKind,
    path::PathBuf,
    sync::Mutex,
};
use tauri::{AppHandle, Manager, State};

/** O usuário da senha no cofre. O serviço é o identificador do programa. */
const NO_COFRE: &str = "chave-da-conta";

type Resultado<T> = Result<T, String>;
fn texto(erro: impl ToString) -> String {
    erro.to_string()
}

struct Guarda {
    arquivo: PathBuf,
    /** Só os testes ficam sem ele. */
    cofre: Option<keyring::Entry>,
    chave: Option<Identity>,
}

impl Guarda {
    /** A chave deste computador, ou nada se ainda não há uma que sirva. */
    fn chave(&mut self) -> Resultado<Option<&Identity>> {
        if let (None, Some(cofre)) = (&self.chave, &self.cofre) {
            self.chave = match cofre.get_password() {
                Ok(escrita) => escrita.parse().ok(),
                Err(keyring::Error::NoEntry) => None,
                Err(erro) => return Err(texto(erro)),
            };
        }
        Ok(self.chave.as_ref())
    }

    /** Uma sessão que não se abre é como não haver nenhuma: a pessoa entra de novo. */
    fn ler(&mut self) -> Resultado<Option<String>> {
        let fechada = match fs::read(&self.arquivo) {
            Ok(fechada) => fechada,
            Err(erro) if erro.kind() == ErrorKind::NotFound => return Ok(None),
            Err(erro) => return Err(texto(erro)),
        };
        Ok(self.chave()?.and_then(|chave| age::decrypt(chave, &fechada).ok()).and_then(|aberta| String::from_utf8(aberta).ok()))
    }

    fn gravar(&mut self, sessao: &str) -> Resultado<()> {
        if self.chave()?.is_none() {
            let nova = Identity::generate();
            if let Some(cofre) = &self.cofre {
                cofre.set_password(nova.to_string().expose_secret()).map_err(texto)?;
            }
            self.chave = Some(nova);
        }
        let fechada = age::encrypt(&self.chave.as_ref().unwrap().to_public(), sessao.as_bytes()).map_err(texto)?;
        fs::create_dir_all(self.arquivo.parent().unwrap()).map_err(texto)?;
        gravar_sem_risco(&self.arquivo, &fechada).map_err(texto)
    }

    /** Apaga a sessão e a chave dela. */
    fn esquecer(&mut self) -> Resultado<()> {
        match fs::remove_file(&self.arquivo) {
            Err(erro) if erro.kind() != ErrorKind::NotFound => return Err(texto(erro)),
            _ => {}
        }
        self.chave = None;
        match self.cofre.as_ref().map(|cofre| cofre.delete_credential()) {
            None | Some(Ok(()) | Err(keyring::Error::NoEntry)) => Ok(()),
            Some(Err(erro)) => Err(texto(erro)),
        }
    }
}

pub struct Conta(Mutex<Guarda>);

impl Conta {
    pub fn abrir(app: &AppHandle) -> Result<Self, Box<dyn std::error::Error>> {
        let arquivo = app.path().app_local_data_dir()?.join("conta.age");
        let cofre = keyring::Entry::new(&app.config().identifier, NO_COFRE)?;
        Ok(Conta(Mutex::new(Guarda { arquivo, cofre: Some(cofre), chave: None })))
    }
}

#[tauri::command]
pub async fn conta_ler(conta: State<'_, Conta>) -> Resultado<Option<String>> {
    conta.0.lock().unwrap().ler()
}

/** Guarda a sessão ou, sem ela, apaga a que havia. */
#[tauri::command]
pub async fn conta_gravar(conta: State<'_, Conta>, sessao: Option<String>) -> Resultado<()> {
    let mut guarda = conta.0.lock().unwrap();
    match sessao {
        Some(sessao) => guarda.gravar(&sessao),
        None => guarda.esquecer(),
    }
}

#[cfg(test)]
mod testes {
    use super::*;
    use crate::arquivos::testes::pasta;

    #[test]
    fn dada_uma_sessao_entao_ela_se_le_aqui_nao_aparece_no_arquivo_e_some_ao_sair() {
        let arquivo = pasta("conta").join("conta.age");
        let mut guarda = Guarda { arquivo: arquivo.clone(), cofre: None, chave: None };
        assert_eq!(guarda.ler().unwrap(), None);
        guarda.gravar("token-secreto").unwrap();
        assert_eq!(guarda.ler().unwrap().unwrap(), "token-secreto");
        assert!(!String::from_utf8_lossy(&fs::read(&arquivo).unwrap()).contains("token-secreto"));

        // Outro computador, com o mesmo arquivo e sem a chave: precisa entrar de novo.
        let mut outro = Guarda { arquivo: arquivo.clone(), cofre: None, chave: Some(Identity::generate()) };
        assert_eq!(outro.ler().unwrap(), None);

        guarda.esquecer().unwrap();
        assert!(!arquivo.exists() && guarda.chave.is_none());
        guarda.esquecer().unwrap();
    }
}
